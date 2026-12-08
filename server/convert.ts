/**
 * "Convert to Khartoum": rewrites Modern Standard Arabic or English into the
 * Khartoum Sudanese colloquial the voices are directed to speak. A text model
 * does the rewrite; we try a short list of models because the newest one is
 * often overloaded (503).
 */

export const MAX_CONVERT_CHARS = 6000;
export const CONVERT_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.7-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
];
const PER_MODEL_TIMEOUT_MS = 20_000;

export interface ConvertOptions {
  /** Let the model add a few [cue tags] where they sound natural. */
  suggestCues: boolean;
}

export class ConvertError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;
  constructor(message: string, status: number, code: string, retryAfterSeconds?: number) {
    super(message);
    this.name = 'ConvertError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function buildConvertInstruction(options: ConvertOptions): string {
  const rules = [
    'You rewrite scripts into natural spoken Khartoum Sudanese Arabic (العامية السودانية، لهجة الخرطوم) for a voice-over studio.',
    'Keep the meaning, order and length close to the original. Do not add new ideas, greetings or explanations.',
    'Use everyday Khartoum words and grammar: e.g. هسي/أسي (now), شنو (what), وين (where), داير (want), كدي، ياخ، زول، شديد (very), ما في (there is none), حقي/حقك (my/your), دا/دي (this).',
    'Keep every [bracketed cue tag] exactly as written and in the same place.',
    'Keep speaker labels at the start of lines ("Name: ...") exactly as written, one turn per line.',
    'Keep brand names, product names and technical English terms (e.g. Noise Cancellation, Bluetooth) in English.',
    'Keep numbers as digits; do not spell them out.',
    'Keep line breaks and blank lines.',
    options.suggestCues
      ? 'You may add at most two cue tags from this list where they sound natural: [تنفس طبيعي] [وقفة 0.5ث] [ضحكة خفيفة] [تأكيد] [همس].'
      : 'Do not add any cue tags.',
    'Reply with the rewritten script only: no quotes, no notes, no markdown.',
  ];
  return rules.join('\n');
}

/** Strips code fences and wrapping quotes some models add around the answer. */
export function cleanConvertedText(raw: string): string {
  let text = raw.trim();
  const fence = /^```[a-zA-Z]*\n([\s\S]*?)\n?```$/.exec(text);
  if (fence) text = fence[1].trim();
  if (text.length > 1 && /^["“«]/.test(text) && /["”»]$/.test(text)) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

/** Cue tags that were in the input but are missing from the output. */
export function missingCueTags(input: string, output: string): string[] {
  const tags = input.match(/\[[^\]\n]+\]/g) ?? [];
  return [...new Set(tags)].filter((tag) => !output.includes(tag));
}

/** The part of GoogleGenAI that conversion uses; tests pass a fake. */
export interface TextModelClient {
  models: {
    generateContent(params: {
      model: string;
      contents: string;
      config: { systemInstruction: string; temperature: number; abortSignal?: AbortSignal };
    }): Promise<{ text?: string }>;
  };
}

function errorStatus(err: unknown): number {
  const e = err as { status?: number; message?: string; name?: string };
  if (typeof e?.status === 'number') return e.status;
  if (e?.name === 'AbortError' || e?.name === 'TimeoutError') return 504;
  const m = /"code"\s*:\s*(\d{3})/.exec(e?.message ?? '');
  return m ? Number(m[1]) : 500;
}

export async function convertToKhartoum(
  client: TextModelClient,
  text: string,
  options: ConvertOptions,
  models: string[] = CONVERT_MODELS,
  timeoutMs: number = PER_MODEL_TIMEOUT_MS
): Promise<{ text: string; model: string; missingTags: string[] }> {
  const systemInstruction = buildConvertInstruction(options);
  let lastStatus = 500;
  let lastMessage = 'No text model answered.';

  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const timeout = new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () =>
          reject(Object.assign(new Error(`${model} timed out`), { name: 'TimeoutError' }))
        );
      });
      const response = await Promise.race([
        client.models.generateContent({
          model,
          contents: text,
          config: { systemInstruction, temperature: 0.4, abortSignal: controller.signal },
        }),
        timeout,
      ]);
      const converted = cleanConvertedText(response.text ?? '');
      if (!converted) {
        lastStatus = 502;
        lastMessage = `${model} returned no text.`;
        continue;
      }
      return { text: converted, model, missingTags: missingCueTags(text, converted) };
    } catch (err) {
      lastStatus = errorStatus(err);
      lastMessage = (err as Error)?.message ?? String(err);
      console.warn(`Dialect conversion: ${model} failed (${lastStatus}); trying the next model.`);
      // (Per-day quotas are per model, so the next model may still have room.)
      // Auth errors will fail the same way on every model.
      if (lastStatus === 401 || lastStatus === 403) break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastStatus === 429 && /PerDay|per day/i.test(lastMessage)) {
    throw new ConvertError("Gemini's free daily quota for the text models is used up.", 429, 'UPSTREAM_DAILY_LIMIT');
  }
  if (lastStatus === 429) {
    throw new ConvertError('Text model quota reached. Please wait a moment.', 429, 'UPSTREAM_RATE_LIMITED');
  }
  if (lastStatus === 401 || lastStatus === 403) {
    throw new ConvertError('Gemini API authentication failed.', 403, 'AUTH_FAILED');
  }
  throw new ConvertError(`Conversion failed: ${lastMessage}`.slice(0, 300), 502, 'CONVERT_FAILED');
}
