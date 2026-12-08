import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ConvertError,
  buildConvertInstruction,
  cleanConvertedText,
  convertToKhartoum,
  missingCueTags,
  type TextModelClient,
} from './convert.ts';

function fakeClient(answers: Record<string, () => Promise<{ text?: string }>>, calls: string[] = []): TextModelClient {
  return {
    models: {
      generateContent: async ({ model }) => {
        calls.push(model);
        const answer = answers[model];
        if (!answer) throw Object.assign(new Error('unknown'), { status: 404 });
        return answer();
      },
    },
  };
}

test('instruction keeps cues and only suggests new ones when asked', () => {
  assert.match(buildConvertInstruction({ suggestCues: false }), /Do not add any cue tags/);
  assert.match(buildConvertInstruction({ suggestCues: true }), /at most two cue tags/);
  assert.match(buildConvertInstruction({ suggestCues: true }), /speaker labels/);
});

test('cleanConvertedText strips fences and wrapping quotes', () => {
  assert.equal(cleanConvertedText('```\nأسي ماشي\n```'), 'أسي ماشي');
  assert.equal(cleanConvertedText('«أسي ماشي»'), 'أسي ماشي');
  assert.equal(cleanConvertedText('  أسي ماشي \n'), 'أسي ماشي');
});

test('missingCueTags lists tags the model dropped', () => {
  assert.deepEqual(missingCueTags('a [وقفة 0.5ث] b [تأكيد]', 'a [تأكيد] b'), ['[وقفة 0.5ث]']);
});

test('falls back to the next model on 503 and timeouts', async () => {
  const calls: string[] = [];
  const client = fakeClient(
    {
      a: async () => {
        throw Object.assign(new Error('overloaded'), { status: 503 });
      },
      b: () => new Promise(() => undefined), // never answers
      c: async () => ({ text: 'أنا هسي ماشي السوق' }),
    },
    calls
  );
  const out = await convertToKhartoum(client, 'أنا الآن ذاهب إلى السوق', { suggestCues: false }, ['a', 'b', 'c'], 30);
  assert.deepEqual(calls, ['a', 'b', 'c']);
  assert.equal(out.model, 'c');
  assert.equal(out.text, 'أنا هسي ماشي السوق');
});

test('reports quota and stops early on auth errors', async () => {
  const quota = fakeClient({
    a: async () => {
      throw Object.assign(new Error('quota'), { status: 429 });
    },
  });
  await assert.rejects(
    convertToKhartoum(quota, 'x', { suggestCues: false }, ['a']),
    (err: unknown) => err instanceof ConvertError && err.code === 'UPSTREAM_RATE_LIMITED'
  );

  const calls: string[] = [];
  const auth = fakeClient(
    {
      a: async () => {
        throw Object.assign(new Error('denied'), { status: 403 });
      },
      b: async () => ({ text: 'ok' }),
    },
    calls
  );
  await assert.rejects(
    convertToKhartoum(auth, 'x', { suggestCues: false }, ['a', 'b']),
    (err: unknown) => err instanceof ConvertError && err.code === 'AUTH_FAILED'
  );
  assert.deepEqual(calls, ['a']);
});
