import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Languages, Mic, RotateCcw } from 'lucide-react';
import { DialectRulesView } from './components/DialectRulesView';
import { errorRecovery, localizeTtsError, requestSpeech, type ErrorRecovery } from './utils/ttsClient';
import { KhartoumConvert } from './components/KhartoumConvert';
import { ExportDialog } from './components/ExportDialog';
import { ProjectView } from './components/ProjectView';
import { LexiconView } from './components/LexiconView';
import { MasterAudioDock } from './components/MasterAudioDock';
import { StudioSidebar } from './components/StudioSidebar';
import { TakesHistoryView } from './components/TakesHistoryView';
import { TopBar, type StudioTab } from './components/TopBar';
import {
  AUDIO_CUE_TAGS,
  DEFAULT_SCRIPT,
  DEFAULT_SETTINGS,
  SAMPLE_SCRIPTS,
  analyzeScriptForStudio,
  dialogueSpeakers,
  DEFAULT_VOICE_PROFILE_VERSION,
  migrateVoiceProfile,
  sanitizeDialectRules,
  parseDialogue,
  voiceForSpeaker,
  MAX_DIALOGUE_SPEAKERS,
  type LexiconEntry,
  type SavedTake,
  type StudioSettings,
} from './utils/dialectEngine';
import {
  TRANSLATIONS,
  getTextDirection,
  type AppLanguage,
} from './utils/i18n';
import {
  MAX_STORED_TAKES,
  deleteTake as deleteStoredTake,
  loadTakes,
  saveTake,
} from './utils/takeStore';

const STORAGE_SCRIPT_KEY = 'jamal_voice_studio_script_v1';
const STORAGE_SETTINGS_KEY = 'jamal_voice_studio_settings_v1';
const STORAGE_LANG_KEY = 'jamal_voice_studio_lang_v1';
const STUDIO_MIC_IMAGE = '/src/assets/images/studio_condenser_mic_1796737973645.jpg';

function loadSavedScript(): string {
  try {
    const saved = localStorage.getItem(STORAGE_SCRIPT_KEY);
    return saved !== null && saved.trim().length > 0 ? saved : DEFAULT_SCRIPT;
  } catch {
    return DEFAULT_SCRIPT;
  }
}

const STORAGE_PROFILE_VERSION_KEY = 'jamal_voice_studio_voice_profile_version';

function loadSavedSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<StudioSettings>;
    // When the studio's main voice changes, saved settings adopt it once;
    // the lexicon, dialect rules and later choices are kept.
    const profileVersion = Number(localStorage.getItem(STORAGE_PROFILE_VERSION_KEY) ?? '1');
    const migrated = migrateVoiceProfile(parsed, profileVersion);
    localStorage.setItem(STORAGE_PROFILE_VERSION_KEY, String(DEFAULT_VOICE_PROFILE_VERSION));
    return {
      ...DEFAULT_SETTINGS,
      ...migrated,
      lexicon: Array.isArray(parsed.lexicon)
        ? parsed.lexicon
        : DEFAULT_SETTINGS.lexicon,
      dialectRules: sanitizeDialectRules(parsed.dialectRules),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSavedLang(): AppLanguage {
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    // Arabic is the default for this Sudanese-first studio.
    return saved === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export default function App() {
  const [lang, setLang] = useState<AppLanguage>(loadSavedLang);
  const [activeTab, setActiveTab] = useState<StudioTab>('studio');
  const [script, setScript] = useState<string>(loadSavedScript);
  const [settings, setSettings] = useState<StudioSettings>(loadSavedSettings);
  const [takes, setTakes] = useState<SavedTake[]>([]);
  const [activeTakeId, setActiveTakeId] = useState<string | null>(null);
  const [storageFailed, setStorageFailed] = useState(false);
  const [exportingTake, setExportingTake] = useState<SavedTake | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [errorAction, setErrorAction] = useState<ErrorRecovery>('retry');
  const [showDirectorInspector, setShowDirectorInspector] = useState(false);
  const [micImageFailed, setMicImageFailed] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const t = TRANSLATIONS[lang];
  const dir = getTextDirection(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
    } catch {
      // Ignore storage quota errors
    }
  }, [lang, dir]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCRIPT_KEY, script);
    } catch {
      // Ignore storage quota errors
    }
  }, [script]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    let cancelled = false;
    loadTakes()
      .then((stored) => {
        if (cancelled) return;
        // Keep any take generated while loading, then add the stored ones.
        setTakes((prev) => {
          const ids = new Set(prev.map((item) => item.id));
          return [...prev, ...stored.filter((item) => !ids.has(item.id))];
        });
        setActiveTakeId((prev) => prev ?? stored[0]?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) setStorageFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const analysis = useMemo(
    () => analyzeScriptForStudio(script, settings),
    [script, settings]
  );

  const activeTake = useMemo(
    () => takes.find((item) => item.id === activeTakeId) ?? null,
    [takes, activeTakeId]
  );

  const insertCueAtCursor = (cueTag: string) => {
    const el = textareaRef.current;
    if (!el) {
      setScript((prev) => `${prev.trimEnd()} ${cueTag} `);
      return;
    }

    const start = el.selectionStart ?? script.length;
    const end = el.selectionEnd ?? script.length;
    const before = script.slice(0, start);
    const after = script.slice(end);
    const needsSpaceBefore = before.length > 0 && !/\s$/.test(before);
    const needsSpaceAfter = after.length > 0 && !/^\s/.test(after);
    const insertion = `${needsSpaceBefore ? ' ' : ''}${cueTag}${needsSpaceAfter ? ' ' : ''}`;
    const nextScript = `${before}${insertion}${after}`;

    setScript(nextScript);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + insertion.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const speakers = useMemo(
    () => (settings.dialogueMode ? dialogueSpeakers(parseDialogue(script)) : []),
    [script, settings.dialogueMode]
  );
  const dialogueProblem = !settings.dialogueMode
    ? null
    : speakers.length === 0
      ? t.editor.noSpeakers
      : speakers.length > MAX_DIALOGUE_SPEAKERS
        ? t.editor.tooManySpeakers.replace('{count}', String(speakers.length))
        : null;

  const handleGenerate = () => runGeneration(settings);

  /** Moves to the Fast model (its own daily quota) and generates again. */
  const handleSwitchToFast = () => {
    const next: StudioSettings = { ...settings, model: 'gemini-3.8-flash-lite-tts' };
    setSettings(next);
    void runGeneration(next);
  };

  const runGeneration = async (settings: StudioSettings) => {
    if (!script.trim() || isGenerating) return;
    if (dialogueProblem) {
      setGenerationError(dialogueProblem);
      setErrorAction('retry');
      return;
    }

    setActiveTab('studio');
    setIsGenerating(true);
    setGenerationError(null);

    try {
      const payload = await requestSpeech(script, settings);

      const newTake: SavedTake = {
        id: `take-${Date.now()}`,
        title: script.trim().slice(0, 42),
        script: script.trim(),
        preparedText: payload.preparedText || analysis.preparedText,
        voiceName: payload.voiceName || settings.voiceName,
        model: payload.model || settings.model,
        dialect: settings.dialect,
        persona: settings.persona,
        durationSeconds: payload.durationSeconds ?? analysis.estimatedSeconds,
        peaks: payload.peaks ?? Array.from({ length: 56 }, () => 0.35),
        audioBase64: payload.audioBase64,
        mimeType: payload.mimeType || 'audio/wav',
        createdAt: new Date().toISOString(),
        dialogue: settings.dialogueMode || undefined,
      };

      addTake(newTake);
    } catch (err: unknown) {
      setGenerationError(localizeTtsError(err, t, settings.model));
      setErrorAction(errorRecovery(err, settings.model));
    } finally {
      setIsGenerating(false);
    }
  };

  /** Adds a take to history, makes it the active one, and persists it. */
  const addTake = (newTake: SavedTake) => {
    setTakes((prev) => [newTake, ...prev].slice(0, MAX_STORED_TAKES));
    setActiveTakeId(newTake.id);
    saveTake(newTake)
      .then((removed) => {
        setStorageFailed(false);
        if (removed.length > 0) {
          setTakes((prev) => prev.filter((item) => !removed.includes(item.id)));
        }
      })
      .catch(() => setStorageFailed(true));
  };

  const handleLexiconChange = (nextLexicon: LexiconEntry[]) => {
    setSettings((prev) => ({ ...prev, lexicon: nextLexicon }));
  };

  const handleLoadScriptInStudio = (nextScript: string) => {
    setScript(nextScript);
    setActiveTab('studio');
  };

  const handleLoadTake = (take: SavedTake) => {
    setScript(take.script);
    setActiveTakeId(take.id);
    setGenerationError(null);
    setActiveTab('studio');
  };

  const handleDeleteTake = (id: string) => {
    setTakes((prev) => prev.filter((item) => item.id !== id));
    deleteStoredTake(id).catch(() => setStorageFailed(true));
    if (activeTakeId === id) {
      setActiveTakeId(null);
    }
  };

  const matchCount = analysis.lexiconMatches.length;

  return (
    <div
      dir={dir}
      className={`min-h-screen bg-[#0B0D11] text-slate-100 ${
        lang === 'ar' ? 'font-arabic' : ''
      }`}
    >
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onGenerate={handleGenerate}
        isGenerating={isGenerating}
        canGenerate={script.trim().length > 0}
        takesCount={takes.length}
        lexiconCount={settings.lexicon.filter((l) => l.enabled).length}
        t={t}
      />

      <main className="mx-auto max-w-[1440px] px-4 pt-5 pb-32 sm:px-6 lg:px-8">
        {/* Workspace Toolbar: Bilingual Interface Language Switcher */}
        <div className="mb-5 flex items-center justify-end">
          <div
            role="group"
            aria-label={t.languageLabel}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#151922] p-1"
          >
            <Languages
              className="mx-1.5 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => setLang('en')}
              aria-pressed={lang === 'en'}
              className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                lang === 'en'
                  ? 'bg-[#222836] text-amber-400'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.switchToEnglish}
            </button>
            <button
              type="button"
              onClick={() => setLang('ar')}
              aria-pressed={lang === 'ar'}
              className={`min-h-[30px] rounded-md px-2.5 py-1 font-arabic text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                lang === 'ar'
                  ? 'bg-[#222836] text-amber-400'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {t.switchToArabic}
            </button>
          </div>
        </div>

        {storageFailed && (
          <p
            role="status"
            className="mb-4 rounded-lg border border-amber-500/30 bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-100"
          >
            {t.takes.storageWarning}
          </p>
        )}

        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Primary Studio Script Canvas */}
            <div className="space-y-6 lg:col-span-8">
              {/* Studio Talent & Acoustic Header Strip */}
              <section className="flex flex-col gap-4 rounded-xl border border-white/10 bg-[#151922] p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-amber-500/25 bg-[#0B0D11]">
                    {!micImageFailed ? (
                      <img
                        src={STUDIO_MIC_IMAGE}
                        alt="Condenser microphone inside Jamal Voice Studio acoustic booth"
                        referrerPolicy="no-referrer"
                        onError={() => setMicImageFailed(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#101319] text-amber-400">
                        <Mic className="h-6 w-6" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                  <div>
                    <h1 className="text-xl font-bold tracking-tight text-slate-50 text-balance">
                      {t.booth.title}
                    </h1>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                      <span>{t.booth.subtitleKhartoum}</span>
                      <span aria-hidden="true" className="hidden sm:inline">
                        ·
                      </span>
                      <span>{t.booth.subtitleCondenser}</span>
                      <span aria-hidden="true" className="hidden sm:inline">
                        ·
                      </span>
                      <span className="text-amber-400/90">
                        {matchCount}{' '}
                        {matchCount === 1
                          ? t.booth.lexiconMatchSingular
                          : t.booth.lexiconMatchPlural}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setScript(DEFAULT_SCRIPT)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-lg border border-white/10 bg-[#0D1016] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-500/40 hover:text-amber-300 sm:self-center whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.actions.resetDefaultScript}</span>
                </button>
              </section>

              {/* Script Editor & Cue Insertion Bar */}
              <section className="rounded-xl border border-white/10 bg-[#151922] p-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div>
                    <label
                      htmlFor="studio-script-editor"
                      className="text-sm font-semibold text-slate-50"
                    >
                      {t.editor.label}
                    </label>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {t.editor.helper}
                    </p>
                  </div>

                  {/* Sample Script Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SAMPLE_SCRIPTS.map((sample) => {
                      const isCurrent = script.trim() === sample.script.trim();
                      return (
                        <button
                          key={sample.id}
                          type="button"
                          onClick={() => {
                            setScript(sample.script);
                            if (sample.dialogue && !settings.dialogueMode) {
                              setSettings({ ...settings, dialogueMode: true });
                            }
                          }}
                          className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            isCurrent
                              ? 'bg-amber-500 text-slate-950 font-semibold'
                              : 'border border-white/5 bg-[#0D1016] text-slate-300 hover:border-white/15 hover:text-slate-100'
                          }`}
                        >
                          {t.samples[sample.id] ?? sample.title}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Cue Insertion Toolbar */}
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-400">
                    {t.editor.insertCue}
                  </span>
                  {AUDIO_CUE_TAGS.map((cue) => {
                    const localizedCue = t.cues[cue.tag];
                    return (
                      <button
                        key={cue.tag}
                        type="button"
                        onClick={() => insertCueAtCursor(cue.tag)}
                        title={localizedCue?.effect ?? cue.effect}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/10 bg-[#0D1016] px-2.5 py-1 text-xs text-slate-200 transition-colors hover:border-amber-500/40 hover:bg-[#1A202C] whitespace-nowrap shrink-0"
                      >
                        <span
                          dir="rtl"
                          className="font-arabic font-semibold text-amber-400"
                        >
                          {cue.tag}
                        </span>
                        <span className="text-slate-400">
                          {localizedCue?.label ?? cue.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <textarea
                  ref={textareaRef}
                  id="studio-script-editor"
                  dir="auto"
                  rows={6}
                  value={script}
                  onChange={(e) => setScript(e.target.value)}
                  placeholder={t.editor.placeholder}
                  className="mt-3.5 w-full resize-y rounded-lg border border-white/10 bg-[#0B0D11] p-4 font-arabic text-lg leading-relaxed text-slate-50 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
                />

                <KhartoumConvert text={script} onApply={setScript} t={t} />

                {settings.dialogueMode && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-slate-400">
                      {t.editor.speakersLabel}
                    </span>
                    {speakers.slice(0, MAX_DIALOGUE_SPEAKERS).map((name) => (
                      <span
                        key={name}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0D1016] px-2.5 py-1 text-slate-200"
                      >
                        <span className="font-semibold">{name}</span>
                        <span aria-hidden="true" className="text-slate-500">→</span>
                        <span className="text-amber-400">
                          {voiceForSpeaker(name, speakers, settings)}
                        </span>
                      </span>
                    ))}
                    {dialogueProblem && (
                      <span role="status" className="text-rose-300">
                        {dialogueProblem}
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
                  <div className="flex flex-wrap items-center gap-2 font-mono-tabular">
                    <span>
                      {analysis.wordCount} {t.editor.words}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span dir="ltr">
                      {analysis.charCount} / 3500 {t.editor.chars}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-400/90">
                      {t.editor.runtimePrefix}
                      {analysis.estimatedSeconds}
                      {t.editor.runtimeUnit}
                    </span>
                  </div>

                  <button
                    type="button"
                    aria-expanded={showDirectorInspector}
                    onClick={() => setShowDirectorInspector((v) => !v)}
                    className="inline-flex items-center gap-1 font-medium text-slate-300 hover:text-amber-300 whitespace-nowrap shrink-0"
                  >
                    <span>
                      {showDirectorInspector
                        ? t.editor.hidePreview
                        : t.editor.inspectPreview}
                    </span>
                    {showDirectorInspector ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Expandable Phonetic Director Inspector */}
                {showDirectorInspector && (
                  <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-300">
                        {t.editor.normalizedLabel}
                      </p>
                      <p
                        dir="auto"
                        className="mt-1.5 rounded-lg border border-white/10 bg-[#0B0D11] p-3 font-arabic text-sm leading-relaxed text-slate-100"
                      >
                        {analysis.preparedText || '—'}
                      </p>
                    </div>

                    {analysis.phoneticNotes.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold text-slate-300">
                          {t.editor.detectedRulesLabel}
                        </p>
                        <div className="mt-1.5 divide-y divide-white/5 rounded-lg border border-white/10 bg-[#0D1016]">
                          {analysis.phoneticNotes.map((note, idx) => (
                            <div
                              key={`${note.term}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <span
                                dir="auto"
                                className="font-arabic font-semibold text-amber-300"
                              >
                                {note.term}
                              </span>
                              <span dir="ltr" className="font-mono text-slate-400">
                                {note.rule} — {note.guidance}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Voice & Dialect Direction Console */}
            <div className="lg:col-span-4">
              <StudioSidebar
                settings={settings}
                onChange={setSettings}
                t={t}
              />
            </div>
          </div>
        )}

        {activeTab === 'project' && (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <ProjectView settings={settings} onTakeCreated={addTake} t={t} />
            </div>
            <div className="lg:col-span-4">
              <StudioSidebar settings={settings} onChange={setSettings} t={t} />
            </div>
          </div>
        )}

        {activeTab === 'rules' && (
          <DialectRulesView
            onLoadExample={handleLoadScriptInStudio}
            rules={settings.dialectRules}
            onRulesChange={(dialectRules) => setSettings((prev) => ({ ...prev, dialectRules }))}
            t={t}
          />
        )}

        {activeTab === 'lexicon' && (
          <LexiconView
            entries={settings.lexicon}
            onChange={handleLexiconChange}
            onTestPhrase={handleLoadScriptInStudio}
            t={t}
          />
        )}

        {activeTab === 'takes' && (
          <TakesHistoryView
            takes={takes}
            onLoadTake={handleLoadTake}
            onDeleteTake={handleDeleteTake}
            onExportTake={setExportingTake}
            onGoToStudio={() => setActiveTab('studio')}
            t={t}
            lang={lang}
          />
        )}
      </main>

      {/* Persistent Bottom Master Transport Dock */}
      <MasterAudioDock
        take={activeTake}
        isGenerating={isGenerating}
        error={generationError}
        onRetry={handleGenerate}
        errorAction={errorAction}
        onSwitchToFast={handleSwitchToFast}
        onDismissError={() => setGenerationError(null)}
        onExport={setExportingTake}
        estimatedSeconds={analysis.estimatedSeconds}
        t={t}
      />

      {exportingTake && (
        <ExportDialog take={exportingTake} onClose={() => setExportingTake(null)} t={t} />
      )}
    </div>
  );
}
