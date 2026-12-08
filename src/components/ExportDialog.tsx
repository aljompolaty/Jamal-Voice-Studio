import { useEffect, useRef, useState } from 'react';
import { Captions, Download, Loader2, X } from 'lucide-react';
import type { LoudnessPreset } from '../utils/audioMaster';
import type { SavedTake } from '../utils/dialectEngine';
import { downloadBytes, downloadText } from '../utils/download';
import {
  DEFAULT_EXPORT_OPTIONS,
  exportSubtitles,
  exportTake,
  type ExportFormat,
  type ExportOptions,
} from '../utils/exportTake';
import type { Translations } from '../utils/i18n';

const STORAGE_KEY = 'jamal_voice_studio_export_v1';

function loadOptions(): ExportOptions {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_EXPORT_OPTIONS;
    const p = JSON.parse(raw) as Partial<ExportOptions>;
    return {
      format: p.format === 'wav' || p.format === 'mp3' ? p.format : DEFAULT_EXPORT_OPTIONS.format,
      loudness:
        p.loudness === 'original' || p.loudness === 'podcast' || p.loudness === 'youtube'
          ? p.loudness
          : DEFAULT_EXPORT_OPTIONS.loudness,
      trim: typeof p.trim === 'boolean' ? p.trim : DEFAULT_EXPORT_OPTIONS.trim,
    };
  } catch {
    return DEFAULT_EXPORT_OPTIONS;
  }
}

interface ExportDialogProps {
  take: SavedTake;
  onClose: () => void;
  t: Translations;
}

const fmt = (n: number) => (Number.isFinite(n) ? n.toFixed(1) : '—');

export function ExportDialog({ take, onClose, t }: ExportDialogProps) {
  const [options, setOptions] = useState<ExportOptions>(loadOptions);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string; note?: string } | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const update = (next: Partial<ExportOptions>) => {
    const merged = { ...options, ...next };
    setOptions(merged);
    setMessage(null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Preferences are optional.
    }
  };

  const handleExport = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await exportTake(take, options);
      downloadBytes(result.fileName, result.bytes, result.mimeType);
      setMessage({
        ok: true,
        text: t.player.exportDone
          .replace('{file}', result.fileName)
          .replace('{seconds}', result.seconds.toFixed(1))
          .replace('{from}', fmt(result.measuredLufs))
          .replace('{to}', fmt(result.outputLufs)),
        note: result.missedTarget ? t.player.exportPeakLimited : undefined,
      });
    } catch (err) {
      setMessage({
        ok: false,
        text: `${t.player.exportError}${err instanceof Error ? ` (${err.message})` : ''}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubtitles = () => {
    setMessage(null);
    try {
      const result = exportSubtitles(take, options);
      if (result.count === 0) {
        setMessage({ ok: false, text: t.player.exportSrtEmpty });
        return;
      }
      // The BOM helps Windows tools read Arabic UTF-8 correctly.
      downloadText(result.fileName, `\ufeff${result.text}`, 'application/x-subrip');
      setMessage({
        ok: true,
        text: t.player.exportSrtDone.replace('{file}', result.fileName).replace('{count}', String(result.count)),
        note: t.player.exportSrtHint,
      });
    } catch (err) {
      setMessage({
        ok: false,
        text: `${t.player.exportError}${err instanceof Error ? ` (${err.message})` : ''}`,
      });
    }
  };

  const formats: { id: ExportFormat; label: string; desc: string }[] = [
    { id: 'mp3', label: 'MP3', desc: t.player.exportMp3Desc },
    { id: 'wav', label: 'WAV', desc: t.player.exportWavDesc },
  ];
  const loudnessOptions: { id: LoudnessPreset; label: string }[] = [
    { id: 'podcast', label: t.player.exportPodcast },
    { id: 'youtube', label: t.player.exportYoutube },
    { id: 'original', label: t.player.exportOriginal },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-dialog-title"
        className="w-full max-w-md rounded-xl border border-white/10 bg-[#151922] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="export-dialog-title" className="text-base font-semibold text-slate-50">
              {t.player.exportTitle}
            </h2>
            <p dir="auto" className="mt-0.5 truncate text-xs text-slate-400">
              {take.title}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.player.exportCancel}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-white/5 hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <fieldset className="mt-5">
          <legend className="text-xs font-semibold text-slate-300">{t.player.exportFormat}</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {formats.map((f) => (
              <label
                key={f.id}
                className={`cursor-pointer rounded-lg border px-3 py-2.5 transition-colors ${
                  options.format === f.id
                    ? 'border-amber-500/60 bg-amber-500/10'
                    : 'border-white/10 bg-[#0D1016] hover:border-white/20'
                }`}
              >
                <input
                  type="radio"
                  name="export-format"
                  value={f.id}
                  checked={options.format === f.id}
                  onChange={() => update({ format: f.id })}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold text-slate-100">{f.label}</span>
                <span className="mt-0.5 block text-[11px] text-slate-400">{f.desc}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="text-xs font-semibold text-slate-300">{t.player.exportLoudness}</legend>
          <div className="mt-2 space-y-1.5">
            {loudnessOptions.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                <input
                  type="radio"
                  name="export-loudness"
                  value={o.id}
                  checked={options.loudness === o.id}
                  onChange={() => update({ loudness: o.id })}
                  className="h-4 w-4 accent-amber-500"
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={options.trim}
            onChange={(e) => update({ trim: e.target.checked })}
            className="h-4 w-4 accent-amber-500"
          />
          <span>{t.player.exportTrim}</span>
        </label>

        {message && (
          <div role="status" className="mt-4 space-y-1">
            <p dir="auto" className={`text-xs ${message.ok ? 'text-emerald-300' : 'text-red-300'}`}>
              {message.text}
            </p>
            {message.note && <p className="text-xs text-amber-200/90">{message.note}</p>}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleSubtitles}
            disabled={busy}
            title={t.player.exportSrtHint}
            className="me-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-sm font-medium text-slate-300 hover:text-slate-100 disabled:opacity-60"
          >
            <Captions className="h-4 w-4" aria-hidden="true" />
            <span>{t.player.exportSrt}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg border border-white/10 px-3.5 text-sm font-medium text-slate-300 hover:text-slate-100"
          >
            {t.player.exportCancel}
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={busy}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{busy ? t.player.exporting : t.player.exportButton}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
