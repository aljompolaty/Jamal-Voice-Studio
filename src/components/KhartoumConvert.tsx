import { useId, useRef, useState } from 'react';
import { AlertCircle, Languages, Loader2 } from 'lucide-react';
import type { Translations } from '../utils/i18n';
import { localizeTtsError, requestConversion, type ConversionResult } from '../utils/ttsClient';

const MAX_CONVERT_CHARS = 6000;

interface KhartoumConvertProps {
  text: string;
  onApply: (next: string) => void;
  t: Translations;
}

/**
 * "Convert to Khartoum" button plus a review panel: the user sees the
 * original next to the rewrite, can edit the rewrite, and only Apply
 * replaces their script.
 */
export function KhartoumConvert({ text, onApply, t }: KhartoumConvertProps) {
  const [suggestCues, setSuggestCues] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ConversionResult & { source: string }) | null>(null);
  const [draft, setDraft] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const draftId = useId();

  const tooLong = text.length > MAX_CONVERT_CHARS;

  const convert = async () => {
    if (busy || !text.trim()) return;
    if (tooLong) {
      setError(t.convert.tooLong);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    try {
      const res = await requestConversion(text, suggestCues, controller.signal);
      setResult({ ...res, source: text });
      setDraft(res.text);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') setError(localizeTtsError(err, t));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const close = () => {
    setResult(null);
    setDraft('');
  };

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={convert}
          disabled={busy || !text.trim()}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Languages className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {busy ? t.convert.working : t.convert.button}
        </button>
        <label
          className="inline-flex items-center gap-1.5 text-xs text-slate-300"
          title={t.convert.suggestCuesHint}
        >
          <input
            type="checkbox"
            checked={suggestCues}
            onChange={(e) => setSuggestCues(e.target.checked)}
            className="h-3.5 w-3.5 accent-amber-500"
          />
          {t.convert.suggestCues}
        </label>
        {error && (
          <span role="alert" className="inline-flex items-center gap-1 text-xs text-rose-300">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {error}
          </span>
        )}
      </div>

      {result && (
        <section
          aria-label={t.convert.reviewTitle}
          className="mt-3 rounded-lg border border-amber-500/30 bg-[#11151C] p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-50">{t.convert.reviewTitle}</h3>
            {result.model && (
              <span className="font-mono-tabular text-[11px] text-slate-500" dir="ltr">
                {t.convert.modelUsed.replace('{model}', result.model)}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">{t.convert.reviewHint}</p>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div>
              <span className="block text-xs font-semibold text-slate-400">{t.convert.original}</span>
              <div
                dir="auto"
                className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded-md border border-white/5 bg-[#0B0D11] p-3 font-arabic text-sm leading-relaxed text-slate-400"
              >
                {result.source}
              </div>
            </div>
            <div>
              <label
                htmlFor={draftId}
                className="block text-xs font-semibold text-amber-300"
              >
                {t.convert.converted}
              </label>
              <textarea
                id={draftId}
                dir="auto"
                rows={6}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                className="mt-1.5 w-full resize-y rounded-md border border-white/10 bg-[#0B0D11] p-3 font-arabic text-sm leading-relaxed text-slate-50 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {result.missingTags.length > 0 && (
            <p className="mt-2 text-xs text-amber-300">
              {t.convert.missingTags.replace('{tags}', result.missingTags.join(' '))}
            </p>
          )}

          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={close}
              className="min-h-[36px] rounded-md border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-slate-100"
            >
              {t.convert.cancel}
            </button>
            <button
              type="button"
              disabled={!draft.trim()}
              onClick={() => {
                onApply(draft.trim());
                close();
              }}
              className="min-h-[36px] rounded-md bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {t.convert.apply}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
