import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  DEFAULT_SETTINGS,
  analyzeScriptForStudio,
  extractWavPeaks,
  type StudioSettings,
  type TtsModelId,
  type VoiceName,
} from './src/utils/dialectEngine.ts';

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

const VALID_VOICES: VoiceName[] = ['Fenrir', 'Charon', 'Puck', 'Kore', 'Zephyr'];
const VALID_MODELS: TtsModelId[] = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

function sanitizeSettings(raw: Partial<StudioSettings> | undefined): StudioSettings {
  return {
    voiceName: VALID_VOICES.includes(raw?.voiceName as VoiceName)
      ? (raw?.voiceName as VoiceName)
      : DEFAULT_SETTINGS.voiceName,
    model: VALID_MODELS.includes(raw?.model as TtsModelId)
      ? (raw?.model as TtsModelId)
      : DEFAULT_SETTINGS.model,
    dialect: raw?.dialect ?? DEFAULT_SETTINGS.dialect,
    persona: raw?.persona ?? DEFAULT_SETTINGS.persona,
    pacing: raw?.pacing ?? DEFAULT_SETTINGS.pacing,
    energy: raw?.energy ?? DEFAULT_SETTINGS.energy,
    strictVerbatim:
      typeof raw?.strictVerbatim === 'boolean'
        ? raw.strictVerbatim
        : DEFAULT_SETTINGS.strictVerbatim,
    naturalFillers:
      typeof raw?.naturalFillers === 'boolean'
        ? raw.naturalFillers
        : DEFAULT_SETTINGS.naturalFillers,
    colloquialNumbers:
      typeof raw?.colloquialNumbers === 'boolean'
        ? raw.colloquialNumbers
        : DEFAULT_SETTINGS.colloquialNumbers,
    lexicon: Array.isArray(raw?.lexicon) ? raw.lexicon : DEFAULT_SETTINGS.lexicon,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, apiKeyConfigured: configured });
  });

  app.post('/api/tts/generate', async (req: Request, res: Response) => {
    try {
      const { script, settings: rawSettings } = req.body as {
        script?: string;
        settings?: Partial<StudioSettings>;
      };

      if (typeof script !== 'string' || !script.trim()) {
        res.status(400).json({
          error: 'Please enter a script before generating studio audio.',
          code: 'EMPTY_SCRIPT',
        });
        return;
      }

      if (script.length > 3500) {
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
      const analysis = analyzeScriptForStudio(script, settings);

      const response = await ttsAi.models.generateContent({
        model: settings.model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: analysis.preparedText,
                speechMetadata: {
                  style: analysis.stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: settings.voiceName,
              },
            },
          },
        },
      });

      const inlinePart = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      )?.inlineData;

      const base64Audio = inlinePart?.data;
      const mimeType = inlinePart?.mimeType || 'audio/wav';

      if (!base64Audio) {
        res.status(502).json({
          error: 'The speech model did not return an audio waveform. Please try again.',
          code: 'EMPTY_AUDIO_RESPONSE',
        });
        return;
      }

      const wavBytes = new Uint8Array(Buffer.from(base64Audio, 'base64'));
      const { peaks, durationSeconds, sampleRate } = extractWavPeaks(wavBytes, 56);

      res.json({
        audioBase64: base64Audio,
        mimeType,
        durationSeconds,
        sampleRate,
        peaks,
        preparedText: analysis.preparedText,
        stylePrompt: analysis.stylePrompt,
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
      } else if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        friendlyMessage =
          'Rate limit or quota reached for speech synthesis. Please wait a moment and try again.';
      }

      console.error('TTS generation error:', errorObj);
      res.status(status).json({
        error: friendlyMessage,
        code: errorObj?.code || 'TTS_GENERATION_FAILED',
      });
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
