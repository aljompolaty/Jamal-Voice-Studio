import type { StudioSettings, TtsModelId, VoiceName } from './dialectEngine.ts';
import type { Translations } from './i18n.ts';

export interface SpeechResponse {
  audioBase64: string;
  mimeType: string;
  durationSeconds?: number;
  sampleRate?: number;
  peaks?: number[];
  preparedText?: string;
  stylePrompt?: string;
  model?: TtsModelId;
  voiceName?: VoiceName;
}

export class TtsError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, code: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'TtsError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  /** Quota/rate errors that clear up if we wait. */
  get isRetryable(): boolean {
    if (this.code === 'UPSTREAM_DAILY_LIMIT') return false; // Waiting minutes will not help.
    return this.status === 429 || (this.status === 503 && this.code !== 'MISSING_API_KEY');
  }
}

export async function requestSpeech(
  script: string,
  settings: StudioSettings,
  signal?: AbortSignal,
  speakerOrder?: string[]
): Promise<SpeechResponse> {
  const response = await fetch('/api/tts/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ script, settings, speakerOrder }),
    signal,
  });

  let payload: Partial<SpeechResponse> & {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
  } = {};
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error page; handled below.
  }

  if (!response.ok || !payload.audioBase64) {
    const headerRetry = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
    throw new TtsError(
      payload.error || 'Unable to synthesize speech for this script.',
      response.ok ? 502 : response.status,
      payload.code || 'TTS_GENERATION_FAILED',
      payload.retryAfterSeconds ?? (Number.isFinite(headerRetry) ? headerRetry : undefined)
    );
  }
  return payload as SpeechResponse;
}

export interface ConversionResult {
  text: string;
  model: string;
  missingTags: string[];
}

/** Asks the server to rewrite `text` in Khartoum Sudanese colloquial. */
export async function requestConversion(
  text: string,
  suggestCues: boolean,
  signal?: AbortSignal
): Promise<ConversionResult> {
  const response = await fetch('/api/dialect/convert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, suggestCues }),
    signal,
  });
  let payload: Partial<ConversionResult> & { error?: string; code?: string; retryAfterSeconds?: number } = {};
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error page; handled below.
  }
  if (!response.ok || typeof payload.text !== 'string') {
    const headerRetry = Number.parseInt(response.headers.get('Retry-After') ?? '', 10);
    throw new TtsError(
      payload.error || 'Conversion failed.',
      response.ok ? 502 : response.status,
      payload.code || 'CONVERT_FAILED',
      payload.retryAfterSeconds ?? (Number.isFinite(headerRetry) ? headerRetry : undefined)
    );
  }
  return { text: payload.text, model: payload.model ?? '', missingTags: payload.missingTags ?? [] };
}

/** "11 ساعة و21 دقيقة" style wait, in the interface language. */
export function formatWaitLocalized(seconds: number | undefined, t: Translations): string {
  if (!seconds || !Number.isFinite(seconds)) return t.player.waitUnknown;
  const h = Math.floor(seconds / 3600);
  const m = Math.ceil((seconds % 3600) / 60);
  return h > 0
    ? t.player.waitHours.replace('{h}', String(h)).replace('{m}', String(m))
    : t.player.waitMinutes.replace('{m}', String(Math.max(1, m)));
}

/** True when stopping is the only sensible reaction (no retry will succeed soon). */
export function isDailyLimitError(err: unknown): boolean {
  return (
    err instanceof TtsError &&
    (err.code === 'DAILY_LIMIT' || err.code === 'GLOBAL_DAILY_LIMIT' || err.code === 'UPSTREAM_DAILY_LIMIT')
  );
}

/** Turns a generation error into a message in the interface language. */
export function localizeTtsError(err: unknown, t: Translations, model?: TtsModelId): string {
  if (err instanceof TtsError) {
    if (err.code === 'UPSTREAM_DAILY_LIMIT') {
      const template = model === 'gemini-3.8-flash-lite-tts' ? t.player.upstreamDailyLimitLite : t.player.upstreamDailyLimit;
      return template.replace('{wait}', formatWaitLocalized(err.retryAfterSeconds, t));
    }
    if (err.code === 'RATE_LIMITED' || err.code === 'UPSTREAM_RATE_LIMITED') return t.player.rateLimited;
    if (err.code === 'DAILY_LIMIT' || err.code === 'GLOBAL_DAILY_LIMIT') return t.player.dailyLimit;
    if (err.code === 'CONVERT_FAILED') return t.convert.failed;
    if (err.code === 'CONVERT_TOO_LONG') return t.convert.tooLong;
    if (err.code === 'NO_SPEAKERS') return t.editor.noSpeakers;
    if (err.code === 'TOO_MANY_SPEAKERS') return t.editor.tooManySpeakers.replace('{count}', '3+');
    return err.message;
  }
  return err instanceof Error ? err.message : 'Unexpected studio synthesis error.';
}
