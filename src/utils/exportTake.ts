import { decodeWav, durationSeconds, encodeWav16, masterAudio, trimRange, type LoudnessPreset } from './audioMaster.ts';
import { buildSrt, captionsForTake } from './srt.ts';
import type { SavedTake } from './dialectEngine.ts';

export type ExportFormat = 'wav' | 'mp3';

export interface ExportOptions {
  format: ExportFormat;
  loudness: LoudnessPreset;
  trim: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'mp3',
  loudness: 'podcast',
  trim: true,
};

export interface ExportResult {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
  measuredLufs: number;
  outputLufs: number;
  missedTarget: boolean;
  seconds: number;
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function exportTake(take: SavedTake, options: ExportOptions): Promise<ExportResult> {
  const source = decodeWav(base64ToBytes(take.audioBase64));
  const mastered = masterAudio(source, { loudness: options.loudness, trim: options.trim });

  let bytes: Uint8Array;
  let mimeType: string;
  if (options.format === 'mp3') {
    const { encodeMp3 } = await import('./mp3Encoder.ts');
    bytes = await encodeMp3(mastered.audio);
    mimeType = 'audio/mpeg';
  } else {
    bytes = encodeWav16(mastered.audio);
    mimeType = 'audio/wav';
  }

  const suffix = options.loudness === 'original' ? '' : `-${options.loudness}`;
  return {
    bytes,
    mimeType,
    fileName: `jamal-voice-${take.voiceName.toLowerCase()}-${take.id.slice(-6)}${suffix}.${options.format}`,
    measuredLufs: mastered.measuredLufs,
    outputLufs: mastered.outputLufs,
    missedTarget: mastered.missedTarget,
    seconds: durationSeconds(mastered.audio),
  };
}

/**
 * Approximate SRT subtitles matching the audio `exportTake` produces with the
 * same options (trimming shifts the timings).
 */
export function exportSubtitles(take: SavedTake, options: Pick<ExportOptions, 'trim'>): { text: string; fileName: string; count: number } {
  const audio = decodeWav(base64ToBytes(take.audioBase64));
  const range = options.trim ? trimRange(audio) : null;
  const offset = range ? range.start / audio.sampleRate : 0;
  const limit = range ? (range.end - range.start) / audio.sampleRate : Infinity;
  const captions = captionsForTake(audio, take.script, {
    regions: take.regions,
    dialogue: take.dialogue,
    offset,
  }).map((c) => ({ ...c, end: Math.min(c.end, limit) }));
  return {
    text: buildSrt(captions.filter((c) => c.end > c.start)),
    fileName: `jamal-voice-${take.voiceName.toLowerCase()}-${take.id.slice(-6)}.srt`,
    count: captions.length,
  };
}
