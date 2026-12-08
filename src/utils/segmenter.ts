/**
 * Splits a long script into segments the TTS endpoint can take one at a time.
 * Paragraphs (blank lines) always start a new segment; long paragraphs are
 * cut at sentence ends, then at commas, then at word boundaries. Cue tags such
 * as [وقفة 0.5ث] are never split.
 */

export const DEFAULT_SEGMENT_CHARS = 900;
export const MAX_PROJECT_CHARS = 40000;

export interface ScriptSegment {
  index: number;
  text: string;
  /** True when this segment starts a new paragraph (gets a longer pause when joined). */
  paragraphStart: boolean;
}

// Splits after sentence punctuation that is followed by whitespace, so "0.5" stays whole.
const SENTENCE_BREAK = /(?<=[.!?؟…])\s+|\n+/;
const CLAUSE_BREAK = /(?<=[،,؛;:])\s+/;

/** Splits text into pieces with `pattern`, but never inside [cue tags]. */
function splitOutsideTags(text: string, pattern: RegExp): string[] {
  const placeholders: string[] = [];
  const masked = text.replace(/\[[^\]\n]*\]/g, (m) => {
    placeholders.push(m);
    return `\u0000${placeholders.length - 1}\u0000`;
  });
  return masked
    .split(pattern)
    .map((part) => part.replace(/\u0000(\d+)\u0000/g, (_, i: string) => placeholders[Number(i)]).trim())
    .filter(Boolean);
}

function hardWrap(text: string, max: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    if (line && line.length + 1 + w.length > max) {
      out.push(line);
      line = w;
    } else {
      line = line ? `${line} ${w}` : w;
    }
  }
  if (line) out.push(line);
  return out;
}

/** Greedily packs pieces into chunks of at most `max` characters. */
function pack(pieces: string[], max: number): string[] {
  const out: string[] = [];
  let current = '';
  for (const piece of pieces) {
    if (!current) {
      current = piece;
    } else if (current.length + 1 + piece.length <= max) {
      current = `${current} ${piece}`;
    } else {
      out.push(current);
      current = piece;
    }
  }
  if (current) out.push(current);
  return out;
}

function splitParagraph(paragraph: string, max: number): string[] {
  if (paragraph.length <= max) return [paragraph];
  const pieces: string[] = [];
  for (const sentence of splitOutsideTags(paragraph, SENTENCE_BREAK)) {
    if (sentence.length <= max) {
      pieces.push(sentence);
      continue;
    }
    for (const clause of splitOutsideTags(sentence, CLAUSE_BREAK)) {
      if (clause.length <= max) pieces.push(clause);
      else pieces.push(...hardWrap(clause, max));
    }
  }
  return pack(pieces, max);
}

export function splitScript(text: string, maxChars = DEFAULT_SEGMENT_CHARS): ScriptSegment[] {
  const paragraphs = text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);

  const segments: ScriptSegment[] = [];
  for (const paragraph of paragraphs) {
    splitParagraph(paragraph, maxChars).forEach((chunk, i) => {
      segments.push({ index: segments.length, text: chunk, paragraphStart: i === 0 });
    });
  }
  return segments;
}

/** Stable short hash (FNV-1a) used to reuse audio for unchanged segments. */
export function hashKey(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') + input.length.toString(16);
}
