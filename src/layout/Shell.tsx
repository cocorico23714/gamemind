import { useFeedback } from '@/features/feedback/Feedback';
import type { ReactNode } from 'react';
import { useNav, type Tab } from '@/state/nav';
import { useT } from '@/i18n';
import { useProgress, userLevel } from '@/state/progress';
import { useSettings } from '@/state/settings';
import { IBook, ICourt, IJourney, IPen, IPerson, IToday, IFlame, IClipboard, IChat } from '@/ui/icons';

const ITEMS: { tab: Tab; icon: (p: { size?: number }) => JSX.Element; key: string }[] = [
  { tab: 'today', icon: IToday, key: 'nav.today' },
  { tab: 'journey', icon: IJourney, key: 'nav.journey' },
  { tab: 'lab', icon: ICourt, key: 'nav.lab' },
  { tab: 'library', icon: IBook, key: 'nav.library' },
  { tab: 'profile', icon: IPerson, key: 'nav.profile' },
];

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`display inline-flex items-baseline text-[26px] font-extrabold uppercase tracking-tight ${className}`}>
      Game<span className="text-off">M</span>ind
    </span>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useT();
  const tab = useNav((s) => s.tab);
  const go = useNav((s) => s.go);
  const xp = useProgress((s) => s.xp);
  const streak = useProgress((s) => s.streak.count);
  const lang = useSettings((s) => s.lang);
  const set = useSettings((s) => s.set);

  return (
    <div className="min-h-full lg:grid lg:grid-cols-[232px_1fr]">
      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-board px-4 py-6 lg:flex">
        <div className="px-2">
          <Wordmark />
          <div className="eyebrow mt-1">{t('brand.tag')}</div>
        </div>
        <nav className="mt-8 flex flex-col gap-0.5" aria-label="Main">
          {[...ITEMS, { tab: 'coach' as Tab, icon: IClipboard, key: 'nav.coach' }, { tab: 'studio' as Tab, icon: IPen, key: 'nav.studio' }].map((it) => {
            const on = tab === it.tab;
            const Icon = it.icon;
            return (
              <button
                key={it.tab}
                onClick={() => go(it.tab)}
                aria-current={on ? 'page' : undefined}
                className={`flex h-10 items-center gap-3 rounded px-2.5 text-[14px] font-medium transition-colors ${on ? 'bg-ink text-board' : 'text-ink/75 hover:bg-ink/5 hover:text-ink'}`}
              >
                <Icon size={18} />
                {t(it.key)}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto space-y-4 px-2">
          <div className="flex items-center justify-between font-mono text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-clock">
              <IFlame size={16} />
              <span className="num">{streak}</span>
            </span>
            <span className="text-mute num">
              {t('home.level')} {userLevel(xp)} · {xp} XP
            </span>
          </div>
          <div className="flex gap-1" role="radiogroup" aria-label={t('prof.lang')}>
            {(['en', 'fr'] as const).map((l) => (
              <button key={l} role="radio" aria-checked={lang === l} onClick={() => set({ lang: l })} className={`h-7 flex-1 rounded-sm font-mono text-[11px] font-semibold uppercase ${lang === l ? 'bg-ink text-board' : 'text-mute hover:bg-ink/5'}`}>
                {l}
              </button>
            ))}
          </div>
          <button onClick={() => useFeedback.getState().show()} className="flex h-10 w-full items-center gap-2.5 rounded border border-line px-2.5 text-[13.5px] font-semibold hover:border-ink/40">
            <IChat size={18} />
            {lang === 'fr' ? 'Donner mon avis' : 'Send feedback'}
          </button>
          <p className="text-[11px] leading-snug text-mute">{t('test.banner')}</p>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-[env(safe-area-inset-top,0px)] z-30 flex items-center justify-between border-b border-line bg-board/95 py-2.5 backdrop-blur gutter lg:hidden">
        <Wordmark className="!text-[22px]" />
        <div className="flex items-center gap-3 font-mono text-[12px]">
          <span className="inline-flex items-center gap-1 text-clock">
            <IFlame size={15} />
            <span className="num">{streak}</span>
          </span>
          <span className="text-mute num">{xp} XP</span>
          <button onClick={() => useFeedback.getState().show()} className="inline-flex h-7 items-center gap-1 rounded-sm border border-line px-2 font-sans text-[12px] font-semibold" aria-label={lang === 'fr' ? 'Donner mon avis' : 'Send feedback'}>
            <IChat size={15} />
            {lang === 'fr' ? 'Avis' : 'Feedback'}
          </button>
          <button onClick={() => set({ lang: lang === 'en' ? 'fr' : 'en' })} className="h-7 rounded-sm border border-line px-2 font-semibold uppercase" aria-label={t('prof.lang')}>
            {lang === 'en' ? 'FR' : 'EN'}
          </button>
        </div>
      </header>

      <main className="min-w-0 pb-24 lg:pb-12">{children}</main>

      {/* Mobile tab bar */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}
      >
        {ITEMS.map((it) => {
          const on = tab === it.tab;
          const Icon = it.icon;
          return (
            <button key={it.tab} onClick={() => go(it.tab)} aria-current={on ? 'page' : undefined} className={`flex h-[58px] flex-col items-center justify-center gap-1 text-[10.5px] font-medium ${on ? 'text-ink' : 'text-mute'}`}>
              <Icon size={20} />
              {t(it.key)}
              <span className={`h-0.5 w-5 rounded-full ${on ? 'bg-off' : 'bg-transparent'}`} />
            </button>
          );
        })}
      </nav>
    </div>
  );
}
