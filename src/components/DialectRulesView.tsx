import { AUDIO_CUE_TAGS, type DialectRule } from '../utils/dialectEngine';
import type { Translations } from '../utils/i18n';
import { DialectRulesEditor } from './DialectRulesEditor';

interface DialectRulesViewProps {
  onLoadExample: (script: string) => void;
  rules: DialectRule[];
  onRulesChange: (next: DialectRule[]) => void;
  t: Translations;
}

export function DialectRulesView({ onLoadExample, rules, onRulesChange, t }: DialectRulesViewProps) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="border-b border-white/10 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-50">
          {t.rules.title}
        </h1>
        <p className="mt-1 text-sm text-slate-400">{t.rules.subtitle}</p>
      </div>

      <DialectRulesEditor rules={rules} onChange={onRulesChange} t={t} />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {/* Rule 01: Base Studio Quality */}
        <section className="rounded-xl border border-white/10 bg-[#151922] p-6">
          <h2 className="text-base font-semibold text-slate-50">
            {t.rules.card1Title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {t.rules.card1Body}
          </p>
          <div className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-400">
            {t.rules.card1Footer}
          </div>
        </section>

        {/* Rule 02: Phonetic Shifts */}
        <section className="rounded-xl border border-white/10 bg-[#151922] p-6">
          <h2 className="text-base font-semibold text-slate-50">
            {t.rules.card2Title}
          </h2>
          <dl className="mt-3 space-y-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2">
              <dt className="font-semibold text-slate-200">
                {t.rules.card2Row1Title}
              </dt>
              <dd dir="auto" className="font-arabic text-xs text-amber-300/90">
                {t.rules.card2Row1Desc}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2">
              <dt className="font-semibold text-slate-200">
                {t.rules.card2Row2Title}
              </dt>
              <dd dir="auto" className="font-arabic text-xs text-slate-400">
                {t.rules.card2Row2Desc}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-2">
              <dt className="font-semibold text-slate-200">
                {t.rules.card2Row3Title}
              </dt>
              <dd dir="auto" className="font-arabic text-xs text-amber-300/90">
                {t.rules.card2Row3Desc}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="font-semibold text-slate-200">
                {t.rules.card2Row4Title}
              </dt>
              <dd dir="auto" className="font-arabic text-xs text-slate-400">
                {t.rules.card2Row4Desc}
              </dd>
            </div>
          </dl>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() =>
                onLoadExample(
                  'صاحبي قال لي: انت قاعد وين أسي؟ قلت ليهو الجهاز حقي دا سعره 11 ألف جنيه بس، لكن تقنية المايك فيهو نضيفة شديد والقانون واضح.'
                )
              }
              className="rounded-lg border border-white/10 bg-[#0D1016] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              {t.rules.loadPhoneticsBtn}
            </button>
          </div>
        </section>

        {/* Rule 03: Numbers & Code-Switching */}
        <section className="rounded-xl border border-white/10 bg-[#151922] p-6">
          <h2 className="text-base font-semibold text-slate-50">
            {t.rules.card3Title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {t.rules.card3Body}
          </p>
          <div className="mt-3 space-y-2 rounded-lg border border-white/5 bg-[#0D1016] p-3 text-xs font-mono-tabular text-slate-300">
            <div className="flex justify-between">
              <span dir="ltr">250 جنيه</span>
              <span dir="auto" className="font-arabic font-semibold text-amber-300">
                ميتين وخمسين جنيه (Jineh)
              </span>
            </div>
            <div className="flex justify-between">
              <span dir="ltr">100%</span>
              <span dir="auto" className="font-arabic font-semibold text-amber-300">
                مية في المية
              </span>
            </div>
            <div className="flex justify-between">
              <span dir="ltr">11 / 3</span>
              <span dir="auto" className="font-arabic font-semibold text-amber-300">
                حداشر / تلاتة
              </span>
            </div>
          </div>
        </section>

        {/* Rule 04: Vocal Cue Tags */}
        <section className="rounded-xl border border-white/10 bg-[#151922] p-6">
          <h2 className="text-base font-semibold text-slate-50">
            {t.rules.card4Title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {t.rules.card4Body}
          </p>
          <div className="mt-3 divide-y divide-white/5">
            {AUDIO_CUE_TAGS.map((cue) => (
              <div
                key={cue.tag}
                className="flex items-center justify-between gap-3 py-2 text-xs"
              >
                <span dir="rtl" className="font-arabic font-semibold text-amber-300">
                  {cue.tag}
                </span>
                <span className="text-slate-400">
                  {t.cues[cue.tag]?.effect ?? cue.effect}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() =>
                onLoadExample(
                  'أهلاً بيكم في جمال فويس! [تنفس طبيعي] أسي يا جماعة عندنا موضوع سمح شديد، [وقفة 0.5ث] [ضحكة خفيفة] الجهاز سعره 250 جنيه بس [تأكيد] وأداؤه ممتاز بنسبة 100%.'
                )
              }
              className="rounded-lg border border-white/10 bg-[#0D1016] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              {t.rules.loadCueBtn}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
