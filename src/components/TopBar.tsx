import { Loader2, Volume2 } from 'lucide-react';
import type { Translations } from '../utils/i18n';

export type StudioTab = 'studio' | 'project' | 'rules' | 'lexicon' | 'takes';

interface TopBarProps {
  activeTab: StudioTab;
  onSelectTab: (tab: StudioTab) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  canGenerate: boolean;
  takesCount: number;
  lexiconCount: number;
  t: Translations;
}

export function TopBar({
  activeTab,
  onSelectTab,
  onGenerate,
  isGenerating,
  canGenerate,
  takesCount,
  lexiconCount,
  t,
}: TopBarProps) {
  const navItems: { id: StudioTab; label: string }[] = [
    { id: 'studio', label: t.nav.studio },
    { id: 'project', label: t.nav.project },
    { id: 'rules', label: t.nav.rules },
    { id: 'lexicon', label: `${t.nav.lexicon} (${lexiconCount})` },
    { id: 'takes', label: `${t.nav.takes} (${takesCount})` },
  ];

  return (
    <header className="border-b border-white/10 bg-[#0F1218]/95 backdrop-blur-md md:sticky md:top-0 md:z-30">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3.5 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('studio')}
          className="text-start text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
        >
          {t.brandName}
        </button>

        {/* Zone 2: Clean typography navigation links */}
        <nav
          aria-label="Studio sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500 ${
                  isActive
                    ? 'text-slate-50 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-amber-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onGenerate}
            disabled={isGenerating || !canGenerate}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors duration-150 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>{t.actions.synthesizing}</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.actions.generate}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation strip (static on mobile so bottom dock stays well under 15% sticky cap) */}
      <nav
        aria-label="Mobile studio sections"
        className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-white/5 px-4 py-1.5 text-xs font-medium"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[36px] rounded-md px-3 py-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#1D2330] text-amber-400 font-semibold'
                  : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
