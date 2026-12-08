import {
  MAX_DIALOGUE_SPEAKERS,
  analyzeScriptForStudio,
  dialogueSpeakers,
  geminiVoiceName,
  parseDialogue,
  voiceForSpeaker,
  type StudioSettings,
} from '../src/utils/dialectEngine.ts';

/** Shape of the Gemini generateContent request for speech (only what we use). */
export interface TtsRequest {
  contents: {
    role: 'user';
    parts: { text: string; speechMetadata?: { style?: string; speaker?: string } }[];
  }[];
  speechConfig: Record<string, unknown>;
  preparedText: string;
  stylePrompt: string;
  /** Voices actually used, in speaker order. */
  voices: string[];
}

export class TtsRequestError extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

function singleVoice(voiceName: string) {
  return { voiceConfig: { prebuiltVoiceConfig: { voiceName: geminiVoiceName(voiceName) } } };
}

/**
 * Builds the speech request. In dialogue mode each turn becomes its own part
 * tagged with a speaker id (Gemini requires this), and the two speakers are
 * mapped to the two chosen voices. `speakerOrder` lets the client keep the
 * same speaker → voice mapping across the segments of a long project.
 */
export function buildTtsRequest(
  script: string,
  settings: StudioSettings,
  speakerOrder?: string[]
): TtsRequest {
  if (!settings.dialogueMode) {
    const analysis = analyzeScriptForStudio(script, settings);
    return {
      contents: [
        { role: 'user', parts: [{ text: analysis.preparedText, speechMetadata: { style: analysis.stylePrompt } }] },
      ],
      speechConfig: singleVoice(settings.voiceName),
      preparedText: analysis.preparedText,
      stylePrompt: analysis.stylePrompt,
      voices: [settings.voiceName],
    };
  }

  const turns = parseDialogue(script);
  if (turns.length === 0) {
    throw new TtsRequestError(
      'Dialogue mode needs lines that start with a speaker name, e.g. "Jamal: Hello".',
      'NO_SPEAKERS'
    );
  }
  const local = dialogueSpeakers(turns);
  const order = speakerOrder && speakerOrder.length ? [...speakerOrder] : local;
  for (const name of local) if (!order.includes(name)) order.push(name);
  if (order.length > MAX_DIALOGUE_SPEAKERS) {
    throw new TtsRequestError(
      `Dialogue mode supports ${MAX_DIALOGUE_SPEAKERS} speakers; found ${order.length}: ${order.join(', ')}.`,
      'TOO_MANY_SPEAKERS'
    );
  }

  // Style and lexicon come from the whole text so every turn follows them.
  const analysis = analyzeScriptForStudio(turns.map((t) => t.text).join(' '), settings);
  const stylePrompt = `${analysis.stylePrompt} This is a natural two-person conversation; each speaker keeps their own voice.`;

  // One speaker in this chunk: plain single-voice synthesis with that speaker's voice.
  if (local.length === 1) {
    const voice = voiceForSpeaker(local[0], order, settings);
    return {
      contents: [
        { role: 'user', parts: [{ text: analysis.preparedText, speechMetadata: { style: stylePrompt } }] },
      ],
      speechConfig: singleVoice(voice),
      preparedText: analysis.preparedText,
      stylePrompt,
      voices: [voice],
    };
  }

  const idOf = (name: string) => `Speaker${order.indexOf(name) + 1}`;
  const styled = new Set<string>();
  const parts = turns.map((turn) => {
    const prepared = analyzeScriptForStudio(turn.text, settings).preparedText;
    const speaker = idOf(turn.speaker);
    const metadata: { speaker: string; style?: string } = { speaker };
    if (!styled.has(speaker)) {
      metadata.style = stylePrompt;
      styled.add(speaker);
    }
    return { text: prepared, speechMetadata: metadata };
  });

  const voices = order.map((name) => voiceForSpeaker(name, order, settings));
  return {
    contents: [{ role: 'user', parts }],
    speechConfig: {
      multiSpeakerVoiceConfig: {
        speakerVoiceConfigs: order.map((name) => ({
          speaker: idOf(name),
          voiceConfig: { prebuiltVoiceConfig: { voiceName: geminiVoiceName(voiceForSpeaker(name, order, settings)) } },
        })),
      },
    },
    preparedText: turns
      .map((t, i) => `${t.speaker}: ${parts[i].text}`)
      .join('\n'),
    stylePrompt,
    voices,
  };
}
