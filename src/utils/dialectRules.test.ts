import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DIALECT_RULES,
  DEFAULT_SETTINGS,
  MAX_DIALECT_RULES,
  analyzeScriptForStudio,
  matchDialectRules,
  sanitizeDialectRules,
  type DialectRule,
} from './dialectEngine.ts';

/** These tests cover Khartoum dialect behaviour, so they set the dialect explicitly. */
const KHARTOUM = { ...DEFAULT_SETTINGS, dialect: 'sudanese-khartoum' as const };

const script = 'صاحبي قال لي الجهاز دا بتقعد بطاريته يومين والقانون واضح.';

test('default rules give the same director notes as before', () => {
  const notes = analyzeScriptForStudio(script, KHARTOUM).phoneticNotes.map((n) => n.term);
  assert.deepEqual(notes, ['قال', 'يقعد/بتقعد/بقعد', 'القانون', 'جهاز']);
});

test('matched rules are added to the style prompt, not in MSA', () => {
  const prompt = analyzeScriptForStudio(script, KHARTOUM).stylePrompt;
  assert.match(prompt, /Word Pronunciation Rules: "قال" -> Pronounce ق as hard \/g\/ \("Gal"\)/);
  assert.match(prompt, /"القانون" -> Retain standard classical ق \/q\//);
  const msa = analyzeScriptForStudio(script, { ...KHARTOUM, dialect: 'msa-standard' });
  assert.doesNotMatch(msa.stylePrompt, /Word Pronunciation Rules/);
  assert.equal(msa.phoneticNotes.length, 0);
});

test('disabled rules are skipped and custom rules use their own note', () => {
  const rules: DialectRule[] = [
    ...DEFAULT_DIALECT_RULES.map((r) => (r.word === 'قال' ? { ...r, enabled: false } : r)),
    { id: 'c1', word: 'بطاريته', kind: 'custom', guidance: 'Stress the second syllable', enabled: true },
  ];
  const matched = matchDialectRules(script, rules).map((r) => r.word);
  assert.ok(!matched.includes('قال'));
  const analysis = analyzeScriptForStudio(script, { ...KHARTOUM, dialectRules: rules });
  assert.match(analysis.stylePrompt, /"بطاريته" -> Stress the second syllable/);
});

test('sanitizeDialectRules cleans, dedupes ids and caps the list', () => {
  assert.equal(sanitizeDialectRules(undefined), DEFAULT_DIALECT_RULES);
  const cleaned = sanitizeDialectRules([
    { id: 'a', word: '  قال \n', kind: 'qaf-g', guidance: 'Gal', enabled: true },
    { id: 'a', word: 'فوق', kind: 'nonsense', guidance: 5 },
    { word: '' },
    'junk',
  ]);
  assert.deepEqual(cleaned, [
    { id: 'a', word: 'قال', kind: 'qaf-g', guidance: 'Gal', enabled: true },
    { id: 'a-1', word: 'فوق', kind: 'custom', guidance: '', enabled: true },
  ]);
  const many = Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, word: `w${i}`, kind: 'custom', guidance: '' }));
  assert.equal(sanitizeDialectRules(many).length, MAX_DIALECT_RULES);
});
