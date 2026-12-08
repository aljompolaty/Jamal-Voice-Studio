import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS } from './i18n.ts';
import { TtsError, isDailyLimitError, localizeTtsError } from './ttsClient.ts';

const ar = TRANSLATIONS.ar;

test('daily Gemini quota is not retried and gets a clear Arabic message', () => {
  const err = new TtsError('quota', 429, 'UPSTREAM_DAILY_LIMIT', 40852);
  assert.equal(err.isRetryable, false);
  assert.equal(isDailyLimitError(err), true);
  const studio = localizeTtsError(err, ar, 'gemini-3.8-flash-tts');
  assert.match(studio, /11 ساعة و21 دقيقة/);
  assert.match(studio, /توليد سريع/);
  const lite = localizeTtsError(err, ar, 'gemini-3.8-flash-lite-tts');
  assert.doesNotMatch(lite, /توليد سريع/);
});

test('per-minute limits are still retried', () => {
  const err = new TtsError('busy', 429, 'UPSTREAM_RATE_LIMITED', 20);
  assert.equal(err.isRetryable, true);
  assert.equal(isDailyLimitError(err), false);
  assert.equal(localizeTtsError(err, ar), ar.player.rateLimited);
});
