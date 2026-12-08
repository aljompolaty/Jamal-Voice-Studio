import { concatAudio, decodeWav, durationSeconds, encodeWav16, trimSilence } from './audioMaster.ts';
import { extractWavPeaks } from './dialectEngine.ts';
import { base64ToBytes, bytesToBase64 } from './exportTake.ts';

export const SENTENCE_GAP_MS = 350;
export const PARAGRAPH_GAP_MS = 750;

export interface JoinInput {
  audioBase64: string;
  paragraphStart: boolean;
  /** Script text of the segment; kept with its place in the joined audio for subtitles. */
  text?: string;
}

export interface JoinedAudio {
  audioBase64: string;
  durationSeconds: number;
  peaks: number[];
  /** Where each segment sits in the joined audio, in seconds. */
  regions: { start: number; end: number; text: string }[];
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
  const gapMs = (i: number) => (parts[i].paragraphStart ? PARAGRAPH_GAP_MS : SENTENCE_GAP_MS);
  const joined = concatAudio(clips, gapMs);
  const regions: JoinedAudio['regions'] = [];
  let cursor = 0;
  clips.forEach((clip, i) => {
    if (i > 0) cursor += Math.round((gapMs(i) / 1000) * clip.sampleRate);
    const start = cursor / clip.sampleRate;
    cursor += clip.samples.length;
    regions.push({ start: Number(start.toFixed(3)), end: Number((cursor / clip.sampleRate).toFixed(3)), text: parts[i].text ?? '' });
  });
  const wav = encodeWav16(joined);
  return {
    regions,
    audioBase64: bytesToBase64(wav),
    durationSeconds: Number(durationSeconds(joined).toFixed(2)),
    peaks: extractWavPeaks(wav, 56).peaks,
  };
}
