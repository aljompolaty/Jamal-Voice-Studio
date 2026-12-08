import test from 'node:test';
import assert from 'node:assert/strict';
import type { LexiconEntry } from './dialectEngine.ts';
import { lexiconToCsv, lexiconToJson, mergeLexicon, parseCsv, parseLexiconFile } from './lexiconIO.ts';

const sample: LexiconEntry[] = [
  { id: 'a', source: 'جمال فويس', pronunciation: 'Jamal Voice', enabled: true, notes: 'brand, "official"' },
  { id: 'b', source: 'جنيه', pronunciation: 'Jineh', enabled: false },
];

test('CSV round trip keeps Arabic, commas, quotes and enabled flags', () => {
  const csv = lexiconToCsv(sample);
  assert.ok(csv.startsWith('﻿source,pronunciation,enabled,notes'));
  const back = parseLexiconFile(csv, 'x.csv');
  assert.equal(back.length, 2);
  assert.equal(back[0].source, 'جمال فويس');
  assert.equal(back[0].notes, 'brand, "official"');
  assert.equal(back[1].enabled, false);
});

test('JSON round trip', () => {
  const back = parseLexiconFile(lexiconToJson(sample), 'x.json');
  assert.deepEqual(back.map((e) => e.source), ['جمال فويس', 'جنيه']);
});

test('CSV with Arabic headers and no header row both parse', () => {
  const ar = parseLexiconFile('الكلمة,النطق\nزول,Zool\n', 'x.csv');
  assert.equal(ar[0].source, 'زول');
  assert.equal(ar[0].pronunciation, 'Zool');
  const bare = parseLexiconFile('زول,Zool\r\nأسي,Assi', 'x.csv');
  assert.equal(bare.length, 2);
  assert.equal(bare[1].source, 'أسي');
});

test('parseCsv handles quoted newlines and escaped quotes', () => {
  assert.deepEqual(parseCsv('a,"b ""q""\nline",c\n'), [['a', 'b "q"\nline', 'c']]);
});

test('mergeLexicon updates matching terms, adds new ones and skips invalid rows', () => {
  const result = mergeLexicon(
    sample,
    [
      { source: 'جنيه', pronunciation: 'Jineh (soft J)', enabled: true },
      { source: 'زول', pronunciation: 'Zool' },
      { source: '', pronunciation: 'x' },
    ],
    (i) => `new-${i}`
  );
  assert.equal(result.added, 1);
  assert.equal(result.updated, 1);
  assert.equal(result.skipped, 1);
  assert.equal(result.entries[0].source, 'زول');
  const jineh = result.entries.find((e) => e.source === 'جنيه');
  assert.equal(jineh?.pronunciation, 'Jineh (soft J)');
  assert.equal(jineh?.id, 'b');
});

test('parseLexiconFile rejects JSON without entries', () => {
  assert.throws(() => parseLexiconFile('{"foo": 1}', 'x.json'));
});
