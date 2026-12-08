import test from 'node:test';
import assert from 'node:assert/strict';
import {
  concatAudio,
  decodeWav,
  encodeWav16,
  masterAudio,
  measureLoudness,
  limitPeaks,
  normalizeLoudness,
  samplePeakDb,
  trimSilence,
  type PcmAudio,
} from './audioMaster.ts';
import { encodeMp3 } from './mp3Encoder.ts';

function sine(freq: number, amp: number, seconds: number, sampleRate = 48000): PcmAudio {
  const n = Math.round(seconds * sampleRate);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  return { samples, sampleRate };
}

test('measureLoudness matches the BS.1770 reference: full-scale 997 Hz sine ≈ -3.01 LUFS', () => {
  const lufs = measureLoudness(sine(997, 1, 5));
  assert.ok(Math.abs(lufs - -3.01) < 0.1, `got ${lufs}`);
});

test('measureLoudness is -20 dB lower for a -20 dB sine and works at 24 kHz', () => {
  const lufs = measureLoudness(sine(997, 0.1, 5, 24000));
  assert.ok(Math.abs(lufs - -23.01) < 0.2, `got ${lufs}`);
});

test('measureLoudness returns -Infinity for silence', () => {
  assert.equal(measureLoudness({ samples: new Float32Array(48000), sampleRate: 48000 }), -Infinity);
});

test('normalizeLoudness reaches the target when there is headroom', () => {
  const r = normalizeLoudness(sine(997, 0.05, 5, 24000), -16);
  assert.ok(Math.abs(measureLoudness(r.audio) - -16) < 0.3);
  assert.equal(r.limited, false);
});

/** Speech-like: quiet body with sharp transients (high crest factor). */
function peaky(seconds: number, sr = 24000): PcmAudio {
  const n = Math.round(seconds * sr);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    samples[i] = 0.08 * Math.sin((2 * Math.PI * 220 * i) / sr) * (0.6 + 0.4 * Math.sin((2 * Math.PI * 3 * i) / sr));
  }
  for (let p = sr / 4; p < n; p += sr / 2) {
    for (let k = 0; k < 40; k++) samples[p + k] = 0.89 * Math.sin((Math.PI * k) / 40);
  }
  return { samples, sampleRate: sr };
}

test('normalizeLoudness uses the limiter to reach the target on peaky audio without crossing the ceiling', () => {
  const src = peaky(6);
  const r = normalizeLoudness(src, -16, -1);
  assert.equal(r.limited, true);
  assert.ok(Math.abs(r.outputLufs - -16) < 0.5, `got ${r.outputLufs}`);
  assert.ok(samplePeakDb(r.audio.samples) <= -1 + 0.01, `peak ${samplePeakDb(r.audio.samples)}`);
  assert.equal(r.missedTarget, false);
});

test('limitPeaks leaves audio under the ceiling untouched', () => {
  const src = sine(440, 0.5, 1, 24000);
  assert.equal(limitPeaks(src, -1), src);
});

test('trimSilence removes leading/trailing silence but keeps padding', () => {
  const sr = 24000;
  const tone = sine(440, 0.5, 1, sr).samples;
  const samples = new Float32Array(sr * 3);
  samples.set(tone, sr); // 1 s silence, 1 s tone, 1 s silence
  const out = trimSilence({ samples, sampleRate: sr }, -45, 100);
  const seconds = out.samples.length / sr;
  assert.ok(seconds > 1.15 && seconds < 1.3, `got ${seconds}`);
});

test('WAV encode/decode round trip', () => {
  const src = sine(440, 0.5, 0.2, 24000);
  const back = decodeWav(encodeWav16(src));
  assert.equal(back.sampleRate, 24000);
  assert.equal(back.samples.length, src.samples.length);
  assert.ok(Math.abs(back.samples[100] - src.samples[100]) < 1e-3);
});

test('concatAudio inserts gaps between clips', () => {
  const a = sine(440, 0.5, 1, 24000);
  const joined = concatAudio([a, a, a], 500);
  assert.equal(joined.samples.length, 24000 * 3 + 12000 * 2);
});

test('masterAudio with "original" keeps the level', () => {
  const src = sine(997, 0.1, 3, 24000);
  const r = masterAudio(src, { loudness: 'original', trim: false });
  assert.equal(r.audio, src);
});

test('encodeMp3 produces an MPEG audio stream at 24 kHz', async () => {
  const mp3 = await encodeMp3(sine(440, 0.5, 1, 24000));
  assert.ok(mp3.length > 1000);
  // Frame sync: 11 set bits at the start of the first frame.
  assert.equal(mp3[0], 0xff);
  assert.equal(mp3[1] & 0xe0, 0xe0);
});
