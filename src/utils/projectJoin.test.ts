import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeWav, encodeWav16, type PcmAudio } from './audioMaster.ts';
import { base64ToBytes, bytesToBase64 } from './exportTake.ts';
import { PARAGRAPH_GAP_MS, SENTENCE_GAP_MS, joinSegments } from './projectJoin.ts';

function clip(seconds: number, silenceEach = 0.5, sr = 24000): string {
  const pad = Math.round(silenceEach * sr);
  const n = Math.round(seconds * sr);
  const samples = new Float32Array(pad * 2 + n);
  for (let i = 0; i < n; i++) samples[pad + i] = 0.4 * Math.sin((2 * Math.PI * 300 * i) / sr);
  const audio: PcmAudio = { samples, sampleRate: sr };
  return bytesToBase64(encodeWav16(audio));
}

test('joinSegments trims each clip and inserts sentence/paragraph pauses', () => {
  const joined = joinSegments([
    { audioBase64: clip(1), paragraphStart: true },
    { audioBase64: clip(1), paragraphStart: false },
    { audioBase64: clip(1), paragraphStart: true },
  ]);
  const expected = 3 + 3 * 2 * 0.06 + SENTENCE_GAP_MS / 1000 + PARAGRAPH_GAP_MS / 1000;
  assert.ok(Math.abs(joined.durationSeconds - expected) < 0.05, `got ${joined.durationSeconds}, want ≈${expected}`);
  assert.equal(joined.peaks.length, 56);
  const decoded = decodeWav(base64ToBytes(joined.audioBase64));
  assert.equal(decoded.sampleRate, 24000);
});

test('joinSegments rejects an empty list', () => {
  assert.throws(() => joinSegments([]));
});
