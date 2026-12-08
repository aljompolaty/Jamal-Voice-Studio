import type { SavedTake } from './dialectEngine';

function extensionFor(mimeType: string): string {
  const type = mimeType.toLowerCase();
  if (type.includes('mpeg') || type.includes('mp3')) return 'mp3';
  if (type.includes('ogg')) return 'ogg';
  return 'wav';
}

/** Saves a take's audio as a file named after its voice and id. */
export function downloadTake(take: SavedTake): void {
  const binary = atob(take.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const mimeType = take.mimeType || 'audio/wav';
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `jamal-voice-${take.voiceName.toLowerCase()}-${take.id.slice(-6)}.${extensionFor(mimeType)}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
