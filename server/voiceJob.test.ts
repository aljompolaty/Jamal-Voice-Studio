import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav16, decodeWav } from '../src/utils/audioMaster.ts';
import { DEFAULT_SETTINGS } from '../src/utils/dialectEngine.ts';
import { bytesToBase64 } from '../src/utils/exportTake.ts';
import { VoiceJobError, runVoiceJob, type SpeechModelClient } from './voiceJob.ts';

const SR = 24000;
function toneWav(seconds: number): string {
  const samples = new Float32Array(Math.round(seconds * SR));
  const pad = Math.round(0.2 * SR);
  for (let i = pad; i < samples.length - pad; i++) samples[i] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR);
  return bytesToBase64(encodeWav16({ samples, sampleRate: SR }));
}

function fakeClient(script: (call: number) => unknown): { client: SpeechModelClient; calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    client: {
      models: {
        generateContent: async (params) => {
          calls.push(params);
          const r = script(calls.length);
          if (r instanceof Error) throw r;
          return { candidates: [{ content: { parts: [{ inlineData: { data: r as string, mimeType: 'audio/wav' } }] } }] };
        },
      },
    },
  };
}

const base = { settings: DEFAULT_SETTINGS, format: 'wav' as const, loudness: 'original' as const, trim: false, subtitles: true };

test('long text is split, joined and subtitled', async () => {
  const para = 'جملة طويلة شوية عشان نختبر التقسيم. '.repeat(30).trim();
  const { client, calls } = fakeClient(() => toneWav(1));
  const result = await runVoiceJob(client, { ...base, text: `${para}\n\n${para}` });
  assert.ok(result.segments >= 2, String(result.segments));
  assert.equal(calls.length, result.segments);
  const audio = decodeWav(result.bytes);
  assert.ok(audio.samples.length / SR > result.segments * 0.9);
  assert.match(result.srt ?? '', /^1\n00:00:00,\d{3} --> /);
});

test('quota errors are retried after the suggested delay', async () => {
  const waits: number[] = [];
  const { client, calls } = fakeClient((n) =>
    n === 1 ? Object.assign(new Error('{"error":{"code":429}} Please retry in 3s.'), { status: 429 }) : toneWav(1)
  );
  const result = await runVoiceJob(client, { ...base, text: 'أهلاً بيكم.' }, { sleep: async (ms) => void waits.push(ms) });
  assert.equal(calls.length, 2);
  assert.deepEqual(waits, [4000]);
  assert.equal(result.segments, 1);
});

test('gives up with a clear code after repeated quota errors', async () => {
  const { client } = fakeClient(() => Object.assign(new Error('quota'), { status: 429 }));
  await assert.rejects(
    runVoiceJob(client, { ...base, text: 'أهلاً.' }, { sleep: async () => undefined, maxAttempts: 2 }),
    (err: unknown) => err instanceof VoiceJobError && err.code === 'UPSTREAM_RATE_LIMITED'
  );
});

test('dialogue keeps speaker voices across pieces', async () => {
  const { client, calls } = fakeClient(() => toneWav(0.8));
  const text = 'جمال: ' + 'كلام كتير. '.repeat(120) + '\n\nسارة: تمام.';
  await runVoiceJob(client, { ...base, subtitles: false, text, settings: { ...DEFAULT_SETTINGS, dialogueMode: true } });
  const last = calls.at(-1) as { config: { speechConfig: { voiceConfig?: { prebuiltVoiceConfig: { voiceName: string } } } } };
  // The last piece only has Sara, who is the second speaker of the whole text → second voice.
  assert.equal(last.config.speechConfig.voiceConfig?.prebuiltVoiceConfig.voiceName, DEFAULT_SETTINGS.secondVoiceName);
});

test('a daily quota error stops at once with a clear code and the reset time', async () => {
  const daily = Object.assign(
    new Error(
      '{"error":{"code":429,"message":"Quota exceeded for metric: generate_content_free_tier_requests, limit: 10. Generate content requests per day limit exceeded on Free Tier.","details":[{"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"},{"retryDelay":"40852s"}]}}'
    ),
    { status: 429 }
  );
  const { client, calls } = fakeClient(() => daily);
  const waits: number[] = [];
  await assert.rejects(
    runVoiceJob(client, { ...base, text: 'أهلاً.' }, { sleep: async (ms) => void waits.push(ms) }),
    (err: unknown) =>
      err instanceof VoiceJobError &&
      err.code === 'UPSTREAM_DAILY_LIMIT' &&
      /resets in 11h 21m/.test(err.message) &&
      /gemini-3\.8-flash-lite-tts/.test(err.message)
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(waits, []);
});
