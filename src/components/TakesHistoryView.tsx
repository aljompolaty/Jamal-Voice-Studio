import { useMemo, useState } from 'react';
import { Download, Play, Search, Trash2 } from 'lucide-react';
import { formatTimecode, type SavedTake } from '../utils/dialectEngine';
import type { AppLanguage, Translations } from '../utils/i18n';

interface TakesHistoryViewProps {
  takes: SavedTake[];
  onLoadTake: (take: SavedTake) => void;
  onDeleteTake: (id: string) => void;
  onGoToStudio: () => void;
  t: Translations;
  lang: AppLanguage;
}

export function TakesHistoryView({
  takes,
  onLoadTake,
  onDeleteTake,
  onGoToStudio,
  t,
  lang,
}: TakesHistoryViewProps) {
  const [query, setQuery] = useState('');
  const [voiceFilter, setVoiceFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return takes.filter((take) => {
      const matchesVoice =
        voiceFilter === 'all' || take.voiceName === voiceFilter;
      const matchesQuery =
        !q ||
        take.script.toLowerCase().includes(q) ||
        take.voiceName.toLowerCase().includes(q) ||
        take.title.toLowerCase().includes(q);
      return matchesVoice && matchesQuery;
    });
  }, [takes, query, voiceFilter]);

  const handleDownload = (take: SavedTake) => {
    const byteCharacters = atob(take.audioBase64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([new Uint8Array(byteNumbers)], {
      type: take.mimeType || 'audio/wav',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jamal-voice-${take.voiceName.toLowerCase()}-${take.id.slice(0, 6)}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            {t.takes.title}
          </h1>
          <p className="mt-1 text-sm text-slate-400">{t.takes.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.takes.searchPlaceholder}
              aria-label={t.takes.searchAria}
              className="min-h-[38px] rounded-lg border border-white/10 bg-[#151922] ps-8 pe-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <select
            aria-label={t.takes.allVoices}
            value={voiceFilter}
            onChange={(e) => setVoiceFilter(e.target.value)}
            className="min-h-[38px] rounded-lg border border-white/10 bg-[#151922] px-3 text-xs font-medium text-slate-200 focus:border-amber-500 focus:outline-none"
          >
            <option value="all">{t.takes.allVoices}</option>
            <option value="Fenrir">Fenrir</option>
            <option value="Charon">Charon</option>
            <option value="Puck">Puck</option>
            <option value="Kore">Kore</option>
            <option value="Zephyr">Zephyr</option>
          </select>
        </div>
      </div>

      {takes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#151922] px-6 py-14 text-center">
          <p className="text-base font-semibold text-slate-100">
            {t.takes.emptyTitle}
          </p>
          <p className="mt-1.5 text-sm text-slate-400">{t.takes.emptyDesc}</p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            {t.actions.openStudioBooth}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-[#151922] px-6 py-10 text-center text-sm text-slate-400">
          {t.takes.noMatches}
        </div>
      ) : (
        <div className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-[#151922]">
          {filtered.map((take) => (
            <div
              key={take.id}
              className="flex flex-col gap-3 p-4 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="font-semibold text-amber-400">
                    {take.voiceName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{t.dialects[take.dialect] ?? take.dialect}</span>
                  <span aria-hidden="true">·</span>
                  <span dir="ltr" className="font-mono-tabular text-slate-300">
                    {formatTimecode(take.durationSeconds)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span dir="ltr" className="font-mono-tabular">
                    {new Date(take.createdAt).toLocaleTimeString(
                      lang === 'ar' ? 'ar-SD' : 'en-US',
                      {
                        hour: '2-digit',
                        minute: '2-digit',
                      }
                    )}
                  </span>
                </div>
                <p
                  dir="auto"
                  className="mt-1 truncate font-arabic text-sm text-slate-100"
                >
                  {take.script}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onLoadTake(take)}
                  aria-label={`${t.actions.loadAndPlay} ${take.title}`}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1016] px-3 py-1.5 text-xs font-semibold text-slate-100 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.actions.loadAndPlay}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(take)}
                  aria-label={`${t.actions.downloadWav} ${take.title}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0D1016] text-slate-300 hover:border-amber-500/40 hover:text-amber-300"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTake(take.id)}
                  aria-label={`Delete take ${take.title}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#0D1016] text-slate-400 hover:bg-red-950/60 hover:text-red-400"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
