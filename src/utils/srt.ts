/**
 * Approximate subtitles (SRT) for a take. The TTS gives no word timings, so
 * each caption gets a share of the speech time in proportion to its length,
 * and caption boundaries are then moved to the nearest pause in the audio.
 */
import { speechBounds, type PcmAudio } from './audioMaster.ts';
import { splitSpeakerLine } from './dialectEngine.ts';

export const MAX_CAPTION_CHARS = 84;
export const MAX_LINE_CHARS = 42;
const SNAP_WINDOW_SECONDS = 0.6;
const MIN_CAPTION_SECONDS = 0.7;

export interface Caption {
  start: number;
  end: number;
  text: string;
}

/** A stretch of the take and the script text spoken in it (one per project segment). */
export interface TimedText {
  start: number;
  end: number;
  text: string;
}

/**
 * Removes [cue tags] and extra spaces. Dialogue "Name:" labels stay: they
 * show viewers who is talking, on the first caption of each turn.
 */
export function cleanSubtitleText(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\[[^\]\n]*\]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function wrapWords(text: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + word.length > max) {
      out.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) out.push(line);
  return out;
}

/** Breaks cleaned text into captions of at most MAX_CAPTION_CHARS, at sentence ends where possible. */
export function splitCaptions(text: string, max = MAX_CAPTION_CHARS): string[] {
  const captions: string[] = [];
  for (const line of text.split('\n')) {
    const sentences = line.split(/(?<=[.!?؟…])\s+/).filter(Boolean);
    for (const sentence of sentences) {
      if (sentence.length <= max) {
        captions.push(sentence);
        continue;
      }
      const clauses = sentence.split(/(?<=[،,؛;:])\s+/).filter(Boolean);
      let current = '';
      for (const clause of clauses) {
        if (clause.length > max) {
          if (current) captions.push(current);
          current = '';
          captions.push(...wrapWords(clause, max));
        } else if (!current) {
          current = clause;
        } else if (current.length + 1 + clause.length <= max) {
          current = `${current} ${clause}`;
        } else {
          captions.push(current);
          current = clause;
        }
      }
      if (current) captions.push(current);
    }
  }
  return captions;
}

/** Splits a caption into two balanced lines when it is too long for one. */
export function layoutCaption(text: string, maxLine = MAX_LINE_CHARS): string {
  if (text.length <= maxLine) return text;
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  }
  return best < 0 ? text : `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

/** Middles of pauses (≥ minMs of audio below thresholdDb) between `from` and `to` seconds. */
export function findPauses(audio: PcmAudio, from = 0, to = Infinity, thresholdDb = -40, minMs = 120): number[] {
  const { samples, sampleRate } = audio;
  const win = Math.max(1, Math.round(sampleRate * 0.02));
  const threshold = Math.pow(10, thresholdDb / 20);
  const first = Math.max(0, Math.floor(from * sampleRate));
  const last = Math.min(samples.length, Math.ceil(Math.min(to, samples.length / sampleRate) * sampleRate));
  const pauses: number[] = [];
  let runStart = -1;
  const close = (endIndex: number) => {
    if (runStart >= 0 && ((endIndex - runStart) / sampleRate) * 1000 >= minMs) {
      pauses.push((runStart + endIndex) / 2 / sampleRate);
    }
    runStart = -1;
  };
  for (let i = first; i < last; i += win) {
    let sum = 0;
    const end = Math.min(last, i + win);
    for (let j = i; j < end; j++) sum += samples[j] * samples[j];
    const rms = Math.sqrt(sum / Math.max(1, end - i));
    if (rms < threshold) {
      if (runStart < 0) runStart = i;
    } else {
      close(i);
    }
  }
  close(last);
  return pauses;
}

/** Times the captions of `text` across the speech found between `start` and `end`. */
export function timeCaptions(audio: PcmAudio, region: TimedText, dialogue = false): Caption[] {
  const captions = splitCaptions(cleanSubtitleText(region.text));
  if (captions.length === 0) return [];

  const sr = audio.sampleRate;
  const a = Math.max(0, Math.round(region.start * sr));
  const b = Math.min(audio.samples.length, Math.round(region.end * sr));
  const bounds = speechBounds({ samples: audio.samples.subarray(a, b), sampleRate: sr });
  const speechStart = bounds ? region.start + bounds.start / sr : region.start;
  const speechEnd = bounds ? region.start + bounds.end / sr : region.end;
  const span = Math.max(0.1, speechEnd - speechStart);

  // Speaker labels are shown but not spoken, so they take no time.
  const spoken = (c: string) => (dialogue ? (splitSpeakerLine(c)?.text ?? c) : c);
  const weights = captions.map((c) => spoken(c).replace(/\s/g, '').length + 2);
  const total = weights.reduce((n, w) => n + w, 0);
  const pauses = findPauses(audio, speechStart, speechEnd);

  const cuts: number[] = [speechStart];
  let acc = 0;
  for (let i = 0; i < captions.length - 1; i++) {
    acc += weights[i];
    let cut = speechStart + (span * acc) / total;
    let nearest = Infinity;
    for (const p of pauses) {
      if (Math.abs(p - cut) <= SNAP_WINDOW_SECONDS && Math.abs(p - cut) < Math.abs(nearest - cut)) nearest = p;
    }
    if (Number.isFinite(nearest)) cut = nearest;
    // Keep cuts in order and each caption readable.
    cut = Math.max(cut, cuts[cuts.length - 1] + MIN_CAPTION_SECONDS);
    cuts.push(Math.min(cut, speechEnd));
  }
  cuts.push(speechEnd);

  return captions.map((text, i) => ({
    start: cuts[i],
    end: Math.max(cuts[i + 1], cuts[i] + 0.3),
    text: layoutCaption(text),
  }));
}

export function formatSrtTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`;
}

export function buildSrt(captions: Caption[]): string {
  return captions
    .map((c, i) => `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text}\n`)
    .join('\n');
}

/**
 * Captions for a whole take. `regions` are the project segments' places in
 * the audio (when the take was joined from a project); otherwise the whole
 * take is one region. `offset` shifts everything (e.g. after trimming).
 */
export function captionsForTake(
  audio: PcmAudio,
  script: string,
  options: { regions?: TimedText[]; dialogue?: boolean; offset?: number } = {}
): Caption[] {
  const duration = audio.samples.length / audio.sampleRate;
  const regions = options.regions?.length ? options.regions : [{ start: 0, end: duration, text: script }];
  const offset = options.offset ?? 0;
  return regions
    .flatMap((r) => timeCaptions(audio, r, options.dialogue))
    .map((c) => ({ ...c, start: Math.max(0, c.start - offset), end: Math.max(0, c.end - offset) }))
    .filter((c) => c.end > c.start);
}
