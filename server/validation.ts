import {
  DEFAULT_SETTINGS,
  DIALECT_MODES,
  ENERGY_PRESETS,
  PACING_PRESETS,
  PERSONA_PRESETS,
  TTS_MODEL_IDS,
  VOICE_NAMES,
  type LexiconEntry,
  type StudioSettings,
} from '../src/utils/dialectEngine.ts';

export const MAX_SCRIPT_CHARS = 3500;
export const MAX_LEXICON_ENTRIES = 100;
export const MAX_LEXICON_FIELD_CHARS = 120;

function pick<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function cleanField(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_LEXICON_FIELD_CHARS) : '';
}

/**
 * Keeps only well-formed lexicon entries (string source + pronunciation),
 * trims and caps each field, and caps the list length so a client cannot
 * crash the server or bloat the style prompt.
 */
export function sanitizeLexicon(raw: unknown): LexiconEntry[] {
  if (!Array.isArray(raw)) return DEFAULT_SETTINGS.lexicon;
  const out: LexiconEntry[] = [];
  for (const item of raw) {
    if (out.length >= MAX_LEXICON_ENTRIES) break;
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const source = cleanField(entry.source);
    const pronunciation = cleanField(entry.pronunciation);
    if (!source || !pronunciation) continue;
    out.push({
      id: typeof entry.id === 'string' ? entry.id.slice(0, 64) : `lex-${out.length}`,
      source,
      pronunciation,
      enabled: entry.enabled !== false,
      notes: cleanField(entry.notes) || undefined,
    });
  }
  return out;
}

export function sanitizeSettings(raw: unknown): StudioSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  return {
    voiceName: pick(VOICE_NAMES, s.voiceName, d.voiceName),
    model: pick(TTS_MODEL_IDS, s.model, d.model),
    dialect: pick(DIALECT_MODES, s.dialect, d.dialect),
    persona: pick(PERSONA_PRESETS, s.persona, d.persona),
    pacing: pick(PACING_PRESETS, s.pacing, d.pacing),
    energy: pick(ENERGY_PRESETS, s.energy, d.energy),
    strictVerbatim: pickBool(s.strictVerbatim, d.strictVerbatim),
    naturalFillers: pickBool(s.naturalFillers, d.naturalFillers),
    colloquialNumbers: pickBool(s.colloquialNumbers, d.colloquialNumbers),
    lexicon: sanitizeLexicon(s.lexicon),
  };
}
