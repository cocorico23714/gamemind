import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useSettings } from '@/state/settings';
import { dueConcepts, masteredCount, nextLevel, useProgress, userLevel, weaknesses, xpForLevel, getScenario } from '@/state/progress';
import { CONCEPT_BY_ID, TIERS, dailyChallenge, kindName, weeklyChallenge } from '@/content/curriculum';
import { LEVEL_NAMES } from '@/engine/difficulty';
import { Bar, Button, GradePill, Section } from '@/ui/kit';
import { IChevron, IPlay, IShield, IBall } from '@/ui/icons';
import type { Grade } from '@/engine/types';
import { useTeam } from '@/state/team';

const RANK: Record<Grade, number> = { excellent: 5, good: 4, acceptable: 3, risky: 2, poor: 1 };

export function Home() {
  const { t, tr, lang } = useT();
  const open = useNav((s) => s.open);
  const p = useProgress();
  const unlockAll = useSettings((s) => s.unlockAll);
  const next = nextLevel(p.levels, unlockAll);
  const tier = TIERS.find((x) => x.n === next.tier)!;
  const lvl = userLevel(p.xp);
  const into = (p.xp - xpForLevel(lvl)) / (xpForLevel(lvl + 1) - xpForLevel(lvl));
  const daily = dailyChallenge();
  const dailyS = getScenario(daily.scenario)!;
  const dailyGrade = p.daily[daily.key];
  const weekly = weeklyChallenge();
  const due = dueConcepts(p.mastery).slice(0, 5);
  const weak = weaknesses(p);
  const hasPlayed = p.decisions.length > 0;
  const date = new Date().toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const bestFor = (id: string, off: string, def: string) => p.records[`${id}:${off}:${def}`];
  const weeklyDone = weekly.scenarios.filter((id) => {
    const g = bestFor(id, weekly.off, weekly.def);
    return g && RANK[g] >= 4;
  }).length;

  const team = useTeam();
  const myAssignments = team.assignments.filter((a) => a.players.includes(team.active));
  const playScenario = (id: string, off: typeof daily.off, def: typeof daily.def, source: 'daily' | 'weekly' | 'recommend') => open({ kind: 'scenario', id, off, def, source });

  return (
    <div className="mx-auto max-w-5xl py-6 gutter lg:py-10">
      <div className="eyebrow">{date}</div>
      <h1 className="display mt-2 text-[44px] font-extrabold uppercase sm:text-[56px]">{t('home.hello')}</h1>

      {/* Featured: the next step */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        {!hasPlayed ? (
          <div className="relative overflow-hidden rounded-md bg-[#0e131b] p-6 text-white ring-1 ring-white/10">
            <CourtDiagram />
            <div className="relative">
              <div className="eyebrow !text-[#f2b33d]">{t('home.daily')}</div>
              <h2 className="display mt-2 text-[34px] font-extrabold uppercase leading-none">{tr(dailyS.title)}</h2>
              <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-white/75">{t('home.firstTime')}</p>
              <Button variant="primary" size="lg" className="mt-5 !bg-[#f2b33d] !text-black hover:!bg-[#f5c25f]" onClick={() => playScenario(daily.scenario, daily.off, daily.def, 'daily')}>
                <IPlay size={16} /> {t('home.tryFirst')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-md bg-[#0e131b] p-6 text-white ring-1 ring-white/10">
            <CourtDiagram />
            <div className="relative">
              <div className="eyebrow !text-[#f2b33d]">{t('home.next')}</div>
              <div className="mt-2 font-mono text-[11px] uppercase tracking-wider text-white/50">
                {t('journey.tier', { n: tier.n })} · {tr(tier.name)} · {tr(kindName(next.kind))}
              </div>
              <h2 className="display mt-1.5 text-[34px] font-extrabold uppercase leading-none">{tr(next.title)}</h2>
              <p className="mt-3 max-w-md text-[14px] leading-relaxed text-white/70">{next.concept ? tr(CONCEPT_BY_ID[next.concept].definition) : tr(tier.tagline)}</p>
              <Button size="lg" className="mt-5 !bg-white !text-black hover:!bg-white/90" onClick={() => open({ kind: 'level', id: next.id })}>
                {t('home.start')} · {t('level.xp', { n: next.xp })}
              </Button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-x-6 gap-y-5 self-start rounded-md border border-line bg-panel p-5">
          <div className="col-span-2">
            <div className="flex items-baseline justify-between">
              <span className="display text-[34px] font-extrabold num">
                {t('home.level')} {lvl}
              </span>
              <span className="font-mono text-[12px] text-mute num">{p.xp} XP</span>
            </div>
            <Bar value={into} tone="clock" className="mt-2" />
          </div>
          <div>
            <div className="display text-[30px] font-extrabold text-clock num">{p.streak.count}</div>
            <div className="eyebrow mt-1">{t('home.streak')}</div>
          </div>
          <div>
            <div className="display text-[30px] font-extrabold num">{masteredCount(p.mastery)}</div>
            <div className="eyebrow mt-1">{t('home.mastered')}</div>
          </div>
        </div>
      </div>

      {myAssignments.length > 0 && (
        <section className="mt-10">
          <h2 className="eyebrow mb-3">{tr({ en: 'From your coach', fr: 'De votre coach' })}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {myAssignments.map((a) => {
              const done = a.reads.filter((r) => p.records[`${r}:${a.off}:${a.def}`]).length;
              const nextRead = a.reads.find((r) => !p.records[`${r}:${a.off}:${a.def}`]) ?? a.reads[0];
              return (
                <button key={a.id} onClick={() => open({ kind: 'scenario', id: nextRead, off: a.off, def: a.def, source: 'lab' })} className="rounded-md border border-line bg-panel p-4 text-left hover:border-ink/30">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[15px] font-semibold">{a.title}</span>
                    <span className="font-mono text-[11px] text-mute num">
                      {done}/{a.reads.length}
                    </span>
                  </div>
                  <Bar value={done / a.reads.length} tone="clock" className="mt-2" />
                  <div className="mt-2 truncate text-[13px] text-mute">{tr(getScenario(nextRead)?.title)}</div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        {!hasPlayed ? (
          <Section title={t('home.continue')}>
            <button onClick={() => open({ kind: 'level', id: next.id })} className="group flex w-full items-center gap-4 rounded-md border border-line bg-panel p-4 text-left hover:border-ink/30">
              <span className="display flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-ink text-[18px] font-extrabold text-board num">{next.n}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[15px] font-semibold">{tr(next.title)}</div>
                <div className="mt-0.5 font-mono text-[11px] uppercase tracking-wider text-mute">
                  {t('journey.tier', { n: tier.n })} · {tr(kindName(next.kind))}
                </div>
              </div>
              <IChevron className="text-mute group-hover:text-ink" />
            </button>
          </Section>
        ) : (
        <Section title={t('home.daily')} aside={dailyGrade ? <GradePill grade={dailyGrade} /> : null}>
          <button onClick={() => playScenario(daily.scenario, daily.off, daily.def, 'daily')} className="group flex w-full items-center gap-4 rounded-md border border-line bg-panel p-4 text-left hover:border-ink/30">
            <ModeMark mode={dailyS.mode} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-semibold">{tr(dailyS.title)}</div>
              <div className="mt-0.5 font-mono text-[11px] uppercase tracking-wider text-mute">
                <span className="text-off">{tr(LEVEL_NAMES[daily.off])}</span> / <span className="text-def">{tr(LEVEL_NAMES[daily.def])}</span>
              </div>
            </div>
            <IChevron className="text-mute group-hover:text-ink" />
          </button>
        </Section>
        )}

        <Section title={t('home.weekly')} aside={<span className="font-mono text-[11px] text-mute">{t('home.weeklyProgress', { n: weeklyDone, total: weekly.scenarios.length })}</span>}>
          <ol className="divide-y divide-line border-y border-line">
            {weekly.scenarios.map((id, i) => {
              const s = getScenario(id)!;
              const g = bestFor(id, weekly.off, weekly.def);
              return (
                <li key={id}>
                  <button onClick={() => playScenario(id, weekly.off, weekly.def, 'weekly')} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-ink/[0.03]">
                    <span className="w-5 font-mono text-[11px] text-mute num">{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate text-[14px]">{tr(s.title)}</span>
                    {g ? <GradePill grade={g} /> : <span className="font-mono text-[11px] text-mute">{tr(LEVEL_NAMES[weekly.def])}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </Section>

        <Section title={t('home.due')}>
          {due.length ? (
            <ul className="divide-y divide-line border-y border-line">
              {due.map((id) => (
                <li key={id}>
                  <button onClick={() => open({ kind: 'level', id: `review:${id}` })} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-ink/[0.03]">
                    <span className="text-[14px]">{tr(CONCEPT_BY_ID[id]?.name)}</span>
                    <span className="font-mono text-[11px] text-mute">{t('level.start')}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[14px] text-mute">{t('home.dueNone')}</p>
          )}
        </Section>

        <Section title={t('home.weak')}>
          {weak.concepts.length || weak.scenarios.length ? (
            <div className="space-y-3">
              {weak.scenarios.map((id) => {
                const s = getScenario(id);
                if (!s) return null;
                return (
                  <button key={id} onClick={() => playScenario(id, 'pro', 'pro', 'recommend')} className="flex w-full items-center gap-3 rounded-md border border-line bg-panel p-3 text-left hover:border-ink/30">
                    <ModeMark mode={s.mode} />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{tr(s.title)}</span>
                    <IChevron className="text-mute" />
                  </button>
                );
              })}
              <div className="flex flex-wrap gap-1.5">
                {weak.concepts.map((id) => (
                  <button key={id} onClick={() => open({ kind: 'concept', id })} className="rounded-sm border border-line px-2 py-1 text-[13px] hover:border-ink/40">
                    {tr(CONCEPT_BY_ID[id]?.name)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-[14px] text-mute">{t('home.weakNone')}</p>
          )}
        </Section>
      </div>
    </div>
  );
}

export function ModeMark({ mode }: { mode: 'offense' | 'defense' }) {
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-sm ${mode === 'offense' ? 'bg-off/10 text-off' : 'bg-def/10 text-def'}`}>
      {mode === 'offense' ? <IBall size={18} /> : <IShield size={18} />}
    </span>
  );
}

/** A quiet half-court drawing behind the featured block: the court is the brand. */
function CourtDiagram() {
  return (
    <svg aria-hidden viewBox="0 0 300 280" className="pointer-events-none absolute -right-10 -top-6 h-[120%] text-white/[0.07]" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="10" y="10" width="280" height="260" />
      <rect x="104" y="10" width="92" height="109" />
      <circle cx="150" cy="119" r="34" />
      <path d="M22 10v52a128 128 0 0 0 256 0V10" />
      <circle cx="150" cy="40" r="5" />
      <path d="M128 25h44" />
      <path d="M110 270a40 40 0 0 1 80 0" />
    </svg>
  );
}
