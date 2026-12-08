import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SCRIPT,
  DEFAULT_SETTINGS,
  geminiVoiceName,
  migrateVoiceProfile,
  analyzeScriptForStudio,
  extractWavPeaks,
  formatTimecode,
  normalizeColloquialNumbers,
  numberToSudaneseArabic,
} from './dialectEngine';

/** These tests cover Khartoum dialect behaviour, so they set the dialect explicitly. */
const KHARTOUM = { ...DEFAULT_SETTINGS, dialect: 'sudanese-khartoum' as const };

test('numberToSudaneseArabic converts Sudanese numbers accurately', () => {
  assert.equal(numberToSudaneseArabic(0), 'صفر');
  assert.equal(numberToSudaneseArabic(3), 'تلاتة');
  assert.equal(numberToSudaneseArabic(11), 'حداشر');
  assert.equal(numberToSudaneseArabic(100), 'مية');
  assert.equal(numberToSudaneseArabic(250), 'ميتين وخمسين');
  assert.equal(numberToSudaneseArabic(1000), 'ألف');
  assert.equal(numberToSudaneseArabic(11000), 'حداشر ألف');
});

test('normalizeColloquialNumbers handles currency and percentages in default script', () => {
  const out = normalizeColloquialNumbers(DEFAULT_SCRIPT);
  assert.ok(out.includes('ميتين وخمسين جنيه'));
  assert.ok(out.includes('مية في المية'));
});

test('analyzeScriptForStudio applies custom lexicon and cue tags', () => {
  const script =
    'أهلاً في جمال فويس [وقفة 0.5ث] [تنفس طبيعي] السعر 250 جنيه بنسبة 100% [ضحكة خفيفة]';
  const analysis = analyzeScriptForStudio(script, KHARTOUM);

  assert.ok(analysis.preparedText.includes('Jamal Voice'));
  assert.ok(analysis.preparedText.includes('<breath>'));
  assert.ok(analysis.preparedText.includes('<laugh>'));
  assert.ok(analysis.preparedText.includes('ميتين وخمسين جنيه'));
  assert.ok(analysis.preparedText.includes('مية في المية'));
  assert.equal(analysis.cueMatches.length, 3);
  assert.ok(analysis.stylePrompt.includes('Jamal Voice'));
  assert.ok(analysis.stylePrompt.includes('Sudanese Arabic'));
});

test('analyzeScriptForStudio detects Khartoum hard /g/ and formal ق exceptions', () => {
  const script = 'صاحبي قال لي انت قاعد في تقنية الصوت والقانون؟';
  const analysis = analyzeScriptForStudio(script, KHARTOUM);

  const terms = analysis.phoneticNotes.map((n) => n.term);
  assert.ok(terms.includes('قال'));
  assert.ok(terms.includes('قاعد'));
  assert.ok(terms.includes('تقنية'));
  assert.ok(terms.includes('القانون'));
});

test('extractWavPeaks parses synthetic 16-bit WAV header and extracts normalized peaks', () => {
  const sampleRate = 24000;
  const numSamples = 2400; // 0.1s
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  // RIFF header
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  for (let i = 0; i < numSamples; i++) {
    const amp = i < 1200 ? 16000 : 4000;
    view.setInt16(44 + i * 2, i % 2 === 0 ? amp : -amp, true);
  }

  const result = extractWavPeaks(new Uint8Array(buffer), 20);
  assert.equal(result.sampleRate, 24000);
  assert.equal(result.durationSeconds, 0.1);
  assert.equal(result.peaks.length, 20);
  assert.ok(result.peaks[0] > result.peaks[15]);
});

test('formatTimecode renders MM:SS consistently', () => {
  assert.equal(formatTimecode(0), '00:00');
  assert.equal(formatTimecode(9), '00:09');
  assert.equal(formatTimecode(75), '01:15');
});

test('phonetic notes are stable across repeated analyses (no global-regex lastIndex bug)', () => {
  const script = 'صاحبي قال لي: انت قاعد وين؟ الجهاز حقي';
  const runs = [1, 2, 3].map(() =>
    analyzeScriptForStudio(script, KHARTOUM)
      .phoneticNotes.map((n) => n.term)
      .join(',')
  );
  assert.ok(runs[0].includes('قال'));
  assert.equal(runs[1], runs[0]);
  assert.equal(runs[2], runs[0]);
});

test('numberToSudaneseArabic handles hundreds of thousands and millions', () => {
  assert.equal(numberToSudaneseArabic(150000), 'مية وخمسين ألف');
  assert.equal(numberToSudaneseArabic(1000000), 'مليون');
  assert.equal(numberToSudaneseArabic(2000000), 'مليونين');
  assert.equal(numberToSudaneseArabic(3000000), 'تلاتة ملايين');
  assert.equal(numberToSudaneseArabic(1250000), 'مليون وميتين وخمسين ألف');
});

test('normalizeColloquialNumbers handles separators, Arabic-Indic digits and decimals', () => {
  assert.equal(normalizeColloquialNumbers('السعر 11,000 جنيه'), 'السعر حداشر ألف جنيه');
  assert.equal(normalizeColloquialNumbers('٢٥٠ جنيه'), 'ميتين وخمسين جنيه');
  assert.equal(normalizeColloquialNumbers('٣٠٪'), 'تلاتين في المية');
  assert.equal(normalizeColloquialNumbers('2.5 كيلو'), 'اتنين ونص كيلو');
  assert.equal(normalizeColloquialNumbers('0.5 لتر'), 'نص لتر');
  assert.equal(normalizeColloquialNumbers('1.75 متر'), 'واحد فاصلة خمسة وسبعين متر');
  assert.equal(normalizeColloquialNumbers('سعره 250.'), 'سعره ميتين وخمسين.');
});

test('normalizeColloquialNumbers leaves product codes and versions alone', () => {
  assert.equal(normalizeColloquialNumbers('USB3 و iPhone15'), 'USB3 و iPhone15');
  assert.equal(normalizeColloquialNumbers('نسخة 1.2.3'), 'نسخة 1.2.3');
});

test('default voice is Jamal, the official voice: MSA, 0.9x, warm narrator, calm', () => {
  const { voiceName, dialect, pacing, persona, energy, strictVerbatim } = DEFAULT_SETTINGS;
  assert.deepEqual(
    { voiceName, dialect, pacing, persona, energy, strictVerbatim },
    { voiceName: 'Jamal', dialect: 'msa-standard', pacing: '0.9x', persona: 'documentary-warm', energy: 'calm', strictVerbatim: true }
  );
});

test('Jamal is sent to Gemini as Fenrir; other voices pass through', () => {
  assert.equal(geminiVoiceName('Jamal'), 'Fenrir');
  assert.equal(geminiVoiceName('Kore'), 'Kore');
});

test('saved settings move to the Jamal voice once, keeping later choices', () => {
  const old = { voiceName: 'Puck' as const, pacing: '1.15x' as const, secondVoiceName: 'Zephyr' as const };
  const fromV1 = migrateVoiceProfile(old, 1);
  assert.equal(fromV1.voiceName, 'Jamal');
  assert.equal(fromV1.pacing, '0.9x');
  const fromV2 = migrateVoiceProfile({ ...old, voiceName: 'Fenrir' }, 2);
  assert.deepEqual(fromV2, { ...old, voiceName: 'Jamal' });
  assert.deepEqual(migrateVoiceProfile(old, 3), old);
});
