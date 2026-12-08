import {
  VOICE_TALENTS,
  type DialectMode,
  type EnergyPreset,
  type PacingPreset,
  type PersonaPreset,
  type StudioSettings,
  type TtsModelId,
  type VoiceName,
} from '../utils/dialectEngine';
import type { Translations } from '../utils/i18n';

interface StudioSidebarProps {
  settings: StudioSettings;
  onChange: (next: StudioSettings) => void;
  t: Translations;
}

export function StudioSidebar({ settings, onChange, t }: StudioSidebarProps) {
  const update = <K extends keyof StudioSettings>(key: K, value: StudioSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <aside
      aria-label={t.sidebar.title}
      className="flex flex-col gap-5 rounded-xl border border-white/10 bg-[#151922] p-5"
    >
      <div className="border-b border-white/10 pb-3.5">
        <h2 className="text-sm font-semibold text-slate-50">
          {t.sidebar.title}
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">{t.sidebar.subtitle}</p>
      </div>

      {/* Recording Type */}
      <div>
        <span className="block text-xs font-semibold text-slate-300">
          {t.sidebar.recordingType}
        </span>
        <div
          role="group"
          aria-label={t.sidebar.recordingType}
          className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-white/5 bg-[#0D1016] p-1"
        >
          {(
            [
              { id: false, label: t.sidebar.singleVoice },
              { id: true, label: t.sidebar.dialogue },
            ] as { id: boolean; label: string }[]
          ).map((item) => {
            const active = settings.dialogueMode === item.id;
            return (
              <button
                key={String(item.id)}
                type="button"
                aria-pressed={active}
                onClick={() => update('dialogueMode', item.id)}
                className={`min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1F2533] text-amber-400'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        {settings.dialogueMode && (
          <p className="mt-1.5 text-xs text-slate-400">{t.sidebar.dialogueHint}</p>
        )}
      </div>

      {/* Voice Talent Selection */}
      <div>
        <label
          htmlFor="voice-talent-select"
          className="block text-xs font-semibold text-slate-300"
        >
          {settings.dialogueMode ? t.sidebar.firstVoice : t.sidebar.voiceTalent}
        </label>
        <select
          id="voice-talent-select"
          value={settings.voiceName}
          onChange={(e) => update('voiceName', e.target.value as VoiceName)}
          className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-sm font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
        >
          {VOICE_TALENTS.map((voice) => (
            <option key={voice.id} value={voice.id}>
              {voice.name} — {t.voices[voice.id].register}
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-slate-400">
          {t.voices[settings.voiceName].profile}
        </p>
      </div>

      {settings.dialogueMode && (
        <div>
          <label
            htmlFor="second-voice-select"
            className="block text-xs font-semibold text-slate-300"
          >
            {t.sidebar.secondVoice}
          </label>
          <select
            id="second-voice-select"
            value={settings.secondVoiceName}
            onChange={(e) => update('secondVoiceName', e.target.value as VoiceName)}
            className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-sm font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            {VOICE_TALENTS.map((voice) => (
              <option key={voice.id} value={voice.id}>
                {voice.name} — {t.voices[voice.id].register}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-slate-400">
            {t.voices[settings.secondVoiceName].profile}
          </p>
        </div>
      )}

      {/* Model Engine */}
      <div>
        <span className="block text-xs font-semibold text-slate-300">
          {t.sidebar.speechEngine}
        </span>
        <div
          role="group"
          aria-label={t.sidebar.speechEngine}
          className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-white/5 bg-[#0D1016] p-1"
        >
          {(
            [
              { id: 'gemini-3.8-flash-tts', label: t.sidebar.studioDesign },
              { id: 'gemini-3.8-flash-lite-tts', label: t.sidebar.fastLite },
            ] as { id: TtsModelId; label: string }[]
          ).map((item) => {
            const active = settings.model === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => update('model', item.id)}
                className={`min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1F2533] text-amber-400'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-slate-400">
          {settings.model === 'gemini-3.8-flash-tts'
            ? t.sidebar.studioDesignHint
            : t.sidebar.fastLiteHint}
        </p>
      </div>

      {/* Dialect Profile */}
      <div>
        <label
          htmlFor="dialect-mode-select"
          className="block text-xs font-semibold text-slate-300"
        >
          {t.sidebar.dialectRuleset}
        </label>
        <select
          id="dialect-mode-select"
          value={settings.dialect}
          onChange={(e) => update('dialect', e.target.value as DialectMode)}
          className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-sm font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
        >
          <option value="sudanese-khartoum">
            {t.dialects['sudanese-khartoum']}
          </option>
          <option value="bilingual-mix">{t.dialects['bilingual-mix']}</option>
          <option value="msa-standard">{t.dialects['msa-standard']}</option>
        </select>
      </div>

      {/* Persona */}
      <div>
        <label
          htmlFor="persona-select"
          className="block text-xs font-semibold text-slate-300"
        >
          {t.sidebar.personaStyle}
        </label>
        <select
          id="persona-select"
          value={settings.persona}
          onChange={(e) => update('persona', e.target.value as PersonaPreset)}
          className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-3 py-2 text-sm font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
        >
          <option value="youtuber-tech">{t.personas['youtuber-tech']}</option>
          <option value="podcast-host">{t.personas['podcast-host']}</option>
          <option value="studio-commercial">
            {t.personas['studio-commercial']}
          </option>
          <option value="documentary-warm">
            {t.personas['documentary-warm']}
          </option>
        </select>
      </div>

      {/* Energy & Pacing */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="energy-select"
            className="block text-xs font-semibold text-slate-300"
          >
            {t.sidebar.energy}
          </label>
          <select
            id="energy-select"
            value={settings.energy}
            onChange={(e) => update('energy', e.target.value as EnergyPreset)}
            className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-2.5 py-2 text-xs font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="dynamic">{t.energies.dynamic}</option>
            <option value="conversational">{t.energies.conversational}</option>
            <option value="calm">{t.energies.calm}</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="pacing-select"
            className="block text-xs font-semibold text-slate-300"
          >
            {t.sidebar.pacing}
          </label>
          <select
            id="pacing-select"
            value={settings.pacing}
            onChange={(e) => update('pacing', e.target.value as PacingPreset)}
            className="mt-1.5 w-full min-h-[40px] rounded-lg border border-white/10 bg-[#0D1016] px-2.5 py-2 text-xs font-mono-tabular font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
          >
            <option value="0.9x">{t.pacings['0.9x']}</option>
            <option value="1.0x">{t.pacings['1.0x']}</option>
            <option value="1.15x">{t.pacings['1.15x']}</option>
          </select>
        </div>
      </div>

      {/* Fidelity & Dialect Toggles */}
      <div className="space-y-3.5 border-t border-white/10 pt-4">
        <label className="flex cursor-pointer items-start justify-between gap-3">
          <div>
            <span className="block text-xs font-semibold text-slate-200">
              {t.sidebar.strictVerbatim}
            </span>
            <span className="block text-xs text-slate-400">
              {t.sidebar.strictVerbatimDesc}
            </span>
          </div>
          <input
            type="checkbox"
            checked={settings.strictVerbatim}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange({
                ...settings,
                strictVerbatim: checked,
                naturalFillers: checked ? false : settings.naturalFillers,
              });
            }}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0D1016] accent-amber-500"
          />
        </label>

        <label className="flex cursor-pointer items-start justify-between gap-3">
          <div>
            <span className="block text-xs font-semibold text-slate-200">
              {t.sidebar.colloquialNumbers}
            </span>
            <span className="block text-xs text-slate-400">
              {t.sidebar.colloquialNumbersDesc}
            </span>
          </div>
          <input
            type="checkbox"
            checked={settings.colloquialNumbers}
            onChange={(e) => update('colloquialNumbers', e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0D1016] accent-amber-500"
          />
        </label>

        <label className="flex cursor-pointer items-start justify-between gap-3">
          <div>
            <span className="block text-xs font-semibold text-slate-200">
              {t.sidebar.naturalFillers}
            </span>
            <span className="block text-xs text-slate-400">
              {t.sidebar.naturalFillersDesc}
            </span>
          </div>
          <input
            type="checkbox"
            checked={settings.naturalFillers}
            disabled={settings.strictVerbatim}
            onChange={(e) => update('naturalFillers', e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-[#0D1016] accent-amber-500 disabled:opacity-40"
          />
        </label>
      </div>
    </aside>
  );
}
