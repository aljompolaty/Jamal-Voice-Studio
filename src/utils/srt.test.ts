import test from 'node:test';
import assert from 'node:assert/strict';
import type { PcmAudio } from './audioMaster.ts';
import {
  buildSrt,
  captionsForTake,
  cleanSubtitleText,
  findPauses,
  formatSrtTime,
  layoutCaption,
  splitCaptions,
} from './srt.ts';

const SR = 8000;

/** Tone bursts of the given lengths (seconds) separated by silences. */
function speech(pattern: { tone?: number; silence?: number }[]): PcmAudio {
  const total = pattern.reduce((n, p) => n + (p.tone ?? p.silence ?? 0), 0);
  const samples = new Float32Array(Math.round(total * SR));
  let pos = 0;
  for (const p of pattern) {
    const n = Math.round((p.tone ?? p.silence ?? 0) * SR);
    if (p.tone) for (let i = 0; i < n; i++) samples[pos + i] = 0.4 * Math.sin((2 * Math.PI * 220 * i) / SR);
    pos += n;
  }
  return { samples, sampleRate: SR };
}

test('formatSrtTime pads hours, minutes, seconds and milliseconds', () => {
  assert.equal(formatSrtTime(0), '00:00:00,000');
  assert.equal(formatSrtTime(3723.0456), '01:02:03,046');
});

test('cleanSubtitleText drops cue tags and keeps one line per dialogue turn', () => {
  assert.equal(cleanSubtitleText('أهلاً [وقفة 0.5ث] بيكم'), 'أهلاً بيكم');
  assert.equal(cleanSubtitleText('جمال: أهلاً  [ضحكة خفيفة]\n\nسارة: مرحب'), 'جمال: أهلاً\nسارة: مرحب');
});

test('splitCaptions breaks at sentences and keeps captions short', () => {
  const caps = splitCaptions('جملة أولى. جملة تانية؟ ' + 'كلمة '.repeat(40));
  assert.equal(caps[0], 'جملة أولى.');
  assert.equal(caps[1], 'جملة تانية؟');
  for (const c of caps) assert.ok(c.length <= 84, c);
});

test('layoutCaption splits long captions into two balanced lines', () => {
  const text = 'السماعة دي فيها خاصية ممتازة شديد والبطارية بتقعد معاك تلاتة أيام';
  const lines = layoutCaption(text).split('\n');
  assert.equal(lines.length, 2);
  assert.ok(Math.abs(lines[0].length - lines[1].length) < 12);
});

test('findPauses finds the gap between two bursts', () => {
  const audio = speech([{ tone: 1 }, { silence: 0.4 }, { tone: 1 }]);
  const pauses = findPauses(audio);
  assert.equal(pauses.length, 1);
  assert.ok(Math.abs(pauses[0] - 1.2) < 0.05, String(pauses[0]));
});

test('caption boundaries snap to the pause between sentences', () => {
  // Two sentences of equal length; the pause sits a little after the halfway point.
  const audio = speech([{ silence: 0.3 }, { tone: 1.3 }, { silence: 0.4 }, { tone: 1 }, { silence: 0.3 }]);
  const caps = captionsForTake(audio, 'الجملة الأولى هنا. الجملة الثانية هنا.');
  assert.equal(caps.length, 2);
  assert.ok(Math.abs(caps[0].start - 0.3) < 0.05, `start ${caps[0].start}`);
  assert.ok(Math.abs(caps[0].end - 1.8) < 0.05, `cut ${caps[0].end}`);
  assert.ok(Math.abs(caps[1].end - 3.0) < 0.05, `end ${caps[1].end}`);
});

test('regions time each project segment separately and offset shifts everything', () => {
  const audio = speech([{ tone: 1 }, { silence: 0.75 }, { tone: 1 }]);
  const caps = captionsForTake(audio, '', {
    regions: [
      { start: 0, end: 1, text: 'أول' },
      { start: 1.75, end: 2.75, text: 'تاني' },
    ],
    offset: 0.5,
  });
  assert.equal(caps.length, 2);
  assert.ok(Math.abs(caps[1].start - 1.25) < 0.05, String(caps[1].start));
  const srt = buildSrt(caps);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:00,5\d\d\nأول\n\n2\n00:00:01,2\d\d --> /);
});
