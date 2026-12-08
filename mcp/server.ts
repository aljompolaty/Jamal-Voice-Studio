/**
 * Jamal Voice Studio as an MCP server, so Claude can create narration from any
 * project (curriculum apps, lesson videos, podcasts) with the studio's voices,
 * Sudanese dialect direction and podcast-ready mastering.
 *
 * Run: node mcp/server.ts   (stdio). Needs GEMINI_API_KEY in the environment
 * or in this project's .env file. Logs go to stderr; stdout is the protocol.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  AUDIO_CUE_TAGS,
  DEFAULT_SETTINGS,
  DIALECT_MODES,
  ENERGY_PRESETS,
  PACING_PRESETS,
  PERSONA_PRESETS,
  TTS_MODEL_IDS,
  VOICE_NAMES,
  VOICE_TALENTS,
  type StudioSettings,
} from '../src/utils/dialectEngine.ts';
import { ConvertError, MAX_CONVERT_CHARS, convertToKhartoum } from '../server/convert.ts';
import { TtsRequestError } from '../server/tts.ts';
import { MAX_PROJECT_CHARS, VoiceJobError, runVoiceJob } from '../server/voiceJob.ts';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
loadEnv({ path: path.join(projectRoot, '.env'), quiet: true });

function client(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new VoiceJobError(
      `GEMINI_API_KEY is not set. Add it to ${path.join(projectRoot, '.env')} or to the MCP server environment.`,
      'MISSING_API_KEY'
    );
  }
  return new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
}

const ok = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] });
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true });

const server = new McpServer(
  { name: 'jamal-voice-studio', version: '1.0.0' },
  {
    instructions:
      'Jamal Voice Studio turns Arabic (and mixed Arabic/English) text into natural studio narration with Gemini voices. ' +
      'Use generate_speech to write a WAV or MP3 file (optionally with an SRT subtitle file). ' +
      'The default voice is Jamal, the studio\'s official voice, reading Modern Standard Arabic at 0.9x as a calm, warm narrator, ' +
      'which suits Sudanese school curriculum content. Use dialect "sudanese-khartoum" for colloquial Sudanese content, ads and podcasts. ' +
      'For two-person dialogues set dialogue true and write every line as "Name: text" (max 2 speakers). ' +
      'Free Gemini keys allow only a few requests per minute: long texts take a while because the job waits out quota limits automatically. ' +
      'Call list_voice_options to see voices and styles.',
  }
);

server.registerTool(
  'list_voice_options',
  {
    title: 'List voices and styles',
    description: 'Lists the voices, dialects, personas, pacing, energy levels, speech models and inline cue tags generate_speech accepts.',
    inputSchema: {},
  },
  async () =>
    ok({
      voices: VOICE_TALENTS.map((v) => ({ id: v.id, profile: v.profile, register: v.register })),
      dialects: {
        'sudanese-khartoum': 'Sudanese Arabic, Khartoum accent (hard g for ق, soft ج, colloquial numbers).',
        'msa-standard': 'Modern Standard Arabic (Fusha) with clean articulation — best for school textbooks.',
        'bilingual-mix': 'Sudanese Arabic mixed naturally with English terms.',
      },
      personas: PERSONA_PRESETS,
      pacing: PACING_PRESETS,
      energy: ENERGY_PRESETS,
      models: {
        'gemini-3.8-flash-tts': 'Studio quality, understands breath/laugh cues (default).',
        'gemini-3.8-flash-lite-tts': 'Faster and cheaper.',
      },
      cue_tags: AUDIO_CUE_TAGS.map((c) => ({ tag: c.tag, effect: c.effect })),
      limits: { max_chars_per_file: MAX_PROJECT_CHARS, max_dialogue_speakers: 2 },
    })
);

server.registerTool(
  'generate_speech',
  {
    title: 'Generate narration audio',
    description:
      'Synthesizes text to an audio file with Jamal Voice Studio and writes it to output_path (.mp3 or .wav). ' +
      'Long texts are split at paragraphs/sentences, generated piece by piece and joined with natural pauses. ' +
      'Inline cue tags like [وقفة 0.5ث] or [تنفس طبيعي] direct the delivery. Returns the file path(s), duration and loudness.',
    inputSchema: {
      text: z.string().min(1).max(MAX_PROJECT_CHARS).describe('Script to read. Blank lines separate paragraphs.'),
      output_path: z
        .string()
        .describe('Absolute path of the audio file to write, ending in .mp3 or .wav. Parent folders are created.'),
      voice: z.enum(VOICE_NAMES).optional().describe('Voice (first speaker in dialogue). Default Jamal, the official studio voice.'),
      second_voice: z.enum(VOICE_NAMES).optional().describe('Second speaker voice in dialogue mode. Default Kore.'),
      dialect: z.enum(DIALECT_MODES).optional().describe('Default msa-standard (textbook Arabic). Use sudanese-khartoum for colloquial content.'),
      persona: z.enum(PERSONA_PRESETS).optional().describe('Default documentary-warm.'),
      pacing: z.enum(PACING_PRESETS).optional().describe('Default 0.9x, good for learners.'),
      energy: z.enum(ENERGY_PRESETS).optional().describe('Default calm.'),
      model: z.enum(TTS_MODEL_IDS).optional(),
      dialogue: z.boolean().optional().describe('Two-voice dialogue: every line "Name: text", max 2 names.'),
      strict_verbatim: z.boolean().optional().describe('Read word for word (default true).'),
      colloquial_numbers: z
        .boolean()
        .optional()
        .describe('Speak digits in Sudanese colloquial form (default true; ignored for msa-standard).'),
      loudness: z
        .enum(['podcast', 'youtube', 'original'])
        .optional()
        .describe('podcast = -16 LUFS (default), youtube = -14 LUFS, original = untouched.'),
      trim_silence: z.boolean().optional().describe('Trim leading/trailing silence (default true).'),
      subtitles: z.boolean().optional().describe('Also write an approximate .srt next to the audio file.'),
      overwrite: z.boolean().optional().describe('Replace an existing file (default false).'),
    },
  },
  async (args, extra) => {
    try {
      const outPath = args.output_path;
      if (!path.isAbsolute(outPath)) return fail('output_path must be an absolute path.');
      const ext = path.extname(outPath).toLowerCase();
      if (ext !== '.mp3' && ext !== '.wav') return fail('output_path must end in .mp3 or .wav.');
      const srtPath = outPath.slice(0, -ext.length) + '.srt';
      if (!args.overwrite && (existsSync(outPath) || (args.subtitles && existsSync(srtPath)))) {
        return fail(`${existsSync(outPath) ? outPath : srtPath} already exists. Pass overwrite: true to replace it.`);
      }

      const settings: StudioSettings = {
        ...DEFAULT_SETTINGS,
        voiceName: args.voice ?? DEFAULT_SETTINGS.voiceName,
        secondVoiceName: args.second_voice ?? DEFAULT_SETTINGS.secondVoiceName,
        dialect: args.dialect ?? DEFAULT_SETTINGS.dialect,
        persona: args.persona ?? DEFAULT_SETTINGS.persona,
        pacing: args.pacing ?? DEFAULT_SETTINGS.pacing,
        energy: args.energy ?? DEFAULT_SETTINGS.energy,
        model: args.model ?? DEFAULT_SETTINGS.model,
        dialogueMode: args.dialogue ?? false,
        strictVerbatim: args.strict_verbatim ?? true,
        naturalFillers: false,
        colloquialNumbers: args.colloquial_numbers ?? true,
      };

      const progressToken = extra._meta?.progressToken;
      const result = await runVoiceJob(
        client(),
        {
          text: args.text,
          settings,
          format: ext === '.mp3' ? 'mp3' : 'wav',
          loudness: args.loudness ?? 'podcast',
          trim: args.trim_silence ?? true,
          subtitles: args.subtitles ?? false,
        },
        {
          onProgress: (done, total, message) => {
            console.error(`[jamal-voice] ${message}`);
            if (progressToken !== undefined && total > 0) {
              extra
                .sendNotification({
                  method: 'notifications/progress',
                  params: { progressToken, progress: done, total, message },
                })
                .catch(() => undefined);
            }
          },
        }
      );

      mkdirSync(path.dirname(outPath), { recursive: true });
      writeFileSync(outPath, result.bytes);
      if (result.srt !== undefined) writeFileSync(srtPath, `﻿${result.srt}`, 'utf8');

      return ok({
        audio_path: outPath,
        subtitles_path: result.srt !== undefined ? srtPath : undefined,
        format: ext.slice(1),
        duration_seconds: result.seconds,
        pieces: result.segments,
        loudness_lufs: result.outputLufs,
        voice: settings.voiceName,
        second_voice: settings.dialogueMode ? settings.secondVoiceName : undefined,
        dialect: settings.dialect,
      });
    } catch (err) {
      if (err instanceof VoiceJobError || err instanceof TtsRequestError) return fail(`${err.code}: ${err.message}`);
      return fail(`Speech generation failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
);

server.registerTool(
  'convert_to_khartoum',
  {
    title: 'Convert text to Khartoum Sudanese Arabic',
    description:
      'Rewrites Modern Standard Arabic or English into natural spoken Khartoum Sudanese Arabic, keeping [cue tags], ' +
      '"Name:" speaker labels, English technical terms and digits. Review the result before generating speech.',
    inputSchema: {
      text: z.string().min(1).max(MAX_CONVERT_CHARS),
      suggest_cues: z.boolean().optional().describe('Allow up to two natural cue tags to be added.'),
    },
  },
  async ({ text, suggest_cues }) => {
    try {
      const result = await convertToKhartoum(client(), text, { suggestCues: suggest_cues ?? false });
      return ok({ text: result.text, model: result.model, dropped_cue_tags: result.missingTags });
    } catch (err) {
      if (err instanceof ConvertError || err instanceof VoiceJobError) return fail(`${err.code}: ${err.message}`);
      return fail(`Conversion failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
);

await server.connect(new StdioServerTransport());
console.error('[jamal-voice] MCP server ready');
