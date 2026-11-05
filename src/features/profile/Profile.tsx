import { useEffect, useState } from 'react';
import { useT } from '@/i18n';
import { useSettings, type Role, type Theme } from '@/state/settings';
import { BADGE_LIST, getScenario, masteredCount, tierMastery, useProgress, userLevel } from '@/state/progress';
import { LEVELS_ALL, TIERS } from '@/content/curriculum';
import { LEVEL_NAMES } from '@/engine/difficulty';
import { Bar, Button, GradePill, Section, Segmented, Stat, Toggle } from '@/ui/kit';
import { useNav } from '@/state/nav';
import { useTeam } from '@/state/team';
import { IClipboard, IPen, IChevron } from '@/ui/icons';
import type { Grade } from '@/engine/types';

const ROLES: Role[] = ['player', 'coach', 'enthusiast', 'scout', 'analyst'];

export function Profile() {
  const { t, tr, lang } = useT();
  const s = useSettings();
  const p = useProgress();
  const [confirm, setConfirm] = useState(false);
  const go = useNav((n) => n.go);
  const team = useTeam();
  const activeName = team.profiles.find((x) => x.id === team.active)?.name;
  const levelsDone = Object.keys(p.levels).length;
  const reads = p.decisions.length;
  const excellent = p.decisions.filter((d) => d.grade === 'excellent').length;
  const offReads = p.decisions.filter((d) => d.mode === 'offense');
  const defReads = p.decisions.filter((d) => d.mode === 'defense');
  const rate = (arr: typeof p.decisions) => (arr.length ? arr.filter((d) => d.grade === 'excellent' || d.grade === 'good').length / arr.length : 0);

  const badgeName = (id: string) => (id.startsWith('tier') ? t('badge.tier', { n: id.slice(4) }) : t(`badge.${id}`));
  const badgeDesc = (id: string) => (id.startsWith('tier') ? t('badge.tier.d', { n: id.slice(4) }) : t(`badge.${id}.d`));
  const achievements = [
    { key: 'ach.xp', n: 1000, have: p.xp },
    { key: 'ach.xp', n: 10000, have: p.xp },
    { key: 'ach.levels', n: 50, have: levelsDone },
    { key: 'ach.levels', n: 250, have: levelsDone },
    { key: 'ach.levels', n: 1000, have: levelsDone },
    { key: 'ach.reads', n: 25, have: reads },
    { key: 'ach.reads', n: 100, have: reads },
  ];

  return (
    <div className="mx-auto max-w-5xl py-6 gutter lg:py-10">
      <h1 className="display text-[44px] font-extrabold uppercase sm:text-[56px]">{activeName || s.name || t('prof.title')}</h1>
      <div className="mt-5 grid grid-cols-2 gap-2 lg:hidden">
        {([['coach', IClipboard, 'nav.coach'], ['studio', IPen, 'nav.studio']] as const).map(([tab, Icon, key]) => (
          <button key={tab} onClick={() => go(tab)} className="flex h-12 items-center gap-2.5 rounded-md border border-line bg-panel px-3 text-[14px] font-medium">
            <Icon size={18} /> {t(key)} <IChevron size={16} className="ml-auto text-mute" />
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-6 border-y border-line py-6 sm:grid-cols-4">
        <Stat value={userLevel(p.xp)} label={t('home.level')} />
        <Stat value={p.xp.toLocaleString()} label="XP" tone="clock" />
        <Stat value={levelsDone} label={t('prof.levels')} />
        <Stat value={masteredCount(p.mastery)} label={t('home.mastered')} />
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1.2fr_1fr]">
        <div className="min-w-0 space-y-10">
          <Section title={t('prof.stats')}>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-[14px]">
              <div>
                <dt className="text-mute">{t('prof.reads')}</dt>
                <dd className="mt-0.5 font-mono text-[18px] num">{reads}</dd>
              </div>
              <div>
                <dt className="text-mute">{t('prof.excellentRate')}</dt>
                <dd className="mt-0.5 font-mono text-[18px] num">{reads ? Math.round((excellent / reads) * 100) : 0}%</dd>
              </div>
              <div>
                <dt className="text-mute">{t('prof.accuracy')}</dt>
                <dd className="mt-0.5 font-mono text-[18px] num">{p.quiz.seen ? Math.round((p.quiz.correct / p.quiz.seen) * 100) : 0}%</dd>
              </div>
              <div>
                <dt className="text-mute">{t('home.streak')}</dt>
                <dd className="mt-0.5 font-mono text-[18px] num">
                  {p.streak.count} <span className="text-[12px] text-mute">/ {p.streak.best}</span>
                </dd>
              </div>
              <div>
                <dt className="text-mute">{t('prof.offense')}</dt>
                <dd className="mt-1.5">
                  <Bar value={rate(offReads)} tone="off" />
                  <span className="mt-1 block font-mono text-[11px] text-mute num">{offReads.length}</span>
                </dd>
              </div>
              <div>
                <dt className="text-mute">{t('prof.defense')}</dt>
                <dd className="mt-1.5">
                  <Bar value={rate(defReads)} tone="def" />
                  <span className="mt-1 block font-mono text-[11px] text-mute num">{defReads.length}</span>
                </dd>
              </div>
            </dl>
          </Section>

          <Section title={t('prof.mastery')}>
            <ul className="space-y-2.5">
              {TIERS.map((tt) => (
                <li key={tt.n} className="grid grid-cols-[28px_1fr_44px] items-center gap-3">
                  <span className="display text-[18px] font-extrabold text-ink/35 num">{String(tt.n).padStart(2, '0')}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13px]">{tr(tt.name)}</span>
                    <Bar value={tierMastery(p.mastery, tt.n)} className="mt-1" tone="excellent" />
                  </span>
                  <span className="text-right font-mono text-[11px] text-mute num">{Math.round(tierMastery(p.mastery, tt.n) * 100)}%</span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('prof.badges')}>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {BADGE_LIST.map((id) => {
                const got = !!p.badges[id];
                return (
                  <li key={id} className={`rounded-md border p-3 ${got ? 'border-clock/50 bg-clock/[0.07]' : 'border-line'}`}>
                    <div className={`text-[13.5px] font-semibold ${got ? '' : 'text-mute'}`}>{badgeName(id)}</div>
                    <div className="mt-0.5 text-[12px] leading-snug text-mute">{badgeDesc(id)}</div>
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section title={t('prof.achievements')}>
            <ul className="space-y-2">
              {achievements.map((a, i) => (
                <li key={i} className="grid grid-cols-[110px_1fr] items-center gap-3 text-[13px]">
                  <span className={a.have >= a.n ? 'font-semibold' : 'text-mute'}>{t(a.key, { n: a.n.toLocaleString() })}</span>
                  <Bar value={a.have / a.n} tone={a.have >= a.n ? 'clock' : 'ink'} />
                </li>
              ))}
            </ul>
          </Section>
        </div>

        <div className="min-w-0 space-y-10">
          <Section title={t('prof.title')}>
            <div className="space-y-4">
              <div>
                <label htmlFor="prof-name" className="eyebrow">
                  {t('prof.name')}
                </label>
                <input id="prof-name" value={s.name} maxLength={32} onChange={(e) => s.set({ name: e.target.value })} className="mt-1.5 h-10 w-full rounded border border-line bg-panel px-3 text-[15px] outline-none focus:border-ink/50" />
              </div>
              <div>
                <div className="eyebrow">{t('prof.role')}</div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {ROLES.map((r) => (
                    <button key={r} onClick={() => s.set({ role: r })} className={`h-8 rounded-sm px-3 text-[13px] font-medium ${s.role === r ? 'bg-ink text-board' : 'border border-line hover:border-ink/40'}`}>
                      {t(`role.${r}`)}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="eyebrow">{t('prof.lang')}</span>
                <Segmented value={s.lang} onChange={(v) => s.set({ lang: v })} options={[{ value: 'en', label: 'English' }, { value: 'fr', label: 'Français' }]} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="eyebrow">{t('prof.theme')}</span>
                <Segmented<Theme> value={s.theme} onChange={(v) => s.set({ theme: v })} options={(['system', 'light', 'dark'] as Theme[]).map((v) => ({ value: v, label: t(`prof.theme.${v}`) }))} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="eyebrow">{t('prof.quality')}</span>
                <Segmented value={s.quality} onChange={(v) => s.set({ quality: v })} options={[{ value: 'high', label: t('prof.quality.high') }, { value: 'low', label: t('prof.quality.low') }]} />
              </div>
              <Toggle id="unlock-all" checked={s.unlockAll} onChange={(v) => s.set({ unlockAll: v })} label={t('prof.unlock')} hint={t('prof.unlockHint')} />
            </div>
          </Section>

          <Section title={t('prof.history')}>
            {p.decisions.length ? (
              <ul className="divide-y divide-line border-y border-line">
                {p.decisions.slice(0, 10).map((d, i) => {
                  const sc = getScenario(d.scenario);
                  return (
                    <li key={i} className="flex items-center justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="block truncate text-[13.5px]">{sc ? tr(sc.title) : d.scenario}</span>
                        <span className="font-mono text-[10.5px] uppercase text-mute">
                          {tr(LEVEL_NAMES[d.off])} / {tr(LEVEL_NAMES[d.def])} · {new Date(d.at).toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-GB')}
                        </span>
                      </span>
                      <GradePill grade={d.grade} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[14px] text-mute">{t('prof.empty')}</p>
            )}
          </Section>

          <Section title={t('prof.records')}>
            <p className="mb-3 text-[12.5px] text-mute">{t('prof.recordsNote')}</p>
            {Object.keys(p.records).length ? (
              <ul className="divide-y divide-line border-y border-line">
                {Object.entries(p.records)
                  .slice(0, 12)
                  .map(([k, g]) => {
                    const [id, off, def] = k.split(':');
                    const sc = getScenario(id);
                    return (
                      <li key={k} className="flex items-center justify-between gap-3 py-2">
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px]">{sc ? tr(sc.title) : id}</span>
                          <span className="font-mono text-[10.5px] uppercase text-mute">
                            {tr(LEVEL_NAMES[off as keyof typeof LEVEL_NAMES])} / {tr(LEVEL_NAMES[def as keyof typeof LEVEL_NAMES])}
                          </span>
                        </span>
                        <GradePill grade={g as Grade} />
                      </li>
                    );
                  })}
              </ul>
            ) : (
              <p className="text-[14px] text-mute">{t('prof.empty')}</p>
            )}
          </Section>

          <div>
            <Button
              variant="secondary"
              className={confirm ? '!border-poor !text-poor' : ''}
              onClick={() => {
                if (confirm) {
                  p.reset();
                  setConfirm(false);
                } else setConfirm(true);
              }}
            >
              {confirm ? t('prof.resetConfirm') : t('prof.reset')}
            </Button>
            <p className="mt-3 font-mono text-[11px] text-mute">GameMind · {LEVELS_ALL.length.toLocaleString()} levels · test build</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ThemeSync() {
  const theme = useSettings((s) => s.theme);
  const lang = useSettings((s) => s.lang);
  useEffect(() => {
    const el = document.documentElement;
    if (theme === 'system') el.removeAttribute('data-theme');
    else el.setAttribute('data-theme', theme);
    el.lang = lang;
  }, [theme, lang]);
  return null;
}
