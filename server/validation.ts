import {
  DEFAULT_SETTINGS,
  DIALECT_MODES,
  ENERGY_PRESETS,
  PACING_PRESETS,
  PERSONA_PRESETS,
  TTS_MODEL_IDS,
  VOICE_NAMES,
  sanitizeDialectRules,
  type StudioSettings,
} from '../src/utils/dialectEngine.ts';
import {
  MAX_LEXICON_ENTRIES,
  MAX_LEXICON_FIELD_CHARS,
  sanitizeLexicon,
} from '../src/utils/lexiconIO.ts';

export const MAX_SCRIPT_CHARS = 3500;
export { MAX_LEXICON_ENTRIES, MAX_LEXICON_FIELD_CHARS, sanitizeLexicon };

function pick<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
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
    dialogueMode: pickBool(s.dialogueMode, d.dialogueMode),
    secondVoiceName: pick(VOICE_NAMES, s.secondVoiceName, d.secondVoiceName),
    dialectRules: sanitizeDialectRules(s.dialectRules),
  };
}

/** Up to two short speaker names, used to keep voices consistent across segments. */
export function sanitizeSpeakerOrder(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const names = raw
    .filter((n): n is string => typeof n === 'string')
    .map((n) => n.trim().slice(0, 24))
    .filter(Boolean);
  return names.length ? [...new Set(names)].slice(0, 2) : undefined;
}
