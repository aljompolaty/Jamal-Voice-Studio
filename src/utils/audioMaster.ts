/**
 * Audio mastering in the browser: decode WAV, measure loudness (ITU-R BS.1770 /
 * EBU R128 integrated LUFS), trim silence, normalize, join segments, and
 * encode back to WAV. MP3 encoding lives in mp3Encoder.ts (loaded lazily).
 */

export interface PcmAudio {
  /** Mono samples in [-1, 1]. */
  samples: Float32Array;
  sampleRate: number;
}

// ---------- WAV decode / encode ----------

export function decodeWav(bytes: Uint8Array): PcmAudio {
  if (bytes.byteLength < 44) throw new Error('WAV data is too short.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a WAV file.');

  let format = 1;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let dataOffset = -1;
  let dataLength = 0;

  let cursor = 12;
  while (cursor + 8 <= bytes.byteLength) {
    const id = tag(cursor);
    const size = view.getUint32(cursor + 4, true);
    const body = cursor + 8;
    if (id === 'fmt ') {
      format = view.getUint16(body, true);
      channels = view.getUint16(body + 2, true) || 1;
      sampleRate = view.getUint32(body + 4, true) || 24000;
      bitsPerSample = view.getUint16(body + 14, true) || 16;
    } else if (id === 'data') {
      dataOffset = body;
      dataLength = Math.min(size, bytes.byteLength - body);
      break;
    }
    cursor = body + size + (size % 2);
  }
  if (dataOffset < 0) throw new Error('WAV file has no audio data.');

  const bytesPerSample = bitsPerSample / 8;
  const frameCount = Math.floor(dataLength / (bytesPerSample * channels));
  const samples = new Float32Array(frameCount);
  const isFloat = format === 3;

  for (let f = 0; f < frameCount; f++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const pos = dataOffset + (f * channels + c) * bytesPerSample;
      let v: number;
      if (isFloat && bitsPerSample === 32) v = view.getFloat32(pos, true);
      else if (bitsPerSample === 16) v = view.getInt16(pos, true) / 32768;
      else if (bitsPerSample === 24) {
        const raw = bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16);
        v = ((raw << 8) >> 8) / 8388608;
      } else if (bitsPerSample === 32) v = view.getInt32(pos, true) / 2147483648;
      else if (bitsPerSample === 8) v = (bytes[pos] - 128) / 128;
      else throw new Error(`Unsupported WAV bit depth: ${bitsPerSample}.`);
      sum += v;
    }
    samples[f] = sum / channels;
  }
  return { samples, sampleRate };
}

export function floatToInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return out;
}

export function encodeWav16(audio: PcmAudio): Uint8Array {
  const pcm = floatToInt16(audio.samples);
  const dataBytes = pcm.length * 2;
  const out = new Uint8Array(44 + dataBytes);
  const v = new DataView(out.buffer);
  const ascii = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, audio.sampleRate, true);
  v.setUint32(28, audio.sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, dataBytes, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, pcm[i], true);
  return out;
}

// ---------- Loudness (BS.1770-4) ----------

interface Biquad {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

/**
 * K-weighting filter stages for any sample rate (libebur128 formulation; at
 * 48 kHz it reproduces the ITU-R BS.1770 coefficients exactly).
 */
function kWeightingFilters(fs: number): Biquad[] {
  // Stage 1: high shelf (head acoustics)
  let f0 = 1681.974450955533;
  const G = 3.999843853973347;
  let Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / fs);
  const Vh = Math.pow(10, G / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let a0 = 1 + K / Q + K * K;
  const shelf: Biquad = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };

  // Stage 2: high pass (RLB weighting)
  f0 = 38.13547087602444;
  Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / fs);
  a0 = 1 + K / Q + K * K;
  const highPass: Biquad = {
    b0: 1,
    b1: -2,
    b2: 1,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  return [shelf, highPass];
}

function applyBiquad(input: Float32Array, f: Biquad): Float32Array {
  const out = new Float32Array(input.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = f.b0 * x + f.b1 * x1 + f.b2 * x2 - f.a1 * y1 - f.a2 * y2;
    out[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
  return out;
}

/** Integrated loudness in LUFS, or -Infinity for silence / audio under 400 ms. */
export function measureLoudness(audio: PcmAudio): number {
  const { samples, sampleRate } = audio;
  let weighted = samples;
  for (const f of kWeightingFilters(sampleRate)) weighted = applyBiquad(weighted, f);

  const blockSize = Math.round(0.4 * sampleRate);
  const step = Math.round(0.1 * sampleRate); // 75% overlap
  if (weighted.length < blockSize) return -Infinity;

  const blockPowers: number[] = [];
  for (let start = 0; start + blockSize <= weighted.length; start += step) {
    let sum = 0;
    for (let i = start; i < start + blockSize; i++) sum += weighted[i] * weighted[i];
    blockPowers.push(sum / blockSize);
  }

  const toLufs = (power: number) => -0.691 + 10 * Math.log10(power);
  const absGated = blockPowers.filter((p) => p > 0 && toLufs(p) > -70);
  if (absGated.length === 0) return -Infinity;
  const mean = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const relativeThreshold = toLufs(mean(absGated)) - 10;
  const relGated = absGated.filter((p) => toLufs(p) > relativeThreshold);
  return toLufs(mean(relGated.length ? relGated : absGated));
}

export function samplePeakDb(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
  }
  return peak > 0 ? 20 * Math.log10(peak) : -Infinity;
}

// ---------- Editing ----------

/** Sample range from the first to the last 10 ms window louder than `thresholdDb`; null if all quiet. */
export function speechBounds(audio: PcmAudio, thresholdDb = -45): { start: number; end: number } | null {
  const { samples, sampleRate } = audio;
  const threshold = Math.pow(10, thresholdDb / 20);
  const window = Math.max(1, Math.round(sampleRate * 0.01)); // 10 ms
  const loud = (start: number) => {
    let peak = 0;
    const end = Math.min(samples.length, start + window);
    for (let i = start; i < end; i++) peak = Math.max(peak, Math.abs(samples[i]));
    return peak >= threshold;
  };
  let first = 0;
  while (first < samples.length && !loud(first)) first += window;
  if (first >= samples.length) return null;
  let last = samples.length - window;
  while (last > first && !loud(last)) last -= window;
  return { start: first, end: Math.min(samples.length, last + window) };
}

/** The sample range trimSilence keeps; null when the audio is silent. */
export function trimRange(audio: PcmAudio, thresholdDb = -45, padMs = 120): { start: number; end: number } | null {
  const bounds = speechBounds(audio, thresholdDb);
  if (!bounds) return null;
  const pad = Math.round((padMs / 1000) * audio.sampleRate);
  return { start: Math.max(0, bounds.start - pad), end: Math.min(audio.samples.length, bounds.end + pad) };
}

/** Removes leading/trailing audio quieter than `thresholdDb`, keeping `padMs` of air. */
export function trimSilence(audio: PcmAudio, thresholdDb = -45, padMs = 120): PcmAudio {
  const range = trimRange(audio, thresholdDb, padMs);
  if (!range) return { samples: new Float32Array(0), sampleRate: audio.sampleRate };
  return { samples: audio.samples.slice(range.start, range.end), sampleRate: audio.sampleRate };
}

export function applyGainDb(audio: PcmAudio, gainDb: number): PcmAudio {
  const g = Math.pow(10, gainDb / 20);
  const out = new Float32Array(audio.samples.length);
  for (let i = 0; i < out.length; i++) out[i] = audio.samples[i] * g;
  return { samples: out, sampleRate: audio.sampleRate };
}

/**
 * Look-ahead peak limiter. The gain curve dips smoothly *before* each peak that
 * would cross `ceilingDb` and recovers over `releaseMs`, so short speech
 * transients are tamed without clipping or audible clicks.
 */
export function limitPeaks(audio: PcmAudio, ceilingDb = -1, lookaheadMs = 5, releaseMs = 80): PcmAudio {
  const { samples, sampleRate } = audio;
  const n = samples.length;
  const ceiling = Math.pow(10, ceilingDb / 20);
  const L = Math.max(1, Math.round((lookaheadMs / 1000) * sampleRate));

  // Gain each sample would need on its own.
  const need = new Float32Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(samples[i]);
    need[i] = a > ceiling ? ceiling / a : 1;
    if (need[i] < 1) any = true;
  }
  if (!any) return audio;

  // Sliding minimum over [i - L, i + L] (monotonic deque, O(n)).
  const minimum = new Float32Array(n);
  const dq = new Int32Array(n);
  let head = 0;
  let tail = 0;
  let next = 0;
  for (let i = 0; i < n; i++) {
    const hi = Math.min(n - 1, i + L);
    while (next <= hi) {
      while (tail > head && need[dq[tail - 1]] >= need[next]) tail--;
      dq[tail++] = next++;
    }
    while (dq[head] < i - L) head++;
    minimum[i] = need[dq[head]];
  }

  // Moving average over L samples smooths the attack; every value averaged near
  // a peak is already <= that peak's need, so the ceiling still holds.
  const smooth = new Float32Array(n);
  const half = Math.floor(L / 2);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < Math.min(n, half + 1); i++) {
    sum += minimum[i];
    count++;
  }
  for (let i = 0; i < n; i++) {
    smooth[i] = sum / count;
    const add = i + half + 1;
    const drop = i - half;
    if (add < n) {
      sum += minimum[add];
      count++;
    }
    if (drop >= 0) {
      sum -= minimum[drop];
      count--;
    }
  }

  // Slow release: gain may fall instantly but rises back gradually.
  const release = 1 - Math.exp(-1 / ((releaseMs / 1000) * sampleRate));
  const out = new Float32Array(n);
  let g = 1;
  for (let i = 0; i < n; i++) {
    const target = Math.min(smooth[i], need[i]);
    g = target < g ? target : g + (target - g) * release;
    out[i] = samples[i] * g;
  }
  return { samples: out, sampleRate };
}

export interface NormalizeResult {
  audio: PcmAudio;
  measuredLufs: number;
  outputLufs: number;
  gainDb: number;
  /** True when the limiter had to catch peaks to reach the target. */
  limited: boolean;
  /** True when the output is still more than 1 LU from the target. */
  missedTarget: boolean;
}

/**
 * Moves integrated loudness to `targetLufs`. If the needed gain would push
 * peaks past `ceilingDb`, a look-ahead limiter catches them; a second pass
 * corrects the small loudness drop the limiter causes.
 */
export function normalizeLoudness(
  audio: PcmAudio,
  targetLufs: number,
  ceilingDb = -1,
  maxGainDb = 20
): NormalizeResult {
  const measured = measureLoudness(audio);
  if (!Number.isFinite(measured)) {
    return { audio, measuredLufs: measured, outputLufs: measured, gainDb: 0, limited: false, missedTarget: false };
  }
  const ceiling = Math.pow(10, ceilingDb / 20);
  let gainDb = Math.min(maxGainDb, targetLufs - measured);
  let out = applyGainDb(audio, gainDb);
  let limited = false;

  for (let pass = 0; pass < 3; pass++) {
    if (Math.pow(10, samplePeakDb(out.samples) / 20) > ceiling) {
      out = limitPeaks(out, ceilingDb);
      limited = true;
    }
    const now = measureLoudness(out);
    const error = targetLufs - now;
    if (!Number.isFinite(now) || Math.abs(error) < 0.2 || gainDb + error > maxGainDb) break;
    gainDb += error;
    out = applyGainDb(out, error);
  }
  if (Math.pow(10, samplePeakDb(out.samples) / 20) > ceiling) {
    out = limitPeaks(out, ceilingDb);
    limited = true;
  }
  const outputLufs = measureLoudness(out);
  return {
    audio: out,
    measuredLufs: measured,
    outputLufs,
    gainDb,
    limited,
    missedTarget: Math.abs(outputLufs - targetLufs) > 1,
  };
}

/**
 * Joins clips with silence between them. `gapMs` is either one value or a
 * function giving the pause before clip `i` (i ≥ 1). All clips must share a
 * sample rate.
 */
export function concatAudio(clips: PcmAudio[], gapMs: number | ((index: number) => number) = 350): PcmAudio {
  if (clips.length === 0) return { samples: new Float32Array(0), sampleRate: 24000 };
  const sampleRate = clips[0].sampleRate;
  for (const c of clips) {
    if (c.sampleRate !== sampleRate) throw new Error('Cannot join clips with different sample rates.');
  }
  const gapBefore = (i: number) =>
    i === 0 ? 0 : Math.round(((typeof gapMs === 'function' ? gapMs(i) : gapMs) / 1000) * sampleRate);
  const total = clips.reduce((n, c, i) => n + c.samples.length + gapBefore(i), 0);
  const out = new Float32Array(total);
  let offset = 0;
  clips.forEach((c, i) => {
    offset += gapBefore(i);
    out.set(c.samples, offset);
    offset += c.samples.length;
  });
  return { samples: out, sampleRate };
}

export function durationSeconds(audio: PcmAudio): number {
  return audio.samples.length / audio.sampleRate;
}

// ---------- Export presets ----------

export type LoudnessPreset = 'original' | 'podcast' | 'youtube';

export const LOUDNESS_TARGETS: Record<Exclude<LoudnessPreset, 'original'>, number> = {
  podcast: -16,
  youtube: -14,
};

export interface MasterOptions {
  loudness: LoudnessPreset;
  trim: boolean;
}

export interface MasterResult {
  audio: PcmAudio;
  measuredLufs: number;
  outputLufs: number;
  /** True when the target loudness could not be reached (very quiet or very peaky audio). */
  missedTarget: boolean;
}

export function masterAudio(input: PcmAudio, options: MasterOptions): MasterResult {
  let audio = options.trim ? trimSilence(input) : input;
  if (audio.samples.length === 0) audio = input;
  if (options.loudness === 'original') {
    const lufs = measureLoudness(audio);
    return { audio, measuredLufs: lufs, outputLufs: lufs, missedTarget: false };
  }
  const r = normalizeLoudness(audio, LOUDNESS_TARGETS[options.loudness]);
  return { audio: r.audio, measuredLufs: r.measuredLufs, outputLufs: r.outputLufs, missedTarget: r.missedTarget };
}
