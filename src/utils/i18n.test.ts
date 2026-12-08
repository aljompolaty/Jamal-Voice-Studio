import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSLATIONS, getTextDirection } from './i18n';

function collectLeaves(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeaves(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys;
}

test('getTextDirection maps Arabic to rtl and English to ltr', () => {
  assert.equal(getTextDirection('ar'), 'rtl');
  assert.equal(getTextDirection('en'), 'ltr');
});

test('TRANSLATIONS.ar has identical key coverage to TRANSLATIONS.en', () => {
  const enKeys = collectLeaves(TRANSLATIONS.en as unknown as Record<string, unknown>).sort();
  const arKeys = collectLeaves(TRANSLATIONS.ar as unknown as Record<string, unknown>).sort();
  assert.deepEqual(arKeys, enKeys);
});
