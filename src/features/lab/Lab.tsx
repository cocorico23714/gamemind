import { useMemo, useState } from 'react';
import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useSettings } from '@/state/settings';
import { useProgress } from '@/state/progress';
import { ALL_SCENARIOS, familyOf } from '@/content/scenarios';
import { LEVEL_PURPOSE } from '@/engine/difficulty';
import type { Scenario } from '@/engine/types';
import { GradePill, LevelPicker, Segmented, Button } from '@/ui/kit';
import { IChevron, IPen, IPlay, ISearch } from '@/ui/icons';
import { ModeMark } from '../home/Home';

/** Read families as a coach would group them. */
export const FAMILIES: { id: string; en: string; fr: string; den: string; dfr: string }[] = [
  { id: 'possession', en: 'Full possessions', fr: 'Possessions complètes', den: 'Several decisions in a row.', dfr: 'Plusieurs décisions d’affilée.' },
  { id: 'signature', en: 'Signature reads', fr: 'Lectures signature', den: 'Hand-built reads that anchor each tier.', dfr: 'Lectures conçues à la main qui structurent chaque niveau.' },
  { id: 'stretch', en: 'The open big at the top', fr: 'L’intérieur seul en haut', den: 'Contest him or protect the rim? You decide on his numbers.', dfr: 'Le contester ou protéger le cercle ? Vous décidez selon ses chiffres.' },
  { id: 'closeout', en: 'Closeouts', fr: 'Closeouts', den: 'Five shooter profiles from six spots.', dfr: 'Cinq profils de shooteurs depuis six positions.' },
  { id: 'force', en: 'Which way to force', fr: 'De quel côté forcer', den: 'Drive splits against four help structures.', dfr: 'Statistiques de pénétration face à quatre structures d’aide.' },
  { id: 'coverage', en: 'Pick-and-roll coverage', fr: 'Défense du pick-and-roll', den: 'Four handlers, three rollers.', dfr: 'Quatre porteurs, trois rouleurs.' },
  { id: 'lowman', en: 'Low man', fr: 'Low man', den: 'Roller quality against corner shooting.', dfr: 'Qualité du rouleur face au tir du corner.' },
  { id: 'post', en: 'Post defense', fr: 'Défense au poste', den: 'Scorers, passers and weak-side help.', dfr: 'Marqueurs, passeurs et aide côté faible.' },
  { id: 'chase', en: 'Chasing shooters', fr: 'Suivre les shooteurs', den: 'Pin-downs against different bigs.', dfr: 'Pin-downs face à différents intérieurs.' },
  { id: 'twoone', en: 'Transition defense', fr: 'Défense de transition', den: 'Alone against two.', dfr: 'Seul contre deux.' },
  { id: 'readlow', en: 'Beat your man, read the help', fr: 'Battre son défenseur, lire l’aide', den: 'Two decisions: the drive, then the help.', dfr: 'Deux décisions : la pénétration, puis l’aide.' },
  { id: 'attackco', en: 'Attack the closeout', fr: 'Attaquer le closeout', den: 'Read how the defender arrives.', dfr: 'Lisez comment le défenseur arrive.' },
  { id: 'drop', en: 'Read the drop', fr: 'Lire le drop', den: 'Pick-and-roll against deep and high bigs.', dfr: 'Pick-and-roll face à des pivots bas et hauts.' },
  { id: 'shortroll', en: 'Short roll 4-on-3', fr: 'Short roll en 4 contre 3', den: 'Read the low man from the free-throw line.', dfr: 'Lisez le low man depuis la ligne des lancers.' },
  { id: 'switch', en: 'Exploit the switch', fr: 'Exploiter le changement', den: 'Size advantages on the block.', dfr: 'Avantages de taille au poste bas.' },
  { id: 'zone', en: 'Attack the 2-3 zone', fr: 'Attaquer la zone 2-3', den: 'High post, short corner and corners.', dfr: 'Poste haut, short corner et corners.' },
  { id: 'threetwo', en: 'Three-on-two', fr: 'Trois contre deux', den: 'Read the back defender.', dfr: 'Lisez le dernier défenseur.' },
];

function Row({ s, grade, onPlay }: { s: Scenario; grade?: Parameters<typeof GradePill>[0]['grade']; onPlay: () => void }) {
  const { t, tr } = useT();
  const steps = Object.keys(s.decisions).length;
  return (
    <li>
      <button onClick={onPlay} className="group flex w-full items-center gap-4 py-3.5 text-left">
        <ModeMark mode={s.mode} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[15px] font-semibold group-hover:underline">{tr(s.title)}</span>
            {grade && <GradePill grade={grade} />}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-x-3 font-mono text-[10.5px] uppercase tracking-wider text-mute">
            <span>{s.custom ? t('lab.custom') : t('lab.tier', { n: s.tier })}</span>
            {steps > 1 && <span className="text-clock">{tr({ en: `${steps} decisions`, fr: `${steps} décisions` })}</span>}
          </div>
        </div>
        <IPlay size={14} className="shrink-0 text-mute group-hover:text-ink" />
      </button>
    </li>
  );
}

export function Lab() {
  const { t, tr, lang } = useT();
  const open = useNav((s) => s.open);
  const go = useNav((s) => s.go);
  const off = useSettings((s) => s.off);
  const def = useSettings((s) => s.def);
  const set = useSettings((s) => s.set);
  const records = useProgress((s) => s.records);
  const custom = useProgress((s) => s.custom);
  const [mode, setMode] = useState<'all' | 'offense' | 'defense'>('all');
  const [q, setQ] = useState('');
  const [openFam, setOpenFam] = useState<Record<string, boolean>>({ possession: true, signature: true, stretch: true });
  const all = useMemo(() => [...ALL_SCENARIOS, ...custom], [custom]);
  const norm = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const filtered = all.filter((s) => (mode === 'all' || s.mode === mode) && (!q || norm(s.title[lang]).includes(norm(q)) || norm(s.summary[lang]).includes(norm(q))));
  const groups = [...FAMILIES, ...(custom.length ? [{ id: 'custom', en: 'Your Studio reads', fr: 'Vos lectures du Studio', den: '', dfr: '' }] : [])]
    .map((f) => ({ f, items: filtered.filter((s) => (s.custom ? 'custom' : familyOf(s)) === f.id).sort((a, b) => a.tier - b.tier) }))
    .filter((g) => g.items.length);
  const searching = q.trim().length > 0;

  return (
    <div className="mx-auto max-w-5xl py-6 gutter lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-[44px] font-extrabold uppercase sm:text-[56px]">{t('lab.title')}</h1>
          <p className="mt-2 max-w-xl text-[15px] text-mute">
            {tr({ en: `${all.length} court reads. Set the offense and the defense independently.`, fr: `${all.length} lectures terrain. Réglez l’attaque et la défense indépendamment.` })}
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => go('studio')} className="lg:hidden">
          <IPen size={16} /> {t('nav.studio')}
        </Button>
      </div>

      <button onClick={() => open({ kind: 'sim' })} className="group mt-7 flex w-full flex-col items-start gap-3 overflow-hidden rounded-md bg-ink p-5 text-left text-board sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="eyebrow !text-clock">{tr({ en: 'New · basketball intelligence engine', fr: 'Nouveau · moteur d’intelligence basket' })}</div>
          <div className="display mt-1.5 text-[30px] uppercase sm:text-[34px]">{tr({ en: '5-on-5 Simulator', fr: 'Simulateur 5 contre 5' })}</div>
          <p className="mt-1 max-w-xl text-[14px] text-board/70">
            {tr({
              en: 'Choose an offense, an action and a defense (man, drop, hedge, blitz, ICE, switch, zones, press). Ten players read and react on their own, possession after possession. Tap anyone to see why.',
              fr: 'Choisissez une attaque, une action et une défense (homme à homme, drop, hedge, blitz, ICE, changements, zones, pressing). Dix joueurs lisent et réagissent seuls, possession après possession. Touchez-en un pour comprendre pourquoi.',
            })}
          </p>
        </div>
        <span className="inline-flex h-11 shrink-0 items-center rounded bg-clock px-5 text-[14px] font-semibold text-black transition-transform group-hover:translate-x-0.5">
          {tr({ en: 'Open the simulator', fr: 'Ouvrir le simulateur' })} ›
        </span>
      </button>

      <div className="mt-7 grid gap-6 rounded-md border border-line bg-panel p-5 sm:grid-cols-2">
        <div>
          <LevelPicker label={t('lab.offense')} value={off} onChange={(v) => set({ off: v })} tone="off" />
          <p className="mt-2 text-[13px] leading-snug text-mute">{tr(LEVEL_PURPOSE[off])}</p>
        </div>
        <div>
          <LevelPicker label={t('lab.defense')} value={def} onChange={(v) => set({ def: v })} tone="def" />
          <p className="mt-2 text-[13px] leading-snug text-mute">{tr(LEVEL_PURPOSE[def])}</p>
        </div>
        <p className="text-[12.5px] text-mute sm:col-span-2">{t('lab.diffHelp')}</p>
      </div>

      <div className="sticky top-[calc(52px+env(safe-area-inset-top,0px))] z-20 -mx-4 mt-8 flex flex-wrap items-center gap-3 bg-board/95 px-4 py-3 backdrop-blur lg:top-0">
        <label htmlFor="lab-q" className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded border border-line bg-panel px-3 focus-within:border-ink/50">
          <ISearch size={18} className="shrink-0 text-mute" />
          <input id="lab-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr({ en: 'Search reads: closeout, zone, low man…', fr: 'Chercher : closeout, zone, low man…' })} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-mute" />
        </label>
        <Segmented
          label="mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'all', label: t('lab.all') },
            { value: 'offense', label: tr({ en: 'Offense', fr: 'Attaque' }) },
            { value: 'defense', label: tr({ en: 'Defense', fr: 'Défense' }) },
          ]}
        />
      </div>

      <div className="mt-2 space-y-2">
        {groups.map(({ f, items }) => {
          const isOpen = searching || !!openFam[f.id];
          const best = items.filter((s) => records[`${s.id}:${off}:${def}`]).length;
          return (
            <section key={f.id} className="border-b border-line">
              <button onClick={() => setOpenFam((o) => ({ ...o, [f.id]: !isOpen }))} aria-expanded={isOpen} className="flex w-full items-center gap-4 py-4 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block text-[17px] font-semibold">{tr(f)}</span>
                  {f.den && <span className="block text-[13px] text-mute">{tr({ en: f.den, fr: f.dfr })}</span>}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-mute num">
                  {best}/{items.length}
                </span>
                <IChevron size={18} className={`shrink-0 text-mute transition-transform ${isOpen ? 'rotate-90' : ''}`} />
              </button>
              {isOpen && (
                <ul className="divide-y divide-line border-t border-line pb-2">
                  {items.map((s) => (
                    <Row key={s.id} s={s} grade={records[`${s.id}:${off}:${def}`]} onPlay={() => open({ kind: 'scenario', id: s.id, off, def, source: s.custom ? 'studio' : 'lab' })} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
        {groups.length === 0 && <p className="py-8 text-[15px] text-mute">{tr({ en: 'No read matches your search.', fr: 'Aucune lecture ne correspond.' })}</p>}
      </div>
    </div>
  );
}
