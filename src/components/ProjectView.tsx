import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Layers, Loader2, Play, RefreshCw, Square, Clock } from 'lucide-react';
import {
  analyzeScriptForStudio,
  MAX_DIALOGUE_SPEAKERS,
  dialogueSpeakers,
  formatTimecode,
  matchDialectRules,
  parseDialogue,
  type SavedTake,
  type StudioSettings,
} from '../utils/dialectEngine';
import type { Translations } from '../utils/i18n';
import { KhartoumConvert } from './KhartoumConvert';
import { joinSegments } from '../utils/projectJoin';
import { MAX_PROJECT_CHARS, hashKey, splitScript, type ScriptSegment } from '../utils/segmenter';
import {
  getSegmentAudio,
  pruneSegmentAudio,
  putSegmentAudio,
  type SegmentAudio,
} from '../utils/takeStore';
import { TtsError, isDailyLimitError, localizeTtsError, requestSpeech } from '../utils/ttsClient';

const STORAGE_PROJECT_KEY = 'jamal_voice_studio_project_v1';
const MAX_ATTEMPTS = 6;
const DEFAULT_WAIT_SECONDS = 20;

type SegmentStatus =
  | { state: 'generating' }
  | { state: 'waiting'; until: number }
  | { state: 'error'; message: string };

interface ProjectViewProps {
  settings: StudioSettings;
  onTakeCreated: (take: SavedTake) => void;
  t: Translations;
}

function loadProjectText(): string {
  try {
    return localStorage.getItem(STORAGE_PROJECT_KEY) ?? '';
  } catch {
    return '';
  }
}

/** Audio depends on the text and every setting that shapes the prompt. */
function segmentKey(text: string, settings: StudioSettings, speakerOrder: string[]): string {
  const lexicon = settings.lexicon
    .filter((l) => l.enabled)
    .map((l) => [l.source, l.pronunciation]);
  const rules =
    settings.dialect === 'msa-standard'
      ? []
      : matchDialectRules(text, settings.dialectRules).map((r) => [r.word, r.kind, r.guidance]);
  return hashKey(
    JSON.stringify([
      text,
      settings.voiceName,
      settings.model,
      settings.dialect,
      settings.persona,
      settings.pacing,
      settings.energy,
      settings.strictVerbatim,
      settings.naturalFillers,
      settings.colloquialNumbers,
      lexicon,
      // Only the rules this segment uses, so editing others keeps its audio.
      ...(rules.length ? [rules] : []),
      // Only dialogue projects add these, so single-voice audio stays cached.
      ...(settings.dialogueMode ? ['dialogue', settings.secondVoiceName, speakerOrder] : []),
    ])
  );
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const id = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(id);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

export function ProjectView({ settings, onTakeCreated, t }: ProjectViewProps) {
  const [text, setText] = useState<string>(loadProjectText);
  const [audio, setAudio] = useState<Record<string, SegmentAudio>>({});
  const [status, setStatus] = useState<Record<string, SegmentStatus>>({});
  const [running, setRunning] = useState(false);
  const [joining, setJoining] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef(audio);
  audioRef.current = audio;
  const playerRef = useRef<HTMLAudioElement | null>(null);

  const tooLong = text.length > MAX_PROJECT_CHARS;
  const dialogue = settings.dialogueMode;
  const segments = useMemo(
    () => (tooLong ? [] : splitScript(text, undefined, { dialogue })),
    [text, tooLong, dialogue]
  );
  // Voices follow the order speakers appear in the whole project, not per segment.
  const speakerOrder = useMemo(
    () => (dialogue ? dialogueSpeakers(parseDialogue(text)) : []),
    [text, dialogue]
  );
  const keyed = useMemo(
    () => segments.map((seg) => ({ seg, key: segmentKey(seg.text, settings, speakerOrder) })),
    [segments, settings, speakerOrder]
  );
  const keysSignature = keyed.map((k) => k.key).join('|');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROJECT_KEY, text);
    } catch {
      // Ignore quota errors.
    }
  }, [text]);

  // Load audio already generated for these exact segments (survives reloads and edits).
  useEffect(() => {
    let cancelled = false;
    const missing = keyed.filter(({ key }) => !audioRef.current[key]);
    if (missing.length === 0) return;
    Promise.all(missing.map(({ key }) => getSegmentAudio(key).catch(() => undefined))).then((found) => {
      if (cancelled) return;
      const next: Record<string, SegmentAudio> = {};
      found.forEach((rec) => {
        if (rec) next[rec.key] = rec;
      });
      if (Object.keys(next).length) setAudio((prev) => ({ ...prev, ...next }));
    });
    return () => {
      cancelled = true;
    };
  }, [keysSignature]);

  // Re-render every second while a countdown is visible.
  const hasWaiting = Object.values(status).some((s) => s.state === 'waiting');
  useEffect(() => {
    if (!hasWaiting) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [hasWaiting]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const setSegStatus = (key: string, value: SegmentStatus | null) =>
    setStatus((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });

  /** Generates one segment, waiting out quota errors. Returns false if the whole run should stop. */
  const generateSegment = useCallback(
    async (seg: ScriptSegment, key: string, signal: AbortSignal): Promise<boolean> => {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        setSegStatus(key, { state: 'generating' });
        try {
          const res = await requestSpeech(seg.text, settings, signal, dialogue ? speakerOrder : undefined);
          const record: SegmentAudio = {
            key,
            audioBase64: res.audioBase64,
            mimeType: res.mimeType || 'audio/wav',
            durationSeconds: res.durationSeconds ?? 0,
            createdAt: new Date().toISOString(),
          };
          setAudio((prev) => ({ ...prev, [key]: record }));
          setSegStatus(key, null);
          putSegmentAudio(record).catch(() => undefined);
          return true;
        } catch (err) {
          if (isAbort(err)) throw err;
          if (isDailyLimitError(err)) {
            const message = localizeTtsError(err, t, settings.model);
            setSegStatus(key, { state: 'error', message });
            setNotice({ ok: false, text: (err as TtsError).code === 'UPSTREAM_DAILY_LIMIT' ? message : t.project.dailyStop });
            return false;
          }
          if (err instanceof TtsError && err.isRetryable && attempt < MAX_ATTEMPTS) {
            const wait = (err.retryAfterSeconds ?? DEFAULT_WAIT_SECONDS) + 1;
            setSegStatus(key, { state: 'waiting', until: Date.now() + wait * 1000 });
            await sleep(wait * 1000, signal);
            continue;
          }
          setSegStatus(key, { state: 'error', message: localizeTtsError(err, t, settings.model) });
          return true; // Move on to the next segment.
        }
      }
      return true;
    },
    [settings, t, dialogue, speakerOrder]
  );

  const run = async (targets: { seg: ScriptSegment; key: string }[]) => {
    if (running || targets.length === 0) return;
    if (dialogue && (speakerOrder.length === 0 || speakerOrder.length > MAX_DIALOGUE_SPEAKERS)) {
      setNotice({
        ok: false,
        text:
          speakerOrder.length === 0
            ? t.editor.noSpeakers
            : t.editor.tooManySpeakers.replace('{count}', String(speakerOrder.length)),
      });
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setNotice(null);
    try {
      for (const { seg, key } of targets) {
        if (controller.signal.aborted) break;
        const keepGoing = await generateSegment(seg, key, controller.signal);
        if (!keepGoing) break;
      }
    } catch (err) {
      if (!isAbort(err)) setNotice({ ok: false, text: localizeTtsError(err, t) });
    } finally {
      setStatus((prev) => {
        // Clear "generating/waiting" left behind by a stop.
        const next: Record<string, SegmentStatus> = {};
        for (const [k, v] of Object.entries(prev)) if (v.state === 'error') next[k] = v;
        return next;
      });
      setRunning(false);
      abortRef.current = null;
      pruneSegmentAudio(new Set(keyed.map((k) => k.key))).catch(() => undefined);
    }
  };

  const generateMissing = () => run(keyed.filter(({ key }) => !audioRef.current[key]));
  const regenerate = (seg: ScriptSegment, key: string) => run([{ seg, key }]);
  const stop = () => abortRef.current?.abort();

  const togglePlay = (key: string) => {
    const player = playerRef.current;
    if (!player) return;
    if (playingKey === key) {
      player.pause();
      setPlayingKey(null);
      return;
    }
    const rec = audio[key];
    if (!rec) return;
    player.src = `data:${rec.mimeType};base64,${rec.audioBase64}`;
    player.play().then(
      () => setPlayingKey(key),
      () => setPlayingKey(null)
    );
  };

  const readyCount = keyed.filter(({ key }) => audio[key]).length;
  const allReady = keyed.length > 0 && readyCount === keyed.length;
  const estimatedMinutes = useMemo(() => {
    const secs = segments.reduce((n, s) => n + analyzeScriptForStudio(s.text, settings).estimatedSeconds, 0);
    return Math.max(1, Math.round(secs / 60));
  }, [segments, settings]);

  const handleJoin = async () => {
    if (!allReady || joining) return;
    setJoining(true);
    setNotice(null);
    try {
      // Let the "joining" state paint before the CPU-heavy work.
      await new Promise((r) => setTimeout(r, 30));
      const joined = joinSegments(
        keyed.map(({ seg, key }) => ({
          audioBase64: audio[key].audioBase64,
          paragraphStart: seg.paragraphStart,
          text: seg.text,
        }))
      );
      const firstLine = text.trim().replace(/\s+/g, ' ').slice(0, 36);
      const take: SavedTake = {
        id: `take-${Date.now()}`,
        title: `${t.project.takeTitlePrefix}: ${firstLine}`,
        script: text.trim(),
        preparedText: '',
        voiceName: settings.voiceName,
        model: settings.model,
        dialect: settings.dialect,
        persona: settings.persona,
        durationSeconds: joined.durationSeconds,
        peaks: joined.peaks,
        audioBase64: joined.audioBase64,
        mimeType: 'audio/wav',
        createdAt: new Date().toISOString(),
        dialogue: dialogue || undefined,
        regions: joined.regions,
      };
      onTakeCreated(take);
      setNotice({
        ok: true,
        text: t.project.joined
          .replace('{count}', String(keyed.length))
          .replace('{duration}', formatTimecode(joined.durationSeconds)),
      });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setJoining(false);
    }
  };

  const statusChip = (key: string) => {
    const s = status[key];
    if (s?.state === 'generating')
      return (
        <span className="inline-flex items-center gap-1 text-amber-300">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          {t.project.statusGenerating}
        </span>
      );
    if (s?.state === 'waiting') {
      const secs = Math.max(0, Math.ceil((s.until - Date.now()) / 1000));
      return (
        <span className="inline-flex items-center gap-1 text-sky-300">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {t.project.statusWaiting.replace('{seconds}', String(secs))}
        </span>
      );
    }
    if (s?.state === 'error')
      return (
        <span className="inline-flex items-center gap-1 text-red-300" title={s.message}>
          <AlertCircle className="h-3 w-3" aria-hidden="true" />
          {t.project.statusError}
        </span>
      );
    if (audio[key])
      return (
        <span className="inline-flex items-center gap-1 text-emerald-300">
          <Check className="h-3 w-3" aria-hidden="true" />
          {t.project.statusReady}
        </span>
      );
    return <span className="text-slate-500">{t.project.statusPending}</span>;
  };

  return (
    <div className="space-y-6">
      <audio ref={playerRef} onEnded={() => setPlayingKey(null)} onPause={() => setPlayingKey(null)} className="hidden" />

      <section className="rounded-xl border border-white/10 bg-[#151922] p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <Layers className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-slate-50">{t.project.title}</h1>
            <p className="mt-1 text-sm text-slate-400">{t.project.subtitle}</p>
          </div>
        </div>

        <label htmlFor="project-editor" className="mt-5 block text-sm font-semibold text-slate-50">
          {t.project.editorLabel}
        </label>
        <p className="mt-0.5 text-xs text-slate-400">{t.project.editorHint}</p>
        <textarea
          id="project-editor"
          dir="auto"
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t.project.placeholder}
          className="mt-3 w-full resize-y rounded-lg border border-white/10 bg-[#0B0D11] p-4 font-arabic text-base leading-relaxed text-slate-50 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
        />

        <KhartoumConvert text={text} onApply={setText} t={t} />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs text-slate-400">
            <span>
              {keyed.length} {t.project.statsSegments}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300/90">
              {readyCount} {t.project.statsReady}
            </span>
            <span aria-hidden="true">·</span>
            <span className={tooLong ? 'text-red-300' : ''} dir="ltr">
              {text.length.toLocaleString()} / {MAX_PROJECT_CHARS.toLocaleString()}
            </span>
            <span>{t.project.statsChars}</span>
            {keyed.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400/90">
                  {t.project.statsRuntime.replace('{minutes}', String(estimatedMinutes))}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={stop}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-900/40 px-3.5 text-sm font-semibold text-red-100 hover:bg-red-900/60"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {t.project.stop}
              </button>
            ) : (
              <button
                type="button"
                onClick={generateMissing}
                disabled={keyed.length === 0 || allReady}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t.project.generateAll}
              </button>
            )}
            <button
              type="button"
              onClick={handleJoin}
              disabled={!allReady || running || joining}
              title={allReady ? undefined : t.project.joinHint}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0D1016] px-3.5 text-sm font-semibold text-slate-100 hover:border-amber-500/40 disabled:opacity-40"
            >
              {joining ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Layers className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              {joining ? t.project.joining : t.project.join}
            </button>
          </div>
        </div>

        {tooLong && (
          <p role="alert" className="mt-3 text-xs text-red-300">
            {t.project.tooLong.replace('{max}', MAX_PROJECT_CHARS.toLocaleString())}
          </p>
        )}
        {notice && (
          <p role="status" className={`mt-3 text-xs ${notice.ok ? 'text-emerald-300' : 'text-red-300'}`}>
            {notice.text}
          </p>
        )}
        <p className="mt-3 text-[11px] text-slate-500">{t.project.quotaNote}</p>
      </section>

      <section className="overflow-hidden rounded-xl border border-white/10 bg-[#151922]">
        {keyed.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-400">{t.project.empty}</p>
        ) : (
          <ol className="divide-y divide-white/5">
            {keyed.map(({ seg, key }) => {
              const rec = audio[key];
              const busy = status[key]?.state === 'generating' || status[key]?.state === 'waiting';
              return (
                <li
                  key={`${seg.index}-${key}`}
                  className={`flex items-start gap-3 px-4 py-3 ${seg.paragraphStart && seg.index > 0 ? 'border-t border-white/10' : ''}`}
                >
                  <span className="mt-0.5 w-7 shrink-0 text-center font-mono-tabular text-xs text-slate-500">
                    {seg.index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="line-clamp-2 font-arabic text-sm leading-relaxed text-slate-200">
                      {seg.text}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                      {statusChip(key)}
                      {rec && rec.durationSeconds > 0 && (
                        <span className="font-mono-tabular text-slate-500" dir="ltr">
                          {formatTimecode(rec.durationSeconds)}
                        </span>
                      )}
                      <span className="font-mono-tabular text-slate-600" dir="ltr">
                        {seg.text.length} ch
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => togglePlay(key)}
                      disabled={!rec}
                      aria-label={`${playingKey === key ? t.project.stopPlay : t.project.play} ${seg.index + 1}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#0D1016] text-amber-400 hover:border-amber-500/40 disabled:opacity-30"
                    >
                      {playingKey === key ? (
                        <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => regenerate(seg, key)}
                      disabled={running || busy}
                      aria-label={`${t.project.regenerate} ${seg.index + 1}`}
                      title={t.project.regenerate}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-white/10 bg-[#0D1016] text-slate-300 hover:border-amber-500/40 hover:text-amber-300 disabled:opacity-30"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
