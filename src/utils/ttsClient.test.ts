import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS } from './i18n.ts';
import { TtsError, errorRecovery, formatWaitLocalized, isDailyLimitError, localizeTtsError } from './ttsClient.ts';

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

test('the error banner offers Fast only when it can help', () => {
  const upstreamDaily = new TtsError('quota', 429, 'UPSTREAM_DAILY_LIMIT', 40852);
  assert.equal(errorRecovery(upstreamDaily, 'gemini-3.8-flash-tts'), 'switchToFast');
  assert.equal(errorRecovery(upstreamDaily, undefined), 'switchToFast');
  // Already on Fast: its own quota is gone too, so no button can succeed today.
  assert.equal(errorRecovery(upstreamDaily, 'gemini-3.8-flash-lite-tts'), 'none');
  // The studio's own daily cap covers both models.
  assert.equal(errorRecovery(new TtsError('cap', 429, 'DAILY_LIMIT'), 'gemini-3.8-flash-tts'), 'none');
  assert.equal(errorRecovery(new TtsError('busy', 429, 'UPSTREAM_RATE_LIMITED', 20), 'gemini-3.8-flash-tts'), 'retry');
  assert.equal(errorRecovery(new Error('network'), 'gemini-3.8-flash-tts'), 'retry');
});

test('wait times use correct Arabic number agreement', () => {
  const at = (h: number, m: number) => formatWaitLocalized(h * 3600 + m * 60, ar);
  assert.equal(at(11, 21), '11 ساعة و21 دقيقة');
  assert.equal(at(10, 21), '10 ساعات و21 دقيقة');
  assert.equal(at(2, 5), 'ساعتين و5 دقائق');
  assert.equal(at(1, 1), 'ساعة ودقيقة');
  assert.equal(at(3, 0), '3 ساعات');
  assert.equal(at(0, 2), 'دقيقتين');
  assert.equal(formatWaitLocalized(3599.5, ar), 'ساعة');
  assert.equal(formatWaitLocalized(10 * 3600 + 21 * 60, TRANSLATIONS.en), '10 h 21 min');
});
