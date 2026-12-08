import type { StudioSettings, TtsModelId, VoiceName } from './dialectEngine.ts';
import type { CountForms, Translations } from './i18n.ts';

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

/** Picks the counted phrase for n ("ساعتين", "10 ساعات", "11 ساعة"). */
export function countPhrase(n: number, forms: CountForms): string {
  const form = n === 1 ? forms.one : n === 2 ? forms.two : n >= 3 && n <= 10 ? forms.few : forms.many;
  return form.replace('{n}', String(n));
}

/** "10 ساعات و21 دقيقة" style wait, in the interface language. */
export function formatWaitLocalized(seconds: number | undefined, t: Translations): string {
  if (!seconds || !Number.isFinite(seconds)) return t.player.waitUnknown;
  let h = Math.floor(seconds / 3600);
  let m = Math.ceil((seconds % 3600) / 60);
  if (m === 60) {
    h += 1;
    m = 0;
  }
  if (h === 0) return countPhrase(Math.max(1, m), t.player.minuteForms);
  const hours = countPhrase(h, t.player.hourForms);
  return m === 0 ? hours : t.player.waitHours.replace('{h}', hours).replace('{m}', countPhrase(m, t.player.minuteForms));
}

/** True when stopping is the only sensible reaction (no retry will succeed soon). */
export function isDailyLimitError(err: unknown): boolean {
  return (
    err instanceof TtsError &&
    (err.code === 'DAILY_LIMIT' || err.code === 'GLOBAL_DAILY_LIMIT' || err.code === 'UPSTREAM_DAILY_LIMIT')
  );
}

/** What the error banner should offer after a failed generation. */
export type ErrorRecovery = 'retry' | 'switchToFast' | 'none';

/**
 * Picks the banner action for a failed generation. Gemini's daily quota is
 * per model, so on the studio model the useful move is switching to Fast;
 * on any other daily limit, retrying today cannot succeed.
 */
export function errorRecovery(err: unknown, model?: TtsModelId): ErrorRecovery {
  if (!isDailyLimitError(err)) return 'retry';
  if ((err as TtsError).code === 'UPSTREAM_DAILY_LIMIT' && model !== 'gemini-3.8-flash-lite-tts') {
    return 'switchToFast';
  }
  return 'none';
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
