import { DEFAULT_LEXICON, type LexiconEntry } from './dialectEngine.ts';

export const MAX_LEXICON_ENTRIES = 100;
export const MAX_LEXICON_FIELD_CHARS = 120;

function cleanField(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_LEXICON_FIELD_CHARS) : '';
}

/**
 * Keeps only well-formed entries (string source + pronunciation), trims and
 * caps each field, and caps the list length. Used by the server before
 * building the prompt and by the UI when importing a file.
 */
export function sanitizeLexicon(raw: unknown, fallback: LexiconEntry[] = DEFAULT_LEXICON): LexiconEntry[] {
  if (!Array.isArray(raw)) return fallback;
  const out: LexiconEntry[] = [];
  for (const item of raw) {
    if (out.length >= MAX_LEXICON_ENTRIES) break;
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const source = cleanField(entry.source);
    const pronunciation = cleanField(entry.pronunciation);
    if (!source || !pronunciation) continue;
    out.push({
      id: typeof entry.id === 'string' && entry.id ? entry.id.slice(0, 64) : `lex-${out.length}`,
      source,
      pronunciation,
      enabled: entry.enabled !== false && entry.enabled !== 'false' && entry.enabled !== '0',
      notes: cleanField(entry.notes) || undefined,
    });
  }
  return out;
}

// ---------- JSON ----------

export function lexiconToJson(entries: LexiconEntry[]): string {
  const data = entries.map(({ source, pronunciation, enabled, notes }) => ({
    source,
    pronunciation,
    enabled,
    ...(notes ? { notes } : {}),
  }));
  return JSON.stringify({ app: 'jamal-voice-studio', type: 'lexicon', version: 1, entries: data }, null, 2);
}

// ---------- CSV ----------

const CSV_HEADER = ['source', 'pronunciation', 'enabled', 'notes'];

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** CSV with a UTF-8 BOM so Excel shows Arabic correctly. */
export function lexiconToCsv(entries: LexiconEntry[]): string {
  const rows = entries.map((e) =>
    [e.source, e.pronunciation, e.enabled ? 'true' : 'false', e.notes ?? ''].map(csvCell).join(',')
  );
  return `﻿${[CSV_HEADER.join(','), ...rows].join('\r\n')}\r\n`;
}

/** RFC 4180 parser: quoted fields, escaped quotes, CRLF/LF, BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const HEADER_ALIASES: Record<string, keyof LexiconEntry> = {
  source: 'source',
  'الكلمة': 'source',
  'النص': 'source',
  pronunciation: 'pronunciation',
  'النطق': 'pronunciation',
  enabled: 'enabled',
  'مفعل': 'enabled',
  'مفعّل': 'enabled',
  notes: 'notes',
  'ملاحظات': 'notes',
};

function csvRowsToEntries(rows: string[][]): Record<string, unknown>[] {
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => HEADER_ALIASES[h.trim().toLowerCase()] ?? HEADER_ALIASES[h.trim()]);
  const hasHeader = header.includes('source') && header.includes('pronunciation');
  const columns: (keyof LexiconEntry | undefined)[] = hasHeader
    ? header
    : ['source', 'pronunciation', 'enabled', 'notes'];
  return (hasHeader ? rows.slice(1) : rows).map((cells) => {
    const entry: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      if (col && cells[i] !== undefined) entry[col] = cells[i];
    });
    if (typeof entry.enabled === 'string') {
      const v = entry.enabled.trim().toLowerCase();
      entry.enabled = !(v === 'false' || v === '0' || v === 'no' || v === 'لا');
    }
    return entry;
  });
}

// ---------- Import ----------

export interface LexiconImportResult {
  entries: LexiconEntry[];
  added: number;
  updated: number;
  skipped: number;
}

/** Parses a JSON or CSV file's text into raw entry objects. Throws on unreadable input. */
export function parseLexiconFile(text: string, fileName = ''): Record<string, unknown>[] {
  const trimmed = text.replace(/^﻿/, '').trim();
  const looksJson = fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('{') || trimmed.startsWith('[');
  if (looksJson) {
    const parsed = JSON.parse(trimmed) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { entries?: unknown }).entries)
        ? (parsed as { entries: unknown[] }).entries
        : null;
    if (!list) throw new Error('JSON file has no "entries" list.');
    return list as Record<string, unknown>[];
  }
  return csvRowsToEntries(parseCsv(trimmed));
}

/**
 * Merges imported entries into the current lexicon. An imported term with the
 * same source text replaces the existing one; new terms are added on top.
 */
export function mergeLexicon(
  current: LexiconEntry[],
  imported: Record<string, unknown>[],
  makeId: (i: number) => string = (i) => `lex-${Date.now()}-${i}`
): LexiconImportResult {
  const clean = sanitizeLexicon(imported, []);
  const skipped = imported.length - clean.length;
  const bySource = new Map(current.map((e) => [e.source, e]));
  let added = 0;
  let updated = 0;
  const fresh: LexiconEntry[] = [];

  clean.forEach((entry, i) => {
    const existing = bySource.get(entry.source);
    if (existing) {
      bySource.set(entry.source, { ...existing, pronunciation: entry.pronunciation, enabled: entry.enabled, notes: entry.notes });
      updated++;
    } else if (!fresh.some((f) => f.source === entry.source)) {
      fresh.push({ ...entry, id: makeId(i) });
      added++;
    }
  });

  const merged = [...fresh, ...current.map((e) => bySource.get(e.source) ?? e)].slice(0, MAX_LEXICON_ENTRIES);
  return { entries: merged, added, updated, skipped };
}
