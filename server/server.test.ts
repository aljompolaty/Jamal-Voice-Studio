import test from 'node:test';
import assert from 'node:assert/strict';
import { ensureWav, pcm16ToWav } from './audio.ts';
import { createRateLimiter } from './rateLimit.ts';
import { MAX_LEXICON_ENTRIES, sanitizeLexicon, sanitizeSettings } from './validation.ts';
import { DEFAULT_SETTINGS, analyzeScriptForStudio, extractWavPeaks } from '../src/utils/dialectEngine.ts';

test('sanitizeSettings replaces unknown enum values with defaults', () => {
  const s = sanitizeSettings({ dialect: 'xx', persona: 'yy', pacing: 3, energy: null, voiceName: 'Kore' });
  assert.equal(s.dialect, DEFAULT_SETTINGS.dialect);
  assert.equal(s.persona, DEFAULT_SETTINGS.persona);
  assert.equal(s.pacing, DEFAULT_SETTINGS.pacing);
  assert.equal(s.energy, DEFAULT_SETTINGS.energy);
  assert.equal(s.voiceName, 'Kore');
  const prompt = analyzeScriptForStudio('test', s).stylePrompt;
  assert.ok(!prompt.includes('undefined'));
});

test('sanitizeSettings tolerates garbage input', () => {
  assert.deepEqual(sanitizeSettings(undefined).voiceName, DEFAULT_SETTINGS.voiceName);
  assert.deepEqual(sanitizeSettings('nope').model, DEFAULT_SETTINGS.model);
});

test('sanitizeLexicon drops malformed entries and caps the list', () => {
  const out = sanitizeLexicon([
    null,
    { source: 5, pronunciation: 'x' },
    { source: ' جمال ', pronunciation: ' Jamal ', enabled: true },
    { source: 'a'.repeat(500), pronunciation: 'b' },
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].source, 'جمال');
  assert.equal(out[0].pronunciation, 'Jamal');
  assert.equal(out[1].source.length, 120);

  const many = Array.from({ length: 500 }, (_, i) => ({ source: `w${i}`, pronunciation: 'p' }));
  assert.equal(sanitizeLexicon(many).length, MAX_LEXICON_ENTRIES);
});

test('rate limiter blocks after the per-minute limit and resets after the window', () => {
  let t = Date.parse('2026-12-08T10:00:00Z');
  const rl = createRateLimiter({ perClient: 2, windowMs: 60_000, perClientDaily: 0, globalDaily: 0, now: () => t });
  assert.equal(rl.check('a').ok, true);
  assert.equal(rl.check('a').ok, true);
  const blocked = rl.check('a');
  assert.equal(blocked.ok, false);
  assert.equal(rl.check('b').ok, true);
  t += 60_000;
  assert.equal(rl.check('a').ok, true);
});

test('rate limiter enforces daily limits', () => {
  let t = Date.parse('2026-12-08T10:00:00Z');
  const rl = createRateLimiter({ perClient: 100, windowMs: 60_000, perClientDaily: 3, globalDaily: 4, now: () => t });
  for (let i = 0; i < 3; i++) assert.equal(rl.check('a').ok, true);
  const daily = rl.check('a');
  assert.equal(daily.ok, false);
  if (!daily.ok) assert.equal(daily.code, 'DAILY_LIMIT');
  assert.equal(rl.check('b').ok, true);
  const global = rl.check('c');
  assert.equal(global.ok, false);
  if (!global.ok) assert.equal(global.code, 'GLOBAL_DAILY_LIMIT');
  t += 86_400_000;
  assert.equal(rl.check('a').ok, true);
});

test('ensureWav wraps raw L16 PCM in a WAV header that extractWavPeaks can read', () => {
  const pcm = new Uint8Array(48000); // 1s of 24kHz 16-bit mono silence
  const { bytes, mimeType } = ensureWav(pcm, 'audio/L16;codec=pcm;rate=24000');
  assert.equal(mimeType, 'audio/wav');
  assert.equal(bytes.length, 44 + pcm.length);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'RIFF');
  const info = extractWavPeaks(bytes, 10);
  assert.equal(info.sampleRate, 24000);
  assert.equal(info.durationSeconds, 1);
});

test('ensureWav leaves real WAV data untouched', () => {
  const wav = pcm16ToWav(new Uint8Array(100), 24000);
  const out = ensureWav(wav, 'audio/wav');
  assert.equal(out.bytes, wav);
  assert.equal(out.mimeType, 'audio/wav');
});

test('parseRetryAfterSeconds reads Gemini quota errors', async () => {
  const { parseRetryAfterSeconds } = await import('./retryAfter.ts');
  const msg =
    '{"error":{"code":429,"message":"Quota exceeded. Please retry in 28.378852633s.","details":[{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"28s"}]}}';
  assert.equal(parseRetryAfterSeconds(msg), 28);
  assert.equal(parseRetryAfterSeconds('Please retry in 4.2s.'), 5);
  assert.equal(parseRetryAfterSeconds('some other error'), undefined);
});

test('daily quota errors are told apart from per-minute limits and summarized for logs', async () => {
  const { isDailyQuotaError, parseRetryAfterSeconds, summarizeUpstreamError, formatWait } = await import('./retryAfter.ts');
  const daily =
    '{"error":{"code":429,"message":"You exceeded your current quota, please check your plan.\\n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 10, model: gemini-3.8-flash-tts, description: Generate content requests per day limit exceeded on Free Tier.","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"},{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"40852s"}]}}';
  assert.equal(isDailyQuotaError(daily), true);
  assert.equal(isDailyQuotaError('{"error":{"code":429,"message":"Quota exceeded per minute"}}'), false);
  assert.equal(parseRetryAfterSeconds(daily), 3600);
  assert.equal(parseRetryAfterSeconds(daily, 2 * 86400), 40852);
  assert.equal(formatWait(40852), '11h 21m');
  assert.equal(formatWait(45), '1m');
  const line = summarizeUpstreamError(daily);
  assert.match(line, /^Quota exceeded for metric/);
  assert.ok(line.length <= 220);
});
