import test from 'node:test';
import assert from 'node:assert/strict';
import { blendSpectrumBars, downsampleFrequencyBins } from './audioSpectrum';

test('downsampleFrequencyBins produces exact barCount within [0.08, 1]', () => {
  const fft = new Uint8Array(64);
  for (let i = 0; i < fft.length; i++) {
    fft[i] = i < 16 ? 220 : 40;
  }

  const bars = downsampleFrequencyBins(fft, 24);
  assert.equal(bars.length, 24);
  for (const b of bars) {
    assert.ok(b >= 0.08 && b <= 1);
  }
  assert.ok(bars[0] > bars[20]);
});

test('downsampleFrequencyBins handles empty frequency array gracefully', () => {
  const bars = downsampleFrequencyBins(new Uint8Array(0), 12);
  assert.equal(bars.length, 12);
  assert.ok(bars.every((v) => v === 0.08));
});

test('blendSpectrumBars applies faster attack than release smoothing', () => {
  const prev = [0.2, 0.8];
  const next = [1.0, 0.1];
  const blended = blendSpectrumBars(prev, next, 0.6, 0.2);
  assert.equal(blended.length, 2);
  assert.ok(blended[0] > 0.6); // fast rise
  assert.ok(blended[1] > 0.6); // gradual decay
});
