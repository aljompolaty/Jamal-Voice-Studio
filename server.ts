import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { extractWavPeaks } from './src/utils/dialectEngine.ts';
import { TtsRequestError, buildTtsRequest } from './server/tts.ts';
import { ensureWav } from './server/audio.ts';
import { formatWait, isDailyQuotaError, parseRetryAfterSeconds, summarizeUpstreamError } from './server/retryAfter.ts';
import { createRateLimiter, envInt } from './server/rateLimit.ts';
import { ConvertError, MAX_CONVERT_CHARS, convertToKhartoum } from './server/convert.ts';
import { MAX_SCRIPT_CHARS, sanitizeSettings, sanitizeSpeakerOrder } from './server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
function createTtsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsClient: GoogleGenAI | null = createTtsClient();

function getTtsClient(): GoogleGenAI | null {
  if (!cachedTtsClient) {
    cachedTtsClient = createTtsClient();
  }
  return cachedTtsClient;
}

// Limits for the paid TTS endpoint; override with environment variables.
const ttsLimiter = createRateLimiter({
  perClient: envInt('TTS_RATE_PER_MINUTE', 6),
  windowMs: 60_000,
  perClientDaily: envInt('TTS_DAILY_PER_CLIENT', 60),
  globalDaily: envInt('TTS_DAILY_GLOBAL', 500),
});

// The text model is cheaper than TTS but still metered; keep it separate.
const convertLimiter = createRateLimiter({
  perClient: envInt('CONVERT_RATE_PER_MINUTE', 6),
  windowMs: 60_000,
  perClientDaily: envInt('CONVERT_DAILY_PER_CLIENT', 60),
  globalDaily: envInt('CONVERT_DAILY_GLOBAL', 500),
});

async function startServer() {
  const app = express();
  // Cloud Run (and most hosts) sit behind one proxy hop; this makes req.ip the
  // real client address so the rate limiter counts per visitor.
  app.set('trust proxy', envInt('TRUST_PROXY_HOPS', 1));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, apiKeyConfigured: configured });
  });

  app.post('/api/tts/generate', ttsLimiter.middleware, async (req: Request, res: Response) => {
    try {
      const { script, settings: rawSettings, speakerOrder } = (req.body ?? {}) as {
        script?: unknown;
        settings?: unknown;
        speakerOrder?: unknown;
      };

      if (typeof script !== 'string' || !script.trim()) {
        res.status(400).json({
          error: 'Please enter a script before generating studio audio.',
          code: 'EMPTY_SCRIPT',
        });
        return;
      }

      if (script.length > MAX_SCRIPT_CHARS) {
        res.status(400).json({
          error: 'Script exceeds the 3,500-character studio take limit.',
          code: 'SCRIPT_TOO_LONG',
        });
        return;
      }

      const ttsAi = getTtsClient();
      if (!ttsAi) {
        res.status(503).json({
          error:
            'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets to generate studio audio.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      const settings = sanitizeSettings(rawSettings);
      let request;
      try {
        request = buildTtsRequest(script, settings, sanitizeSpeakerOrder(speakerOrder));
      } catch (err) {
        if (err instanceof TtsRequestError) {
          res.status(400).json({ error: err.message, code: err.code });
          return;
        }
        throw err;
      }

      const response = await ttsAi.models.generateContent({
        model: settings.model,
        contents: request.contents,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: request.speechConfig,
        },
      });

      const inlinePart = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      )?.inlineData;

      const rawBase64 = inlinePart?.data;

      if (!rawBase64) {
        res.status(502).json({
          error: 'The speech model did not return an audio waveform. Please try again.',
          code: 'EMPTY_AUDIO_RESPONSE',
        });
        return;
      }

      const { bytes: wavBytes, mimeType } = ensureWav(
        new Uint8Array(Buffer.from(rawBase64, 'base64')),
        inlinePart?.mimeType ?? ''
      );
      const base64Audio = Buffer.from(wavBytes).toString('base64');
      const { peaks, durationSeconds, sampleRate } = extractWavPeaks(wavBytes, 56);

      res.json({
        audioBase64: base64Audio,
        mimeType,
        durationSeconds,
        sampleRate,
        peaks,
        preparedText: request.preparedText,
        stylePrompt: request.stylePrompt,
        model: settings.model,
        voiceName: settings.voiceName,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string; code?: string };
      const status =
        typeof errorObj?.status === 'number' && errorObj.status >= 400 && errorObj.status < 600
          ? errorObj.status
          : 500;
      const rawMessage = errorObj?.message || 'Unexpected error during voice generation.';

      let friendlyMessage = rawMessage;
      if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
        friendlyMessage =
          'Gemini API authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.';
      }

      const isQuota = status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED');
      const isDaily = isQuota && isDailyQuotaError(rawMessage);
      let retryAfterSeconds: number | undefined;
      let code = errorObj?.code || 'TTS_GENERATION_FAILED';
      if (isDaily) {
        retryAfterSeconds = parseRetryAfterSeconds(rawMessage, 2 * 86_400);
        code = 'UPSTREAM_DAILY_LIMIT';
        friendlyMessage = "Gemini's free daily quota for this speech model is used up.";
        console.error(
          `TTS: Gemini daily quota used up for ${(req.body as { settings?: { model?: string } })?.settings?.model ?? 'the model'}` +
            (retryAfterSeconds ? `; resets in ${formatWait(retryAfterSeconds)}.` : '.')
        );
      } else if (isQuota) {
        friendlyMessage =
          'Rate limit or quota reached for speech synthesis. Please wait a moment and try again.';
        retryAfterSeconds = parseRetryAfterSeconds(rawMessage);
        code = 'UPSTREAM_RATE_LIMITED';
        console.error(`TTS: Gemini rate limit (${summarizeUpstreamError(rawMessage)})`);
      } else {
        console.error(`TTS generation error (${status}): ${summarizeUpstreamError(rawMessage)}`);
      }
      if (retryAfterSeconds !== undefined) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
      }

      res.status(status).json({
        error: friendlyMessage,
        code,
        ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      });
    }
  });

  app.post('/api/dialect/convert', convertLimiter.middleware, async (req: Request, res: Response) => {
    const { text, suggestCues } = (req.body ?? {}) as { text?: unknown; suggestCues?: unknown };
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Please enter text to convert.', code: 'EMPTY_SCRIPT' });
      return;
    }
    if (text.length > MAX_CONVERT_CHARS) {
      res.status(400).json({
        error: `Text exceeds the ${MAX_CONVERT_CHARS.toLocaleString('en-US')}-character conversion limit.`,
        code: 'CONVERT_TOO_LONG',
      });
      return;
    }
    const ai = getTtsClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured.', code: 'MISSING_API_KEY' });
      return;
    }
    try {
      const result = await convertToKhartoum(ai, text, { suggestCues: suggestCues === true });
      res.json(result);
    } catch (err) {
      if (err instanceof ConvertError) {
        console.error('Dialect conversion error:', err.message);
        res.status(err.status).json({ error: err.message, code: err.code });
        return;
      }
      console.error('Dialect conversion error:', err);
      res.status(500).json({ error: 'Unexpected conversion error.', code: 'CONVERT_FAILED' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jamal Voice Studio listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Jamal Voice Studio server:', err);
  process.exit(1);
});
