import { concatAudio, decodeWav, durationSeconds, encodeWav16, trimSilence } from './audioMaster.ts';
import { extractWavPeaks } from './dialectEngine.ts';
import { base64ToBytes, bytesToBase64 } from './exportTake.ts';

export const SENTENCE_GAP_MS = 350;
export const PARAGRAPH_GAP_MS = 750;

export interface JoinInput {
  audioBase64: string;
  paragraphStart: boolean;
}

export interface JoinedAudio {
  audioBase64: string;
  durationSeconds: number;
  peaks: number[];
}

/**
 * Joins generated segments into one WAV. Each clip's own leading/trailing
 * silence is trimmed first so the pauses between segments are consistent:
 * a short one inside a paragraph, a longer one between paragraphs.
 */
export function joinSegments(parts: JoinInput[]): JoinedAudio {
  if (parts.length === 0) throw new Error('Nothing to join.');
  const clips = parts.map((p) => {
    const audio = decodeWav(base64ToBytes(p.audioBase64));
    const trimmed = trimSilence(audio, -45, 60);
    return trimmed.samples.length > 0 ? trimmed : audio;
  });
  const joined = concatAudio(clips, (i) => (parts[i].paragraphStart ? PARAGRAPH_GAP_MS : SENTENCE_GAP_MS));
  const wav = encodeWav16(joined);
  return {
    audioBase64: bytesToBase64(wav),
    durationSeconds: Number(durationSeconds(joined).toFixed(2)),
    peaks: extractWavPeaks(wav, 56).peaks,
  };
}
