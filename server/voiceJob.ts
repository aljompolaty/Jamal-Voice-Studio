/**
 * One complete "text in, audio file out" job, used by the MCP server so other
 * projects (e.g. curriculum apps) can produce studio audio without the web UI.
 * Long texts are split like a studio project, each piece is synthesized with
 * quota-aware retries, and the pieces are joined, mastered and encoded.
 */
import { buildTtsRequest, type TtsRequest } from './tts.ts';
import { ensureWav } from './audio.ts';
import { formatWait, isDailyQuotaError, parseRetryAfterSeconds } from './retryAfter.ts';
import { masterAudio, decodeWav, durationSeconds, encodeWav16, trimRange, type LoudnessPreset } from '../src/utils/audioMaster.ts';
import { dialogueSpeakers, parseDialogue, type StudioSettings } from '../src/utils/dialectEngine.ts';
import { base64ToBytes, bytesToBase64 } from '../src/utils/exportTake.ts';
import { joinSegments } from '../src/utils/projectJoin.ts';
import { splitScript, MAX_PROJECT_CHARS } from '../src/utils/segmenter.ts';
import { buildSrt, captionsForTake } from '../src/utils/srt.ts';

export { MAX_PROJECT_CHARS };

/** The part of GoogleGenAI this job uses; tests pass a fake. */
export interface SpeechModelClient {
  models: {
    generateContent(params: {
      model: string;
      contents: TtsRequest['contents'];
      config: { responseModalities: string[]; speechConfig: TtsRequest['speechConfig'] };
    }): Promise<{ candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] }>;
  };
}

export interface VoiceJobOptions {
  text: string;
  settings: StudioSettings;
  format: 'wav' | 'mp3';
  loudness: LoudnessPreset;
  trim: boolean;
  subtitles: boolean;
}

export interface VoiceJobResult {
  bytes: Uint8Array;
  mimeType: string;
  seconds: number;
  segments: number;
  outputLufs: number;
  srt?: string;
}

export interface VoiceJobHooks {
  /** Called before each piece and while waiting out a quota limit. */
  onProgress?: (done: number, total: number, message: string) => void;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
}

export class VoiceJobError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = 'VoiceJobError';
    this.code = code;
  }
}

function statusOf(err: unknown): number {
  const e = err as { status?: number; message?: string };
  if (typeof e?.status === 'number') return e.status;
  const m = /"code"\s*:\s*(\d{3})/.exec(e?.message ?? '');
  return m ? Number(m[1]) : 500;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Synthesizes one piece of text, waiting out 429/503 responses. Returns WAV bytes. */
export async function synthesizePiece(
  client: SpeechModelClient,
  text: string,
  settings: StudioSettings,
  speakerOrder: string[] | undefined,
  hooks: VoiceJobHooks & { label?: string } = {}
): Promise<Uint8Array> {
  const request = buildTtsRequest(text, settings, speakerOrder);
  const sleep = hooks.sleep ?? defaultSleep;
  const maxAttempts = hooks.maxAttempts ?? 6;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await client.models.generateContent({
        model: settings.model,
        contents: request.contents,
        config: { responseModalities: ['AUDIO'], speechConfig: request.speechConfig },
      });
      const inline = response.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) throw new VoiceJobError('The speech model returned no audio.', 'EMPTY_AUDIO_RESPONSE');
      return ensureWav(base64ToBytes(inline.data), inline.mimeType ?? '').bytes;
    } catch (err) {
      const status = statusOf(err);
      const message = (err as Error)?.message ?? '';
      if (status === 429 && isDailyQuotaError(message)) {
        const wait = parseRetryAfterSeconds(message, 2 * 86_400);
        const other = settings.model === 'gemini-3.8-flash-lite-tts' ? undefined : 'gemini-3.8-flash-lite-tts';
        throw new VoiceJobError(
          `Gemini's free daily quota for ${settings.model} is used up` +
            (wait ? `; it resets in ${formatWait(wait)}` : '') +
            (other ? `. Retry with model "${other}" (separate quota) or enable billing on the key.` : '. Enable billing on the key or wait for the reset.'),
          'UPSTREAM_DAILY_LIMIT'
        );
      }
      const retryable = status === 429 || status === 503 || status === 500;
      if (!retryable || attempt >= maxAttempts) {
        if (status === 429) {
          throw new VoiceJobError('Gemini quota reached; try again later or use a paid key.', 'UPSTREAM_RATE_LIMITED');
        }
        if (status === 401 || status === 403) {
          throw new VoiceJobError('Gemini API authentication failed. Check GEMINI_API_KEY.', 'AUTH_FAILED');
        }
        throw err;
      }
      const wait = Math.min(90, parseRetryAfterSeconds(message) ?? 20) + 1;
      hooks.onProgress?.(0, 0, `${hooks.label ?? 'Piece'}: model busy (${status}), retrying in ${wait}s`);
      await sleep(wait * 1000);
    }
  }
}

export async function runVoiceJob(
  client: SpeechModelClient,
  options: VoiceJobOptions,
  hooks: VoiceJobHooks = {}
): Promise<VoiceJobResult> {
  const text = options.text.trim();
  if (!text) throw new VoiceJobError('Text is empty.', 'EMPTY_SCRIPT');
  if (text.length > MAX_PROJECT_CHARS) {
    throw new VoiceJobError(`Text is longer than ${MAX_PROJECT_CHARS} characters; split it into several files.`, 'SCRIPT_TOO_LONG');
  }

  const dialogue = options.settings.dialogueMode;
  const pieces = splitScript(text, undefined, { dialogue });
  if (pieces.length === 0) throw new VoiceJobError('Nothing to read after cleaning the text.', 'EMPTY_SCRIPT');
  const speakerOrder = dialogue ? dialogueSpeakers(parseDialogue(text)) : undefined;

  const parts: { audioBase64: string; paragraphStart: boolean; text: string }[] = [];
  for (const piece of pieces) {
    const label = `Piece ${piece.index + 1}/${pieces.length}`;
    hooks.onProgress?.(piece.index, pieces.length, `${label}: generating`);
    const wav = await synthesizePiece(client, piece.text, options.settings, speakerOrder, { ...hooks, label });
    parts.push({ audioBase64: bytesToBase64(wav), paragraphStart: piece.paragraphStart, text: piece.text });
  }
  hooks.onProgress?.(pieces.length, pieces.length, 'Joining and mastering');

  // One piece: use it as is (joinSegments would trim its edges); several: join with natural pauses.
  const joined =
    parts.length === 1
      ? (() => {
          const audio = decodeWav(base64ToBytes(parts[0].audioBase64));
          return { audioBase64: parts[0].audioBase64, regions: [{ start: 0, end: durationSeconds(audio), text: parts[0].text }] };
        })()
      : joinSegments(parts);
  const source = decodeWav(base64ToBytes(joined.audioBase64));
  const mastered = masterAudio(source, { loudness: options.loudness, trim: options.trim });

  let bytes: Uint8Array;
  let mimeType: string;
  if (options.format === 'mp3') {
    const { encodeMp3 } = await import('../src/utils/mp3Encoder.ts');
    bytes = await encodeMp3(mastered.audio);
    mimeType = 'audio/mpeg';
  } else {
    bytes = encodeWav16(mastered.audio);
    mimeType = 'audio/wav';
  }

  let srt: string | undefined;
  if (options.subtitles) {
    const range = options.trim ? trimRange(source) : null;
    const offset = range ? range.start / source.sampleRate : 0;
    const limit = durationSeconds(mastered.audio);
    const captions = captionsForTake(source, text, { regions: joined.regions, dialogue, offset })
      .map((c) => ({ ...c, end: Math.min(c.end, limit) }))
      .filter((c) => c.end > c.start);
    srt = buildSrt(captions);
  }

  return {
    bytes,
    mimeType,
    seconds: Number(durationSeconds(mastered.audio).toFixed(2)),
    segments: pieces.length,
    outputLufs: Number(mastered.outputLufs.toFixed(1)),
    srt,
  };
}
