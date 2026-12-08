/**
 * Gemini TTS can return raw 16-bit PCM (e.g. "audio/L16;codec=pcm;rate=24000")
 * instead of a WAV file. Browsers cannot play headerless PCM and a download
 * named .wav would be broken, so wrap it in a standard 44-byte WAV header.
 */

function parseRate(mimeType: string): number {
  const match = /rate=(\d+)/i.exec(mimeType);
  const rate = match ? Number.parseInt(match[1], 10) : NaN;
  return Number.isFinite(rate) && rate > 0 ? rate : 24000;
}

function parseChannels(mimeType: string): number {
  const match = /channels=(\d+)/i.exec(mimeType);
  const ch = match ? Number.parseInt(match[1], 10) : NaN;
  return Number.isFinite(ch) && ch > 0 ? ch : 1;
}

export function isRawPcm(mimeType: string, bytes: Uint8Array): boolean {
  const type = mimeType.toLowerCase();
  if (type.startsWith('audio/l16') || type.startsWith('audio/pcm')) return true;
  // Unknown/absent type: treat as PCM unless it already starts with "RIFF".
  const hasRiff =
    bytes.length >= 4 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
  return !hasRiff && !type.startsWith('audio/wav') && !type.startsWith('audio/x-wav')
    && !type.startsWith('audio/mpeg') && !type.startsWith('audio/ogg');
}

export function pcm16ToWav(pcm: Uint8Array, sampleRate: number, channels = 1): Uint8Array {
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const bitsPerSample = 16;
  const blockAlign = (channels * bitsPerSample) / 8;
  const writeAscii = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(offset + i, s.charCodeAt(i));
  };
  writeAscii(0, 'RIFF');
  v.setUint32(4, 36 + pcm.byteLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * blockAlign, true);
  v.setUint16(32, blockAlign, true);
  v.setUint16(34, bitsPerSample, true);
  writeAscii(36, 'data');
  v.setUint32(40, pcm.byteLength, true);

  const out = new Uint8Array(44 + pcm.byteLength);
  out.set(new Uint8Array(header), 0);
  out.set(pcm, 44);
  return out;
}

/** Returns WAV bytes and the mime type to send to the client. */
export function ensureWav(bytes: Uint8Array, mimeType: string): { bytes: Uint8Array; mimeType: string } {
  if (isRawPcm(mimeType, bytes)) {
    return { bytes: pcm16ToWav(bytes, parseRate(mimeType), parseChannels(mimeType)), mimeType: 'audio/wav' };
  }
  return { bytes, mimeType: mimeType || 'audio/wav' };
}
