import { useState } from 'react';
import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useSettings } from '@/state/settings';
import { levelUnlocked, nextLevel, tierMastery, tierProgress, tierUnlocked, useProgress } from '@/state/progress';
import { LEVELS_ALL, TIERS, kindName, type LevelKind } from '@/content/curriculum';
import { Bar } from '@/ui/kit';
import { ILock } from '@/ui/icons';

const GLYPH: Record<LevelKind, string> = { learn: 'L', recognize: 'R', define: 'D', apply: 'A', review: 'V', scenario: '3D', checkpoint: 'C', exam: 'E' };

export function Journey() {
  const { t, tr } = useT();
  const open = useNav((s) => s.open);
  const levels = useProgress((s) => s.levels);
  const mastery = useProgress((s) => s.mastery);
  const unlockAll = useSettings((s) => s.unlockAll);
  const next = nextLevel(levels, unlockAll);
  const [expanded, setExpanded] = useState<number>(next.tier);

  return (
    <div className="mx-auto max-w-5xl py-6 gutter lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-[44px] font-extrabold uppercase sm:text-[56px]">{t('journey.title')}</h1>
        <span className="font-mono text-[12px] text-mute num">{t('journey.levels', { n: LEVELS_ALL.length.toLocaleString() })}</span>
      </div>

      <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-mute">
        {(Object.keys(GLYPH) as LevelKind[]).filter((k) => k !== 'define').map((k) => (
          <span key={k}>
            <span className="text-ink">{GLYPH[k]}</span> {tr(kindName(k))}
          </span>
        ))}
      </div>

      <ol className="mt-6 border-t border-line">
        {TIERS.map((tier) => {
          const prog = tierProgress(levels, tier.n);
          const unlocked = tierUnlocked(levels, tier.n, unlockAll);
          const isOpen = expanded === tier.n && unlocked;
          return (
            <li key={tier.n} className="border-b border-line">
              <button
                onClick={() => unlocked && setExpanded(isOpen ? 0 : tier.n)}
                aria-expanded={isOpen}
                disabled={!unlocked}
                className="grid w-full grid-cols-[56px_1fr] items-start gap-4 py-5 text-left disabled:cursor-not-allowed sm:grid-cols-[72px_1fr_200px]"
              >
                <span className={`display text-[44px] font-extrabold leading-none num ${unlocked ? 'text-ink' : 'text-ink/25'}`}>{String(tier.n).padStart(2, '0')}</span>
                <span className="min-w-0">
                  <span className={`block text-[18px] font-semibold ${unlocked ? '' : 'text-mute'}`}>{tr(tier.name)}</span>
                  <span className="mt-0.5 block text-[14px] text-mute">{unlocked ? tr(tier.tagline) : t('journey.unlockHint')}</span>
                </span>
                <span className="col-span-2 col-start-2 sm:col-span-1 sm:col-start-3">
                  {unlocked ? (
                    <>
                      <span className="flex justify-between font-mono text-[11px] text-mute num">
                        <span>{t('journey.complete', { done: prog.done, total: prog.total })}</span>
                        <span>{Math.round(tierMastery(mastery, tier.n) * 100)}%</span>
                      </span>
                      <Bar value={prog.ratio} className="mt-1.5" />
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-mute">
                      <ILock size={14} /> {t('journey.locked')}
                    </span>
                  )}
                </span>
              </button>
              {isOpen && (
                <div className="space-y-6 pb-7 sm:pl-[88px]">
                  {tier.stages.map((stage) => {
                    const ls = LEVELS_ALL.filter((l) => l.stage === stage.id);
                    const done = ls.filter((l) => levels[l.id]).length;
                    return (
                      <div key={stage.id}>
                        <div className="mb-2 flex items-baseline justify-between gap-3">
                          <h3 className="text-[14px] font-semibold">{tr(stage.name)}</h3>
                          <span className="font-mono text-[11px] text-mute num">
                            {done}/{ls.length}
                          </span>
                        </div>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(34px,1fr))] gap-1">
                          {ls.map((l) => {
                            const isDone = !!levels[l.id];
                            const can = levelUnlocked(levels, l, unlockAll);
                            const isNext = l.id === next.id;
                            const special = l.kind === 'scenario' || l.kind === 'checkpoint' || l.kind === 'exam';
                            return (
                              <button
                                key={l.id}
                                disabled={!can}
                                onClick={() => open({ kind: 'level', id: l.id })}
                                title={`${l.n}. ${tr(kindName(l.kind))} · ${tr(l.title)}`}
                                aria-label={`${l.n}. ${tr(kindName(l.kind))} · ${tr(l.title)}`}
                                className={`relative h-[34px] rounded-sm font-mono text-[10.5px] font-semibold transition-colors ${
                                  isDone
                                    ? special
                                      ? 'bg-off text-white'
                                      : 'bg-ink text-board'
                                    : can
                                      ? special
                                        ? 'border border-off/40 text-off hover:bg-off/10'
                                        : 'border border-line bg-panel text-ink/70 hover:border-ink/40'
                                      : 'bg-ink/[0.04] text-ink/20'
                                } ${isNext ? 'ring-2 ring-clock ring-offset-1 ring-offset-board' : ''}`}
                              >
                                {GLYPH[l.kind]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
