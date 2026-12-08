import { floatToInt16, type PcmAudio } from './audioMaster.ts';

// MPEG-1 (32/44.1/48 kHz) and MPEG-2 (16/22.05/24 kHz) rates LAME accepts.
const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

/**
 * Encodes mono audio to MP3. The encoder library (~100 KB) is loaded only
 * when the first MP3 export happens.
 */
export async function encodeMp3(audio: PcmAudio, kbps = 96): Promise<Uint8Array> {
  if (!MP3_RATES.includes(audio.sampleRate)) {
    throw new Error(`MP3 does not support a ${audio.sampleRate} Hz sample rate.`);
  }
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  // MPEG-2 rates (≤ 24 kHz) top out at 160 kbps.
  const bitrate = audio.sampleRate <= 24000 ? Math.min(kbps, 160) : kbps;
  const encoder = new Mp3Encoder(1, audio.sampleRate, bitrate);
  const pcm = floatToInt16(audio.samples);
  const chunks: Uint8Array[] = [];
  const block = 1152 * 20;
  for (let i = 0; i < pcm.length; i += block) {
    const out = encoder.encodeBuffer(pcm.subarray(i, i + block));
    if (out.length) chunks.push(new Uint8Array(out));
  }
  const tail = encoder.flush();
  if (tail.length) chunks.push(new Uint8Array(tail));

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const mp3 = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    mp3.set(c, offset);
    offset += c.length;
  }
  return mp3;
}
