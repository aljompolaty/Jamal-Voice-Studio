// Allowed values, shared by the client and the server-side validator.
export const VOICE_NAMES = ['Jamal', 'Fenrir', 'Charon', 'Puck', 'Kore', 'Zephyr'] as const;

/** The studio's official voice. */
export const OFFICIAL_VOICE = 'Jamal';

/**
 * Gemini prebuilt voice behind each studio voice. "Jamal" is the official
 * studio voice, built on Gemini's Fenrir; the rest are Gemini voices as is.
 */
export function geminiVoiceName(voice: string): string {
  return voice === OFFICIAL_VOICE ? 'Fenrir' : voice;
}
export const TTS_MODEL_IDS = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;
export const DIALECT_MODES = ['sudanese-khartoum', 'msa-standard', 'bilingual-mix'] as const;
export const PERSONA_PRESETS = [
  'youtuber-tech',
  'podcast-host',
  'studio-commercial',
  'documentary-warm',
] as const;
export const PACING_PRESETS = ['0.9x', '1.0x', '1.15x'] as const;
export const ENERGY_PRESETS = ['dynamic', 'conversational', 'calm'] as const;

export type VoiceName = (typeof VOICE_NAMES)[number];

export type TtsModelId = (typeof TTS_MODEL_IDS)[number];

export type DialectMode = (typeof DIALECT_MODES)[number];

export type PersonaPreset = (typeof PERSONA_PRESETS)[number];

export type PacingPreset = (typeof PACING_PRESETS)[number];

export type EnergyPreset = (typeof ENERGY_PRESETS)[number];

export interface LexiconEntry {
  id: string;
  source: string;
  pronunciation: string;
  enabled: boolean;
  notes?: string;
}

export type DialectRuleKind = 'qaf-g' | 'qaf-formal' | 'jim-soft' | 'custom';
export const DIALECT_RULE_KINDS: DialectRuleKind[] = ['qaf-g', 'qaf-formal', 'jim-soft', 'custom'];
export const MAX_DIALECT_RULES = 200;

/**
 * A word-level pronunciation rule. `word` may list spellings separated by
 * "/" (e.g. "يقعد/بتقعد"); a rule matches when any spelling appears in the
 * script. `guidance` is a short hint such as a romanization ("Gal").
 */
export interface DialectRule {
  id: string;
  word: string;
  kind: DialectRuleKind;
  guidance: string;
  enabled: boolean;
}

export const DEFAULT_DIALECT_RULES: DialectRule[] = [
  { id: 'qaf-gal', word: 'قال', kind: 'qaf-g', guidance: 'Gal', enabled: true },
  { id: 'qaf-gaid', word: 'قاعد', kind: 'qaf-g', guidance: "Ga'id", enabled: true },
  { id: 'qaf-haggi', word: 'حقي', kind: 'qaf-g', guidance: 'Haggi', enabled: true },
  { id: 'qaf-fog', word: 'فوق', kind: 'qaf-g', guidance: 'Fog', enabled: true },
  { id: 'qaf-dagiga', word: 'دقيقة', kind: 'qaf-g', guidance: 'Dagiga', enabled: true },
  { id: 'qaf-yag3ud', word: 'يقعد/بتقعد/بقعد', kind: 'qaf-g', guidance: "Yag'ud", enabled: true },
  { id: 'formal-quran', word: 'القرآن', kind: 'qaf-formal', guidance: '', enabled: true },
  { id: 'formal-qanun', word: 'القانون', kind: 'qaf-formal', guidance: '', enabled: true },
  { id: 'formal-tiqniya', word: 'تقنية', kind: 'qaf-formal', guidance: '', enabled: true },
  { id: 'jim-jineh', word: 'جنيه', kind: 'jim-soft', guidance: 'Jineh', enabled: true },
  { id: 'jim-jayib', word: 'جايب', kind: 'jim-soft', guidance: 'Jayib', enabled: true },
  { id: 'jim-jihaz', word: 'جهاز', kind: 'jim-soft', guidance: 'Jihaz', enabled: true },
  { id: 'jim-jadid', word: 'جديد', kind: 'jim-soft', guidance: 'Jadid', enabled: true },
];

export const DIALECT_RULE_LABELS: Record<DialectRuleKind, string> = {
  'qaf-g': 'ق → /g/',
  'qaf-formal': 'ق → /q/ (Formal)',
  'jim-soft': 'ج → /dʒ/',
  custom: 'Custom',
};

export const MAX_RULE_WORD_CHARS = 60;
export const MAX_RULE_GUIDANCE_CHARS = 120;

/** Cleans rules from storage, an import or a request; a non-array gives the defaults. */
export function sanitizeDialectRules(raw: unknown): DialectRule[] {
  if (!Array.isArray(raw)) return DEFAULT_DIALECT_RULES;
  const out: DialectRule[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (out.length >= MAX_DIALECT_RULES) break;
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const word = typeof r.word === 'string' ? r.word.replace(/\s+/g, ' ').trim().slice(0, MAX_RULE_WORD_CHARS) : '';
    if (!word) continue;
    const kind = DIALECT_RULE_KINDS.includes(r.kind as DialectRuleKind) ? (r.kind as DialectRuleKind) : 'custom';
    const guidance =
      typeof r.guidance === 'string' ? r.guidance.replace(/\s+/g, ' ').trim().slice(0, MAX_RULE_GUIDANCE_CHARS) : '';
    let id = typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 40) : `rule-${out.length}`;
    while (ids.has(id)) id = `${id}-${out.length}`;
    ids.add(id);
    out.push({ id, word, kind, guidance, enabled: r.enabled !== false });
  }
  return out;
}

/** Spellings listed in a rule's `word` field. */
export function ruleSpellings(rule: Pick<DialectRule, 'word'>): string[] {
  return rule.word
    .split(/[/،,]/)
    .map((w) => w.trim())
    .filter(Boolean);
}

/** Enabled rules whose word appears in `text`. */
export function matchDialectRules(text: string, rules: DialectRule[]): DialectRule[] {
  return rules.filter((r) => r.enabled && ruleSpellings(r).some((w) => text.includes(w)));
}

/** English guidance for one rule, used in director notes and the style prompt. */
export function describeDialectRule(rule: DialectRule): string {
  const hint = rule.guidance.trim();
  switch (rule.kind) {
    case 'qaf-g':
      return `Pronounce ق as hard /g/${hint ? ` ("${hint}")` : ''}`;
    case 'qaf-formal':
      return `Retain standard classical ق /q/${hint ? ` ("${hint}")` : ''}`;
    case 'jim-soft':
      return `Soft /dʒ/${hint ? ` ("${hint}")` : ''}, never hard G`;
    default:
      return hint || 'Follow the custom pronunciation note';
  }
}

export interface StudioSettings {
  voiceName: VoiceName;
  model: TtsModelId;
  dialect: DialectMode;
  persona: PersonaPreset;
  pacing: PacingPreset;
  energy: EnergyPreset;
  strictVerbatim: boolean;
  naturalFillers: boolean;
  colloquialNumbers: boolean;
  lexicon: LexiconEntry[];
  /** Two-voice dialogue: lines start with "Name: …". */
  dialogueMode: boolean;
  /** Voice for the second speaker in dialogue mode (the first uses voiceName). */
  secondVoiceName: VoiceName;
  /** Word-level pronunciation rules (editable on the Dialect Rules tab). */
  dialectRules: DialectRule[];
}

export interface AudioCueTag {
  tag: string;
  label: string;
  effect: string;
  speechToken: string;
}

export interface PhoneticNote {
  term: string;
  rule: string;
  guidance: string;
}

export interface ScriptAnalysis {
  originalText: string;
  preparedText: string;
  stylePrompt: string;
  cueMatches: { tag: string; count: number; effect: string }[];
  lexiconMatches: { source: string; pronunciation: string; count: number }[];
  phoneticNotes: PhoneticNote[];
  wordCount: number;
  charCount: number;
  estimatedSeconds: number;
}

export interface SavedTake {
  id: string;
  title: string;
  script: string;
  preparedText: string;
  voiceName: VoiceName;
  model: TtsModelId;
  dialect: DialectMode;
  persona: PersonaPreset;
  durationSeconds: number;
  peaks: number[];
  audioBase64: string;
  mimeType: string;
  createdAt: string;
  /** Recorded in two-voice dialogue mode (subtitles drop the "Name:" labels). */
  dialogue?: boolean;
  /** For takes joined from a long project: each segment's text and place in the audio (seconds). */
  regions?: { start: number; end: number; text: string }[];
}

export const DEFAULT_SCRIPT =
  'مساء الخير عليكم يا أحلى متابعين! النهاردة جايب ليكم موضوع سمح شديد، الجهاز سعره 250 جنيه بس، وأداؤه ممتاز بنسبة 100%.';

export const AUDIO_CUE_TAGS: AudioCueTag[] = [
  {
    tag: '[وقفة 0.5ث]',
    label: 'Pause 0.5s',
    effect: 'Half-second studio silence',
    speechToken: '... ',
  },
  {
    tag: '[تنفس طبيعي]',
    label: 'Natural Breath',
    effect: 'Soft natural studio inhale',
    speechToken: '<breath> ',
  },
  {
    tag: '[تأكيد]',
    label: 'Emphasis',
    effect: 'Vocal emphasis on following phrase',
    speechToken: '',
  },
  {
    tag: '[ضحكة خفيفة]',
    label: 'Subtle Chuckle',
    effect: 'Warm subtle studio chuckle',
    speechToken: '<laugh> ',
  },
];

export const DEFAULT_LEXICON: LexiconEntry[] = [
  {
    id: 'lex-jamal-voice',
    source: 'جمال فويس',
    pronunciation: 'Jamal Voice',
    enabled: true,
    notes: 'Brand pronunciation override',
  },
  {
    id: 'lex-jineh',
    source: 'جنيه',
    pronunciation: 'Jineh (soft J /dʒ/)',
    enabled: true,
    notes: 'Sudanese currency soft J',
  },
];

/**
 * The studio's main voice: Jamal (official voice, Gemini Fenrir) reading Modern Standard Arabic slowly and
 * calmly as a warm narrator (chosen from the curriculum lesson trial).
 */
export const DEFAULT_VOICE_PROFILE = {
  voiceName: 'Jamal',
  dialect: 'msa-standard',
  persona: 'documentary-warm',
  pacing: '0.9x',
  energy: 'calm',
  strictVerbatim: true,
} as const satisfies Partial<StudioSettings>;

/** Bump when DEFAULT_VOICE_PROFILE changes so saved settings adopt it once. */
export const DEFAULT_VOICE_PROFILE_VERSION = 3;

/**
 * Brings saved settings up to the current main voice, once per version:
 * v2 adopted the whole narrator profile, v3 renamed the main voice to Jamal.
 * Everything else the user saved is kept.
 */
export function migrateVoiceProfile(
  saved: Partial<StudioSettings>,
  fromVersion: number
): Partial<StudioSettings> {
  if (fromVersion < 2) return { ...saved, ...DEFAULT_VOICE_PROFILE };
  if (fromVersion < 3) return { ...saved, voiceName: OFFICIAL_VOICE };
  return saved;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  ...DEFAULT_VOICE_PROFILE,
  model: 'gemini-3.8-flash-tts',
  naturalFillers: false,
  colloquialNumbers: true,
  lexicon: DEFAULT_LEXICON,
  dialogueMode: false,
  secondVoiceName: 'Kore',
  dialectRules: DEFAULT_DIALECT_RULES,
};

export interface SampleScript {
  id: string;
  title: string;
  subtitle: string;
  script: string;
  /** Selecting this sample switches the studio into two-voice dialogue mode. */
  dialogue?: boolean;
}

export const SAMPLE_SCRIPTS: SampleScript[] = [
  {
    id: 'default-review',
    title: 'Tech Deal Review',
    subtitle: 'Default YouTuber take · 250 جنيه · 100%',
    script: DEFAULT_SCRIPT,
  },
  {
    id: 'jamal-intro',
    title: 'Jamal Voice Intro',
    subtitle: 'Lexicon + studio breath & chuckle cues',
    script:
      'أهلاً بيكم في جمال فويس! [تنفس طبيعي] أسي يا جماعة عندنا مراجعة سمحة شديد لتقنية الصوت الجديدة، [وقفة 0.5ث] [ضحكة خفيفة] وبصراحة الأداء دا فاجأنا بنسبة 100%.',
  },
  {
    id: 'khartoum-phonetics',
    title: 'Khartoum Phonetics',
    subtitle: 'Hard /g/ (ق) vs formal exceptions & soft /dʒ/',
    script:
      'صاحبي قال لي: انت قاعد وين أسي؟ قلت ليهو الجهاز حقي دا سعره 11 ألف جنيه بس، [تأكيد] لكن تقنية المايك فيهو نضيفة شديد والقانون واضح في الجودة.',
  },
  {
    id: 'lifestyle-promo',
    title: 'Lifestyle & Code-Switch',
    subtitle: 'Bilingual Arabic & English studio flow',
    script:
      'يلا يا زول ركز معاي! [وقفة 0.5ث] السماعة دي فيها Noise Cancellation ممتاز شديد، [تنفس طبيعي] والبطارية بتقعد معاك 3 أيام كاملة، يعني قيمة حقيقية بسعر 450 جنيه.',
  },
  {
    id: 'dialogue-podcast',
    title: 'Two-voice podcast',
    subtitle: 'Jamal & Sara · speaker labels',
    dialogue: true,
    script:
      'جمال: أهلاً بيكم في بودكاست جمال فويس! [تنفس طبيعي] معاي الليلة سارة.\nسارة: أهلاً يا جمال، والله مبسوطة شديد إني معاكم.\nجمال: قولي لينا، شنو أكتر حاجة عجبتك في السماعة الجديدة؟\nسارة: [ضحكة خفيفة] بصراحة البطارية، بتقعد معاك 3 أيام كاملة.',
  },
];

export const VOICE_TALENTS: {
  id: VoiceName;
  name: string;
  profile: string;
  register: string;
}[] = [
  {
    id: 'Jamal',
    name: 'Jamal',
    profile: 'Official studio voice · Warm, calm baritone narrator',
    register: 'Official Voice · Curriculum & Narration',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    profile: 'Crisp Baritone · High presence',
    register: 'Tech & Lifestyle Host',
  },
  {
    id: 'Charon',
    name: 'Charon',
    profile: 'Warm Deep Studio · Grounded',
    register: 'Documentary & Narrative',
  },
  {
    id: 'Puck',
    name: 'Puck',
    profile: 'Bright Expressive · Energetic',
    register: 'Youth & Promo',
  },
  {
    id: 'Kore',
    name: 'Kore',
    profile: 'Clear Articulate · Balanced',
    register: 'Studio Explainer',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    profile: 'Smooth Mid-Range · Conversational',
    register: 'Podcast & Dialogue',
  },
];

const ONES_SUDANESE = [
  '',
  'واحد',
  'اتنين',
  'تلاتة',
  'أربعة',
  'خمسة',
  'ستة',
  'سبعة',
  'تمانية',
  'تسعة',
];

const TEENS_SUDANESE: Record<number, string> = {
  10: 'عشرة',
  11: 'حداشر',
  12: 'اتناشر',
  13: 'تلاتاشر',
  14: 'أربعتاشر',
  15: 'خمستاشر',
  16: 'ستاشر',
  17: 'سبعتاشر',
  18: 'تمنتاشر',
  19: 'تسعتاشر',
};

const TENS_SUDANESE: Record<number, string> = {
  20: 'عشرين',
  30: 'تلاتين',
  40: 'أربعين',
  50: 'خمسين',
  60: 'ستين',
  70: 'سبعين',
  80: 'تمانين',
  90: 'تسعين',
};

const HUNDREDS_SUDANESE: Record<number, string> = {
  100: 'مية',
  200: 'ميتين',
  300: 'تلتمية',
  400: 'أربعمية',
  500: 'خمسمية',
  600: 'ستمية',
  700: 'سبعمية',
  800: 'تمنمية',
  900: 'تسعمية',
};

const MAX_SPOKEN_NUMBER = 999_999_999;

function scaleWord(
  count: number,
  one: string,
  two: string,
  plural: string,
  singularAfterTen: string
): string {
  if (count === 1) return one;
  if (count === 2) return two;
  if (count >= 3 && count <= 10) {
    return `${count === 10 ? 'عشرة' : ONES_SUDANESE[count]} ${plural}`;
  }
  return `${numberToSudaneseArabic(count)} ${singularAfterTen}`;
}

export function numberToSudaneseArabic(num: number): string {
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    return String(num);
  }
  if (num === 0) return 'صفر';
  if (num > MAX_SPOKEN_NUMBER) return String(num);

  if (num >= 1_000_000) {
    const millions = Math.floor(num / 1_000_000);
    const rem = num % 1_000_000;
    const head = scaleWord(millions, 'مليون', 'مليونين', 'ملايين', 'مليون');
    return rem > 0 ? `${head} و${numberToSudaneseArabic(rem)}` : head;
  }

  if (num >= 1000) {
    const thousands = Math.floor(num / 1000);
    const rem = num % 1000;
    const head = scaleWord(thousands, 'ألف', 'ألفين', 'آلاف', 'ألف');
    return rem > 0 ? `${head} و${numberToSudaneseArabic(rem)}` : head;
  }

  const parts: string[] = [];
  const hundreds = Math.floor(num / 100) * 100;
  const remainder = num % 100;

  if (hundreds > 0) {
    parts.push(HUNDREDS_SUDANESE[hundreds]);
  }

  if (remainder > 0) {
    const prefix = hundreds > 0 ? 'و' : '';
    if (remainder < 10) {
      parts.push(`${prefix}${ONES_SUDANESE[remainder]}`);
    } else if (remainder >= 10 && remainder <= 19) {
      parts.push(`${prefix}${TEENS_SUDANESE[remainder]}`);
    } else {
      const tens = Math.floor(remainder / 10) * 10;
      const ones = remainder % 10;
      if (ones > 0) {
        parts.push(`${prefix}${ONES_SUDANESE[ones]} و${TENS_SUDANESE[tens]}`);
      } else {
        parts.push(`${prefix}${TENS_SUDANESE[tens]}`);
      }
    }
  }

  return parts.join(' ').trim();
}

/** Converts Arabic-Indic (٠-٩) and Persian (۰-۹) digits and Arabic number marks to ASCII. */
export function toWesternDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/(?<=\d)\u066B(?=\d)/g, '.') // Arabic decimal separator ٫
    .replace(/(?<=\d)\u066C(?=\d)/g, ',') // Arabic thousands separator ٬
    .replace(/\u066A/g, '%'); // Arabic percent sign ٪
}

function speakDigitsOneByOne(digits: string): string {
  return digits
    .split('')
    .map((d) => numberToSudaneseArabic(Number(d)))
    .join(' ');
}

/** Speaks "250" or "2.5" in colloquial Sudanese Arabic. */
function speakNumberToken(token: string): string {
  const [intPart, fracPart] = token.split('.');
  const whole = Number.parseInt(intPart, 10);
  const wholeWords = numberToSudaneseArabic(whole);
  if (!fracPart) return wholeWords;

  const frac = fracPart.replace(/0+$/, '');
  if (frac === '') return wholeWords;
  if (frac === '5') return whole === 0 ? 'نص' : `${wholeWords} ونص`;
  if (frac === '25') return whole === 0 ? 'ربع' : `${wholeWords} وربع`;
  const fracWords =
    frac.startsWith('0') || frac.length > 3
      ? speakDigitsOneByOne(frac)
      : numberToSudaneseArabic(Number.parseInt(frac, 10));
  return `${wholeWords} فاصلة ${fracWords}`;
}

// A number that is not glued to Latin letters/digits (USB3, iPhone15, v1.2.3).
const NOT_BEFORE = '(?<![A-Za-z0-9]|\\d[.,])';
const NOT_AFTER = '(?![A-Za-z0-9]|[.,]\\d)';

export function normalizeColloquialNumbers(text: string): string {
  let result = toWesternDigits(text);

  // Thousands separators: 11,000 -> 11000 (Arabic comma "،" is left alone).
  result = result.replace(
    new RegExp(`${NOT_BEFORE}\\d{1,3}(?:,\\d{3})+${NOT_AFTER}`, 'g'),
    (m) => m.replace(/,/g, '')
  );

  // Percentages first: 100% -> مية في المية, 2.5% -> اتنين ونص في المية
  result = result.replace(
    new RegExp(`${NOT_BEFORE}(\\d{1,9}(?:\\.\\d{1,3})?)\\s*%`, 'g'),
    (_, num: string) => `${speakNumberToken(num)} في المية`
  );

  // Remaining integers and decimals.
  result = result.replace(
    new RegExp(`${NOT_BEFORE}\\d{1,9}(?:\\.\\d{1,3})?${NOT_AFTER}`, 'g'),
    (m) => speakNumberToken(m)
  );

  return result;
}

export function mapCuesForSpeech(text: string, useRichModelTokens: boolean): string {
  let out = text;
  if (useRichModelTokens) {
    out = out
      .replace(/\[وقفة\s*0\.5ث\]/g, '... ')
      .replace(/\[تنفس طبيعي\]/g, '<breath> ')
      .replace(/\[ضحكة خفيفة\]/g, '<laugh> ')
      .replace(/\[تأكيد\]/g, '');
  } else {
    out = out
      .replace(/\[وقفة\s*0\.5ث\]/g, '... ')
      .replace(/\[تنفس طبيعي\]/g, ', ')
      .replace(/\[ضحكة خفيفة\]/g, '')
      .replace(/\[تأكيد\]/g, '');
  }
  return out.replace(/\s{2,}/g, ' ').trim();
}

export function buildStylePrompt(
  settings: StudioSettings,
  lexiconMatches: { source: string; pronunciation: string; count: number }[],
  hasEmphasisCue: boolean,
  ruleMatches: DialectRule[] = []
): string {
  const personaDescriptions: Record<PersonaPreset, string> = {
    'youtuber-tech':
      'Charismatic Sudanese Tech & Lifestyle YouTuber talking directly to followers.',
    'podcast-host':
      'Engaging Khartoum podcast host speaking warmly and authentically to listeners.',
    'studio-commercial':
      'Crisp, confident Sudanese broadcast commercial voiceover talent.',
    'documentary-warm':
      'Warm, grounded Sudanese narrator with clear studio presence.',
  };

  const dialectInstructions: Record<DialectMode, string> = {
    'sudanese-khartoum':
      'Dialect: Sudanese Arabic (Khartoum / Central Standard). Pronounce everyday Arabic letter (ق) as a voiced velar stop /g/ (hard G as in Go, e.g. قال->Gal, قاعد->Ga\'id, حقي->Haggi), EXCEPT retain standard uvular /q/ in formal/religious/scientific terms (القرآن, القانون, تقنية). Pronounce letter (ج) strictly as soft /dʒ/ (like J in Jam, e.g. جنيه->Jineh), NEVER hard G. Shift ث->ت, ذ->د, ظ->ض naturally (تلاتة, دا, نضيف). Read foreign/English terms smoothly in the exact same vocal timbre.',
    'msa-standard':
      'Dialect: Crisp Modern Standard Arabic (Fusha) with clean studio articulation and smooth English code-switching.',
    'bilingual-mix':
      'Dialect: Sudanese Khartoum conversational Arabic blended seamlessly with natural English technical terms in one consistent voice timbre.',
  };

  const energyMap: Record<EnergyPreset, string> = {
    dynamic: 'High-energy, enthusiastic, and dynamic.',
    conversational: 'Warm, relaxed, and naturally conversational.',
    calm: 'Measured, composed, and steady.',
  };

  const rules: string[] = [
    'Audio Profile: 100% natural human voice talent inside an acoustically treated studio with crisp condenser microphone, subtle presence boost, zero room reverb, never robotic.',
    dialectInstructions[settings.dialect],
    `Persona: ${personaDescriptions[settings.persona]}`,
    `Energy: ${energyMap[settings.energy]}`,
    `Pacing: Natural conversational speed (~${settings.pacing}) with brief breath pauses at commas.`,
  ];

  if (hasEmphasisCue) {
    rules.push('Apply clear vocal emphasis where indicated in phrasing.');
  }

  if (settings.strictVerbatim) {
    rules.push(
      'Strict Verbatim: Read the script word-for-word without adding, omitting, or paraphrasing words.'
    );
  } else if (settings.naturalFillers && settings.dialect !== 'msa-standard') {
    rules.push(
      "Natural Flow: Where natural, subtly infuse Sudanese pacing markers such as 'يا جماعة', 'أسي', 'شديد', 'طبعاً', 'يلا', 'يا زول' (max 1 every 2-3 sentences)."
    );
  }

  if (lexiconMatches.length > 0) {
    const pairs = lexiconMatches
      .map((m) => `"${m.source}" -> pronounce as "${m.pronunciation}"`)
      .join('; ');
    rules.push(`Custom Pronunciation Lexicon: ${pairs}.`);
  }

  if (ruleMatches.length > 0 && settings.dialect !== 'msa-standard') {
    const notes = ruleMatches
      .map((r) => `"${ruleSpellings(r).join('/')}" -> ${describeDialectRule(r)}`)
      .join('; ');
    rules.push(`Word Pronunciation Rules: ${notes}.`);
  }

  return rules.join(' ');
}

export function analyzeScriptForStudio(
  script: string,
  settings: StudioSettings
): ScriptAnalysis {
  const originalText = script.trim();

  // Count cue tags
  const cueMatches: { tag: string; count: number; effect: string }[] = [];
  for (const cue of AUDIO_CUE_TAGS) {
    const escaped = cue.tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = originalText.match(new RegExp(escaped, 'g'));
    if (matches && matches.length > 0) {
      cueMatches.push({ tag: cue.tag, count: matches.length, effect: cue.effect });
    }
  }

  // Find lexicon matches
  const lexiconMatches: { source: string; pronunciation: string; count: number }[] = [];
  for (const entry of settings.lexicon) {
    if (!entry.enabled || !entry.source.trim()) continue;
    const escaped = entry.source.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = originalText.match(new RegExp(escaped, 'g'));
    if (matches && matches.length > 0) {
      lexiconMatches.push({
        source: entry.source.trim(),
        pronunciation: entry.pronunciation.trim(),
        count: matches.length,
      });
    }
  }

  // Phonetic director notes
  const phoneticNotes: PhoneticNote[] = [];
  const ruleMatches =
    settings.dialect !== 'msa-standard' ? matchDialectRules(originalText, settings.dialectRules ?? []) : [];
  for (const rule of ruleMatches) {
    phoneticNotes.push({
      term: ruleSpellings(rule).join('/'),
      rule: DIALECT_RULE_LABELS[rule.kind],
      guidance: describeDialectRule(rule),
    });
  }

  // Prepare speech text
  let prepared = originalText;

  // Apply custom lexicon inline replacement for non-Arabic phonetic overrides like جمال فويس -> Jamal Voice
  // Keep Arabic currency words like جنيه in Arabic script so Sudanese prosody stays intact, while guiding via stylePrompt.
  for (const entry of settings.lexicon) {
    if (!entry.enabled || !entry.source.trim() || !entry.pronunciation.trim()) continue;
    const isAsciiPronunciation = /^[A-Za-z0-9\s\-'.]+$/.test(entry.pronunciation.trim());
    // Replace brand/name overrides (e.g. جمال فويس -> Jamal Voice), skip parenthetical notes like "Jineh (soft J /dʒ/)"
    if (isAsciiPronunciation && !entry.pronunciation.includes('(')) {
      const escaped = entry.source.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      prepared = prepared.replace(new RegExp(escaped, 'g'), entry.pronunciation.trim());
    }
  }

  if (settings.colloquialNumbers && settings.dialect !== 'msa-standard') {
    const beforeNums = prepared;
    prepared = normalizeColloquialNumbers(prepared);
    if (beforeNums !== prepared) {
      phoneticNotes.push({
        term: 'Numbers / %',
        rule: 'Colloquial Arabic',
        guidance: 'Converted digits & % into spoken Sudanese forms',
      });
    }
  }

  const useRichTokens = settings.model === 'gemini-3.8-flash-tts';
  prepared = mapCuesForSpeech(prepared, useRichTokens);

  const hasEmphasisCue = originalText.includes('[تأكيد]');
  const stylePrompt = buildStylePrompt(settings, lexiconMatches, hasEmphasisCue, ruleMatches);

  const cleanWords = originalText
    .replace(/\[[^\]]+\]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const paceMultiplier =
    settings.pacing === '0.9x' ? 1.12 : settings.pacing === '1.15x' ? 0.87 : 1.0;
  const pauseCount = cueMatches.find((c) => c.tag === '[وقفة 0.5ث]')?.count ?? 0;
  const estimatedSeconds = Math.max(
    1,
    Math.round((cleanWords.length / 2.4) * paceMultiplier + pauseCount * 0.5)
  );

  return {
    originalText,
    preparedText: prepared,
    stylePrompt,
    cueMatches,
    lexiconMatches,
    phoneticNotes,
    wordCount: cleanWords.length,
    charCount: originalText.length,
    estimatedSeconds,
  };
}

export function extractWavPeaks(wavBytes: Uint8Array, barCount = 56): {
  peaks: number[];
  durationSeconds: number;
  sampleRate: number;
} {
  if (wavBytes.byteLength < 44) {
    return {
      peaks: Array.from({ length: barCount }, () => 0.15),
      durationSeconds: 0,
      sampleRate: 24000,
    };
  }

  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const sampleRate = view.getUint32(24, true) || 24000;
  const bitsPerSample = view.getUint16(34, true) || 16;
  const bytesPerSample = Math.max(1, bitsPerSample / 8);

  // Locate 'data' chunk robustly (usually at offset 36, data starts at 44)
  let dataOffset = 44;
  let dataLength = wavBytes.byteLength - 44;
  let cursor = 12;
  while (cursor + 8 <= wavBytes.byteLength) {
    const chunkId = String.fromCharCode(
      wavBytes[cursor],
      wavBytes[cursor + 1],
      wavBytes[cursor + 2],
      wavBytes[cursor + 3]
    );
    const chunkSize = view.getUint32(cursor + 4, true);
    if (chunkId === 'data') {
      dataOffset = cursor + 8;
      dataLength = Math.min(chunkSize, wavBytes.byteLength - dataOffset);
      break;
    }
    cursor += 8 + chunkSize;
  }

  const totalSamples = Math.floor(dataLength / bytesPerSample);
  const durationSeconds = totalSamples / sampleRate;
  if (totalSamples <= 0) {
    return {
      peaks: Array.from({ length: barCount }, () => 0.15),
      durationSeconds: 0,
      sampleRate,
    };
  }

  const samplesPerBar = Math.max(1, Math.floor(totalSamples / barCount));
  const rawPeaks: number[] = [];

  for (let b = 0; b < barCount; b++) {
    const startSample = b * samplesPerBar;
    const endSample = Math.min(totalSamples, startSample + samplesPerBar);
    let maxAmp = 0;
    const step = Math.max(1, Math.floor((endSample - startSample) / 64));
    for (let s = startSample; s < endSample; s += step) {
      const bytePos = dataOffset + s * bytesPerSample;
      if (bytePos + 1 < wavBytes.byteLength) {
        const val = Math.abs(view.getInt16(bytePos, true)) / 32768;
        if (val > maxAmp) maxAmp = val;
      }
    }
    rawPeaks.push(maxAmp);
  }

  const peakMax = Math.max(...rawPeaks, 0.01);
  const normalized = rawPeaks.map((p) => {
    const scaled = p / peakMax;
    return Number(Math.max(0.1, Math.min(1, scaled)).toFixed(3));
  });

  return {
    peaks: normalized,
    durationSeconds: Number(durationSeconds.toFixed(2)),
    sampleRate,
  };
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ---------- Two-voice dialogue ----------

export const MAX_DIALOGUE_SPEAKERS = 2;

export interface DialogueTurn {
  speaker: string;
  text: string;
}

// "جمال: كلام" — a short name (≤ 3 words, no digits or brackets) before a colon.
const SPEAKER_LINE = /^\s*([^\d:：\[\]\n]{1,24}?)\s*[:：]\s*(.*)$/;

/** If `line` starts with "Name:", returns the name and the rest of the line. */
export function splitSpeakerLine(line: string): { speaker: string; text: string } | null {
  const m = SPEAKER_LINE.exec(line.trim());
  const name = m?.[1].trim();
  if (!m || !name || name.split(/\s+/).length > 3) return null;
  return { speaker: name, text: m[2].trim() };
}

/**
 * Parses "Name: line" dialogue. Lines without a name continue the previous
 * speaker's turn; text before the first name is ignored.
 */
export function parseDialogue(script: string): DialogueTurn[] {
  const turns: DialogueTurn[] = [];
  for (const rawLine of script.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const labelled = splitSpeakerLine(line);
    if (labelled) {
      turns.push(labelled);
    } else if (turns.length > 0) {
      const last = turns[turns.length - 1];
      last.text = last.text ? `${last.text} ${line}` : line;
    }
  }
  return turns.filter((t) => t.text);
}

/** Speaker names in order of first appearance. */
export function dialogueSpeakers(turns: DialogueTurn[]): string[] {
  const order: string[] = [];
  for (const t of turns) if (!order.includes(t.speaker)) order.push(t.speaker);
  return order;
}

/** The voice each speaker gets: first speaker → voiceName, second → secondVoiceName. */
export function voiceForSpeaker(speaker: string, order: string[], settings: StudioSettings): VoiceName {
  return order.indexOf(speaker) === 1 ? settings.secondVoiceName : settings.voiceName;
}
