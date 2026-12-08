import { useMemo, useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  DEFAULT_DIALECT_RULES,
  DIALECT_RULE_KINDS,
  MAX_DIALECT_RULES,
  MAX_RULE_GUIDANCE_CHARS,
  MAX_RULE_WORD_CHARS,
  type DialectRule,
  type DialectRuleKind,
} from '../utils/dialectEngine';
import type { Translations } from '../utils/i18n';

interface DialectRulesEditorProps {
  rules: DialectRule[];
  onChange: (next: DialectRule[]) => void;
  t: Translations;
}

const inputClass =
  'w-full min-h-[34px] rounded-md border border-white/10 bg-[#0D1016] px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none';

export function DialectRulesEditor({ rules, onChange, t }: DialectRulesEditorProps) {
  const [word, setWord] = useState('');
  const [kind, setKind] = useState<DialectRuleKind>('qaf-g');
  const [guidance, setGuidance] = useState('');
  const [filter, setFilter] = useState('');

  const kindLabels: Record<DialectRuleKind, string> = {
    'qaf-g': t.rules.kindQafG,
    'qaf-formal': t.rules.kindQafFormal,
    'jim-soft': t.rules.kindJimSoft,
    custom: t.rules.kindCustom,
  };

  const visible = useMemo(() => {
    const q = filter.trim();
    return q ? rules.filter((r) => r.word.includes(q) || r.guidance.toLowerCase().includes(q.toLowerCase())) : rules;
  }, [rules, filter]);

  const atLimit = rules.length >= MAX_DIALECT_RULES;
  const enabledCount = rules.filter((r) => r.enabled).length;

  const patch = (id: string, next: Partial<DialectRule>) =>
    onChange(rules.map((r) => (r.id === id ? { ...r, ...next } : r)));

  const add = () => {
    const w = word.trim();
    if (!w || atLimit) return;
    onChange([
      { id: `rule-${Date.now().toString(36)}`, word: w, kind, guidance: guidance.trim(), enabled: true },
      ...rules,
    ]);
    setWord('');
    setGuidance('');
  };

  const reset = () => {
    if (window.confirm(t.rules.resetConfirm)) onChange(DEFAULT_DIALECT_RULES);
  };

  return (
    <section className="rounded-xl border border-white/10 bg-[#151922] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-50">{t.rules.editorTitle}</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-400">{t.rules.editorHint}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono-tabular text-xs text-slate-400">
            {t.rules.rulesCount.replace('{n}', String(rules.length)).replace('{m}', String(enabledCount))}
          </span>
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-xs font-medium text-slate-300 hover:text-slate-100 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.rules.resetRules}
          </button>
        </div>
      </div>

      {/* Add row */}
      <form
        className="mt-4 grid grid-cols-1 gap-2 rounded-lg border border-white/5 bg-[#0D1016]/60 p-3 sm:grid-cols-[1fr_auto_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          dir="auto"
          aria-label={t.rules.colWord}
          value={word}
          maxLength={MAX_RULE_WORD_CHARS}
          onChange={(e) => setWord(e.target.value)}
          placeholder={t.rules.wordPlaceholder}
          className={`${inputClass} font-arabic`}
        />
        <select
          aria-label={t.rules.colKind}
          value={kind}
          onChange={(e) => setKind(e.target.value as DialectRuleKind)}
          className={inputClass}
        >
          {DIALECT_RULE_KINDS.map((k) => (
            <option key={k} value={k}>
              {kindLabels[k]}
            </option>
          ))}
        </select>
        <input
          dir="auto"
          aria-label={t.rules.colGuidance}
          value={guidance}
          maxLength={MAX_RULE_GUIDANCE_CHARS}
          onChange={(e) => setGuidance(e.target.value)}
          placeholder={t.rules.guidancePlaceholder}
          className={inputClass}
        />
        <button
          type="submit"
          disabled={!word.trim() || atLimit}
          className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t.rules.addRule}
        </button>
      </form>
      {atLimit && (
        <p className="mt-2 text-xs text-amber-300">
          {t.rules.rulesLimit.replace('{max}', String(MAX_DIALECT_RULES))}
        </p>
      )}

      {rules.length > 8 && (
        <input
          type="search"
          dir="auto"
          aria-label={t.rules.rulesFilter}
          placeholder={t.rules.rulesFilter}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className={`${inputClass} mt-3 max-w-xs`}
        />
      )}

      {rules.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">{t.rules.rulesEmpty}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-white/10 text-start text-xs text-slate-400">
                <th scope="col" className="w-14 py-2 text-start font-medium">{t.rules.colEnabled}</th>
                <th scope="col" className="py-2 text-start font-medium">{t.rules.colWord}</th>
                <th scope="col" className="w-40 py-2 text-start font-medium">{t.rules.colKind}</th>
                <th scope="col" className="py-2 text-start font-medium">{t.rules.colGuidance}</th>
                <th scope="col" className="w-10 py-2"><span className="sr-only">{t.rules.deleteRule.replace('{word}', '')}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((rule) => (
                <tr key={rule.id} className={`border-b border-white/5 ${rule.enabled ? '' : 'opacity-50'}`}>
                  <td className="py-1.5">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      aria-label={`${t.rules.colEnabled}: ${rule.word}`}
                      onChange={(e) => patch(rule.id, { enabled: e.target.checked })}
                      className="h-4 w-4 accent-amber-500"
                    />
                  </td>
                  <td className="py-1.5 pe-2">
                    <input
                      dir="auto"
                      aria-label={t.rules.colWord}
                      value={rule.word}
                      maxLength={MAX_RULE_WORD_CHARS}
                      onChange={(e) => patch(rule.id, { word: e.target.value })}
                      className={`${inputClass} font-arabic`}
                    />
                  </td>
                  <td className="py-1.5 pe-2">
                    <select
                      aria-label={t.rules.colKind}
                      value={rule.kind}
                      onChange={(e) => patch(rule.id, { kind: e.target.value as DialectRuleKind })}
                      className={inputClass}
                    >
                      {DIALECT_RULE_KINDS.map((k) => (
                        <option key={k} value={k}>
                          {kindLabels[k]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-1.5 pe-2">
                    <input
                      dir="auto"
                      aria-label={t.rules.colGuidance}
                      value={rule.guidance}
                      maxLength={MAX_RULE_GUIDANCE_CHARS}
                      onChange={(e) => patch(rule.id, { guidance: e.target.value })}
                      className={inputClass}
                    />
                  </td>
                  <td className="py-1.5 text-end">
                    <button
                      type="button"
                      onClick={() => onChange(rules.filter((r) => r.id !== rule.id))}
                      aria-label={t.rules.deleteRule.replace('{word}', rule.word)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-white/5 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
