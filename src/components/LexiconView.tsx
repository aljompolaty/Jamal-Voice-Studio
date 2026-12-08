import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { downloadText } from '../utils/download';
import { lexiconToCsv, lexiconToJson, mergeLexicon, parseLexiconFile } from '../utils/lexiconIO';
import type { LexiconEntry } from '../utils/dialectEngine';
import type { Translations } from '../utils/i18n';

interface LexiconViewProps {
  entries: LexiconEntry[];
  onChange: (next: LexiconEntry[]) => void;
  onTestPhrase: (phrase: string) => void;
  t: Translations;
}

export function LexiconView({
  entries,
  onChange,
  onTestPhrase,
  t,
}: LexiconViewProps) {
  const [source, setSource] = useState('');
  const [pronunciation, setPronunciation] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [ioMessage, setIoMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stamp = () => new Date().toISOString().slice(0, 10);

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const raw = parseLexiconFile(await file.text(), file.name);
      const result = mergeLexicon(entries, raw);
      onChange(result.entries);
      setIoMessage({
        ok: true,
        text: t.lexicon.importResult
          .replace('{added}', String(result.added))
          .replace('{updated}', String(result.updated))
          .replace('{skipped}', String(result.skipped)),
      });
    } catch {
      setIoMessage({ ok: false, text: t.lexicon.importError });
    }
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmedSource = source.trim();
    const trimmedPronunciation = pronunciation.trim();
    if (!trimmedSource || !trimmedPronunciation) {
      setFormError(t.lexicon.validationError);
      return;
    }

    const newEntry: LexiconEntry = {
      id: `lex-${Date.now()}`,
      source: trimmedSource,
      pronunciation: trimmedPronunciation,
      enabled: true,
      notes: notes.trim() || undefined,
    };

    onChange([newEntry, ...entries]);
    setSource('');
    setPronunciation('');
    setNotes('');
    setFormError(null);
  };

  const toggleEntry = (id: string) => {
    onChange(
      entries.map((item) =>
        item.id === id ? { ...item, enabled: !item.enabled } : item
      )
    );
  };

  const deleteEntry = (id: string) => {
    onChange(entries.filter((item) => item.id !== id));
  };

  const activeCount = entries.filter((e) => e.enabled).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-2 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            {t.lexicon.title}
          </h1>
          <p className="mt-1 text-sm text-slate-400">{t.lexicon.subtitle}</p>
        </div>
        <span className="text-xs font-mono-tabular text-amber-400">
          {t.lexicon.activeCountPrefix ? `${t.lexicon.activeCountPrefix} ` : ''}
          {activeCount} {t.lexicon.activeCountOf} {entries.length}{' '}
          {t.lexicon.activeCountSuffix}
        </span>
      </div>

      {/* Import / Export */}
      <section className="rounded-xl border border-white/10 bg-[#151922] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-50">{t.lexicon.ioTitle}</h2>
            <p className="mt-1 text-xs text-slate-400">{t.lexicon.ioHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                downloadText(`jamal-voice-lexicon-${stamp()}.json`, lexiconToJson(entries), 'application/json')
              }
              disabled={entries.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1016] px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/40 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>{t.lexicon.exportJson}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadText(`jamal-voice-lexicon-${stamp()}.csv`, lexiconToCsv(entries), 'text/csv')
              }
              disabled={entries.length === 0}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1016] px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/40 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              <span>{t.lexicon.exportCsv}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.lexicon.importFile}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              onChange={handleImport}
              className="hidden"
              data-testid="lexicon-import-input"
            />
          </div>
        </div>
        {ioMessage && (
          <p
            role="status"
            className={`mt-3 text-xs ${ioMessage.ok ? 'text-emerald-300' : 'text-red-300'}`}
          >
            {ioMessage.text}
          </p>
        )}
      </section>

      {/* Add Lexicon Rule Form */}
      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-white/10 bg-[#151922] p-5"
      >
        <h2 className="text-sm font-semibold text-slate-50">
          {t.lexicon.addTitle}
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="lexicon-source"
              className="block text-xs font-semibold text-slate-300"
            >
              {t.lexicon.sourceLabel}
            </label>
            <input
              id="lexicon-source"
              type="text"
              dir="auto"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder={t.lexicon.sourcePlaceholder}
              className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 font-arabic text-sm text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="lexicon-pronunciation"
              className="block text-xs font-semibold text-slate-300"
            >
              {t.lexicon.targetLabel}
            </label>
            <input
              id="lexicon-pronunciation"
              type="text"
              dir="auto"
              value={pronunciation}
              onChange={(e) => setPronunciation(e.target.value)}
              placeholder={t.lexicon.targetPlaceholder}
              className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="lexicon-notes"
              className="block text-xs font-semibold text-slate-300"
            >
              {t.lexicon.notesLabel}
            </label>
            <input
              id="lexicon-notes"
              type="text"
              dir="auto"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.lexicon.notesPlaceholder}
              className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        {formError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-400">
            {formError}
          </p>
        )}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.actions.addLexiconRule}</span>
          </button>
        </div>
      </form>

      {/* Rules Table */}
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#151922]">
        {entries.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-200">
              {t.lexicon.emptyTitle}
            </p>
            <p className="mt-1 text-xs text-slate-400">{t.lexicon.emptyDesc}</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-start text-sm">
            <thead>
              <tr className="border-b border-white/10 bg-[#101319] text-xs font-semibold text-slate-400">
                <th className="px-4 py-3 text-start">{t.lexicon.colActive}</th>
                <th className="px-4 py-3 text-start">{t.lexicon.colSource}</th>
                <th className="px-4 py-3 text-start">{t.lexicon.colSpoken}</th>
                <th className="hidden px-4 py-3 text-start md:table-cell">
                  {t.lexicon.colNotes}
                </th>
                <th className="px-4 py-3 text-end">{t.lexicon.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {entries.map((entry) => (
                <tr
                  key={entry.id}
                  className="transition-colors hover:bg-white/[0.02]"
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={entry.enabled}
                      onChange={() => toggleEntry(entry.id)}
                      aria-label={`${t.lexicon.colActive}: ${entry.source}`}
                      className="h-4 w-4 rounded border-slate-600 bg-[#0D1016] accent-amber-500"
                    />
                  </td>
                  <td
                    dir="auto"
                    className="px-4 py-3 font-arabic font-semibold text-slate-100"
                  >
                    {entry.source}
                  </td>
                  <td
                    dir="ltr"
                    className="px-4 py-3 font-mono text-xs font-medium text-amber-300"
                  >
                    {entry.pronunciation}
                  </td>
                  <td className="hidden px-4 py-3 text-xs text-slate-400 md:table-cell">
                    {entry.notes || t.lexicon.defaultNote}
                  </td>
                  <td className="px-4 py-3 text-end">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onTestPhrase(
                            `مرحباً بكم في ${entry.source}، جودة الصوت ممتازة بنسبة 100%.`
                          )
                        }
                        className="rounded-md border border-white/10 bg-[#0D1016] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap shrink-0"
                      >
                        {t.actions.testInStudio}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteEntry(entry.id)}
                        aria-label={`Delete rule ${entry.source}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-950/60 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
