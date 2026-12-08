import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, parseDialogue, dialogueSpeakers } from '../src/utils/dialectEngine.ts';
import { TtsRequestError, buildTtsRequest } from './tts.ts';

/** These tests cover Khartoum dialect behaviour, so they set the dialect explicitly. */
const KHARTOUM = { ...DEFAULT_SETTINGS, dialect: 'sudanese-khartoum' as const };

const dialogue = { ...KHARTOUM, dialogueMode: true, voiceName: 'Fenrir' as const, secondVoiceName: 'Kore' as const };

test('parseDialogue reads "Name: text" lines and continuation lines', () => {
  const turns = parseDialogue('مقدمة بلا اسم\nجمال: أهلاً يا سارة!\nسارة: أهلاً بيك.\nوالله مشتاقين.\n\nجمال: السعر 250 جنيه');
  assert.deepEqual(turns, [
    { speaker: 'جمال', text: 'أهلاً يا سارة!' },
    { speaker: 'سارة', text: 'أهلاً بيك. والله مشتاقين.' },
    { speaker: 'جمال', text: 'السعر 250 جنيه' },
  ]);
  assert.deepEqual(dialogueSpeakers(turns), ['جمال', 'سارة']);
});

test('parseDialogue does not treat times or cue tags as speaker names', () => {
  const turns = parseDialogue('جمال: نتلاقى الساعة 3:30\n[وقفة 0.5ث] تمام؟');
  assert.equal(turns.length, 1);
  assert.equal(turns[0].text, 'نتلاقى الساعة 3:30 [وقفة 0.5ث] تمام؟');
});

test('single-voice request is unchanged when dialogue mode is off', () => {
  const r = buildTtsRequest('مرحبا 100%', KHARTOUM);
  assert.equal(r.contents[0].parts.length, 1);
  // Jamal, the official voice, is Gemini's Fenrir.
  assert.deepEqual(r.speechConfig, { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Fenrir' } } });
  assert.ok(r.preparedText.includes('مية في المية'));
});

test('dialogue request tags every part with a speaker and maps two voices', () => {
  const r = buildTtsRequest('جمال: أهلاً يا سارة\nسارة: السعر 250 جنيه\nجمال: تمام', dialogue);
  const parts = r.contents[0].parts;
  assert.equal(parts.length, 3);
  assert.deepEqual(parts.map((p) => p.speechMetadata?.speaker), ['Speaker1', 'Speaker2', 'Speaker1']);
  assert.ok(parts[0].speechMetadata?.style && parts[1].speechMetadata?.style);
  assert.equal(parts[2].speechMetadata?.style, undefined);
  assert.ok(parts[1].text.includes('ميتين وخمسين'));
  const configs = (r.speechConfig as { multiSpeakerVoiceConfig: { speakerVoiceConfigs: { speaker: string; voiceConfig: { prebuiltVoiceConfig: { voiceName: string } } }[] } })
    .multiSpeakerVoiceConfig.speakerVoiceConfigs;
  assert.deepEqual(configs.map((c) => [c.speaker, c.voiceConfig.prebuiltVoiceConfig.voiceName]), [
    ['Speaker1', 'Fenrir'],
    ['Speaker2', 'Kore'],
  ]);
});

test('a chunk with one speaker uses that speaker\'s voice from the project order', () => {
  const r = buildTtsRequest('سارة: كلام سارة بس', dialogue, ['جمال', 'سارة']);
  assert.deepEqual(r.speechConfig, { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } });
});

test('dialogue errors: no speakers, or more than two', () => {
  assert.throws(() => buildTtsRequest('كلام بدون أسماء', dialogue), (e) => e instanceof TtsRequestError && e.code === 'NO_SPEAKERS');
  assert.throws(
    () => buildTtsRequest('أ: واحد\nب: اتنين\nج: تلاتة', dialogue),
    (e) => e instanceof TtsRequestError && e.code === 'TOO_MANY_SPEAKERS'
  );
});
