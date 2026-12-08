import test from 'node:test';
import assert from 'node:assert/strict';
import { hashKey, splitScript } from './segmenter.ts';

test('paragraphs become separate segments', () => {
  const segs = splitScript('الفقرة الأولى.\n\nالفقرة التانية.\n\n\nالتالتة');
  assert.deepEqual(segs.map((s) => s.text), ['الفقرة الأولى.', 'الفقرة التانية.', 'التالتة']);
  assert.ok(segs.every((s) => s.paragraphStart));
});

test('long paragraphs split at sentence ends and pack up to the limit', () => {
  const sentence = 'دي جملة سودانية قصيرة شديد.'; // 27 chars
  const para = Array.from({ length: 10 }, () => sentence).join(' ');
  const segs = splitScript(para, 100);
  assert.ok(segs.length > 1);
  assert.ok(segs.every((s) => s.text.length <= 100));
  assert.equal(segs.map((s) => s.text).join(' '), para);
  assert.equal(segs[0].paragraphStart, true);
  assert.equal(segs[1].paragraphStart, false);
});

test('cue tags with dots are never split', () => {
  const text = `${'كلام كتير هنا. '.repeat(5)}[وقفة 0.5ث] ${'وكلام تاني بعده. '.repeat(5)}`;
  const segs = splitScript(text, 60);
  assert.ok(segs.some((s) => s.text.includes('[وقفة 0.5ث]')));
  assert.ok(segs.every((s) => !/\[[^\]]*$/.test(s.text)));
});

test('text without punctuation is hard-wrapped on word boundaries', () => {
  const words = Array.from({ length: 80 }, (_, i) => `كلمة${i}`).join(' ');
  const segs = splitScript(words, 120);
  assert.ok(segs.every((s) => s.text.length <= 120));
  assert.equal(segs.map((s) => s.text).join(' '), words);
});

test('Arabic question marks and commas are used as break points', () => {
  const long = `${'انت قاعد وين؟ '.repeat(12)}`;
  const segs = splitScript(long, 50);
  assert.ok(segs.every((s) => s.text.endsWith('؟')));
});

test('hashKey is stable and distinguishes inputs', () => {
  assert.equal(hashKey('abc'), hashKey('abc'));
  assert.notEqual(hashKey('abc'), hashKey('abd'));
});
