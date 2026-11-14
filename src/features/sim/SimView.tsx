/**
 * The 5-on-5 Simulator. Pick what each team runs, press play, and watch ten players
 * think. Tap anyone to see what he is doing and why. Possessions run on into each
 * other: shot, rebound, outlet, break, the next set.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LEVEL_NAMES } from '@/engine/difficulty';
import type { Level, Scenario } from '@/engine/types';
import { LEVELS } from '@/engine/types';
import { useT } from '@/i18n';
import { track } from '@/analytics';
import { Simulation, type Decision, type Possession, type SimSnapshot } from '@/sim';
import type { DefSystem, OffAction, OffSystem, SimConfig, StartKind } from '@/sim/core';
import { explain } from '@/sim/explain';
import { ACTION_NAMES, FORMATIONS } from '@/sim/offense';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
import { ZONES } from '@/sim/zones';
import { usePlayback } from '@/three/playback';
import { Stage, type CameraMode } from '@/three/Stage';
import { useFeedback } from '@/features/feedback/Feedback';
import { IChat, IClose, IPause, IPlay, IReplay } from '@/ui/icons';
import { IconButton } from '@/ui/kit';

const DEF_NAMES: Record<DefSystem, { en: string; fr: string }> = {
  man: { en: 'Man-to-man', fr: 'Homme à homme' },
  switch: { en: 'Switch everything', fr: 'Changements systématiques' },
  drop: { en: 'Drop coverage', fr: 'Couverture drop' },
  hedge: { en: 'Hedge and recover', fr: 'Hedge et retour' },
  blitz: { en: 'Blitz and trap', fr: 'Blitz et prise à deux' },
  ice: { en: 'ICE', fr: 'ICE' },
  zone23: ZONES.zone23.name,
  zone32: ZONES.zone32.name,
  zone131: ZONES.zone131.name,
  zone122: ZONES.zone122.name,
  zone212: ZONES.zone212.name,
  zone113: ZONES.zone113.name,
  zoneBox1: ZONES.zoneBox1.name,
  zoneDiamond1: ZONES.zoneDiamond1.name,
  zoneTri2: ZONES.zoneTri2.name,
  pressure: { en: 'Half-court pressure', fr: 'Pression demi-terrain' },
  press: { en: 'Full-court press', fr: 'Pressing tout terrain' },
  press221: { en: '2-2-1 zone press', fr: 'Presse de zone 2-2-1' },
  press1211: { en: '1-2-1-1 diamond press', fr: 'Presse losange 1-2-1-1' },
};
const START_NAMES: Record<StartKind, { en: string; fr: string }> = {
  set: { en: 'Half-court set', fr: 'Attaque placée' },
  defRebound: { en: 'After a defensive rebound', fr: 'Après un rebond défensif' },
  madeBasket: { en: 'After a made basket (inbound)', fr: 'Après un panier (remise en jeu)' },
  steal: { en: 'After a steal', fr: 'Après une interception' },
  break2on1: { en: 'Fast break: 2 against 1', fr: 'Contre-attaque : 2 contre 1' },
  break3on2: { en: 'Fast break: 3 against 2', fr: 'Contre-attaque : 3 contre 2' },
};
const OFF_ACTIONS: OffAction[] = ['auto', 'highPnR', 'sidePnR', 'emptyPnR', 'pop', 'slip', 'spain', 'hornsTwist', 'hornsFlare', 'ram', 'drag', 'doubleDrag', 'dho', 'pindown', 'stagger', 'flare', 'backscreen', 'ucla', 'zipper', 'iverson', 'floppy', 'elevator', 'hammer', 'chicago', 'iso', 'post', 'postSplit', 'duckIn', 'giveGo', 'cornerDrive', 'wingDrive', 'topDrive', 'baselineDrive'];

interface Setup {
  offense: OffSystem;
  action: OffAction;
  defense: DefSystem;
  offB: OffSystem;
  defA: DefSystem;
  levelA: Level;
  levelB: Level;
  start: StartKind;
  driveTo: 'baseline' | 'middle';
}

const SIM_SCENARIO: Scenario = {
  id: 'sim',
  mode: 'offense',
  tier: 1,
  title: { en: 'Simulator', fr: 'Simulateur' },
  summary: { en: '', fr: '' },
  situation: { en: '', fr: '' },
  clock: { quarter: 1, game: '12:00', shot: 24, score: [0, 0] },
  user: '',
  players: [...TEAM_A, ...TEAM_B],
  setup: [],
  first: '',
  decisions: {},
  concepts: [],
};

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="block">
      <span className="eyebrow !text-white/45">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="mt-1 h-10 w-full rounded border border-white/12 bg-[#0d1118] px-2.5 text-[14px] text-white outline-none focus:border-white/40">
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function SimView({ onExit }: { onExit: () => void }) {
  const { tr, lang } = useT();
  const [setup, setSetup] = useState<Setup>({ offense: '5out', action: 'highPnR', defense: 'drop', offB: '4out1in', defA: 'man', levelA: 'allstar', levelB: 'allstar', start: 'set', driveTo: 'baseline' });
  const simRef = useRef<Simulation | null>(null);
  const [poss, setPoss] = useState<Possession | null>(null);
  const [history, setHistory] = useState<Possession[]>([]);
  const [continuous, setContinuous] = useState(true);
  const [camera, setCamera] = useState<CameraMode>('broadcast');
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<'setup' | 'watch'>('setup');
  const [tt, setTt] = useState(0);
  // "Make the reads": the play stops at each read and you choose.
  const [mode, setMode] = useState<'watch' | 'reads'>('reads');
  const [clip, setClip] = useState<Possession['clip'] | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reads, setReads] = useState<{ d: Decision; snap: SimSnapshot; clip: Possession['clip']; chosen?: string }[]>([]);
  const startSnap = useRef<SimSnapshot | null>(null);
  const [modelView, setModelView] = useState<Possession | null>(null);
  const userClip = useRef<Possession['clip'] | null>(null);
  const [scoreNow, setScoreNow] = useState({ A: 0, B: 0 });
  const [offSide, setOffSide] = useState<'A' | 'B'>('A');
  const [showNumbers, setShowNumbers] = useState(false);
  const playing = usePlayback((s) => s.playing);
  const speed = usePlayback((s) => s.speed);
  const narrow = typeof window !== 'undefined' && window.innerWidth < 900;

  const cfg = useCallback(
    (s: Setup, seed: string): SimConfig => ({
      teams: {
        A: { players: TEAM_A, name: { en: 'Red', fr: 'Rouges' }, offense: s.offense, action: s.action, defense: s.defA, level: s.levelA },
        B: { players: TEAM_B, name: { en: 'Blue', fr: 'Bleus' }, offense: s.offB, action: 'auto', defense: s.defense, level: s.levelB },
      },
      first: 'A',
      start: s.start,
      seed,
      driveTo: s.driveTo,
    }),
    [],
  );

  /** Explore: run to the next read (or the end) and keep playing from where we are. */
  const step = useCallback((from: number) => {
    const sim = simRef.current;
    if (!sim) return;
    const out = sim.advance();
    setClip(out.clip);
    usePlayback.getState().load(out.clip, true);
    if (from > 0) usePlayback.getState().setT(from);
    if (out.decision) {
      const d = out.decision;
      setDecision(d);
      setReads((r) => [...r, { d, snap: sim.snapshot(), clip: out.clip }]);
    } else {
      setDecision(null);
      if (out.possession) {
        setPoss(out.possession);
        setHistory((h) => [...h.slice(-11), out.possession!]);
        userClip.current = out.clip;
      }
    }
  }, []);

  const beginReads = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    setScoreNow({ ...sim.w.score });
    setOffSide(sim.w.offense);
    setReads([]);
    setDecision(null);
    setModelView(null);
    setPoss(null);
    sim.begin();
    startSnap.current = sim.snapshot();
    step(0);
  }, [step]);

  const run = () => {
    track('sim_play', { mode, offense: setup.offense, action: setup.action, defense: setup.defense, start: setup.start });
    const sim = new Simulation(cfg(setup, `sim-${Date.now() % 100000}`));
    simRef.current = sim;
    setPanel('watch');
    setSelected(null);
    setModelView(null);
    if (mode === 'reads') {
      sim.setExplore(true);
      setHistory([]);
      beginReads();
      return;
    }
    const p = sim.next();
    setHistory([p]);
    setPoss(p);
    setClip(p.clip);
    usePlayback.getState().load(p.clip, true);
  };
  const nextPossession = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (mode === 'reads') return beginReads();
    const p = sim.next();
    setHistory((h) => [...h.slice(-11), p]);
    setPoss(p);
    setClip(p.clip);
    usePlayback.getState().load(p.clip, true);
  }, [mode, beginReads]);
  const onEnd = useCallback(() => {
    if (mode === 'watch' && continuous && simRef.current && panel === 'watch') setTimeout(nextPossession, 350);
  }, [continuous, nextPossession, panel, mode]);

  const chooseOption = (id: string) => {
    const sim = simRef.current;
    if (!sim || !decision) return;
    sim.choose(id);
    track('sim_read', { pass_no: decision.passNo, choice: decision.options.find((o) => o.id === id)?.kind ?? 'other', same_as_model: id === decision.best });
    setReads((r) => r.map((x, i) => (i === r.length - 1 ? { ...x, chosen: id } : x)));
    const from = decision.t;
    setDecision(null);
    step(from);
  };
  const rewindTo = (i: number) => {
    const sim = simRef.current;
    const entry = reads[i];
    if (!sim || !entry) return;
    sim.restore(entry.snap);
    setModelView(null);
    setPoss(null);
    setReads((r) => r.slice(0, i + 1).map((x, k) => (k === i ? { ...x, chosen: undefined } : x)));
    setDecision(entry.d);
    setClip(entry.clip);
    usePlayback.getState().load(entry.clip, false);
    usePlayback.getState().setT(entry.d.t);
  };
  const showModelWay = () => {
    if (!startSnap.current) return;
    track('sim_model_way');
    const m = Simulation.modelWay(startSnap.current);
    setModelView(m);
    setClip(m.clip);
    usePlayback.getState().load(m.clip, true);
  };
  const backToMine = () => {
    setModelView(null);
    if (userClip.current) {
      setClip(userClip.current);
      usePlayback.getState().load(userClip.current, true);
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => setTt(usePlayback.getState().t), 150);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => () => usePlayback.getState().pause(), []);
  // Before playing: show the starting formation for the current setup.
  useEffect(() => {
    if (clip && panel === 'watch') return;
    const pre = new Simulation(cfg(setup, 'preview'));
    usePlayback.getState().load(pre.preview(), false);
  }, [setup, cfg, clip, panel]);

  const sel = selected ? SIM_SCENARIO.players.find((p) => p.id === selected) : null;
  const reason = useMemo(() => {
    if (!clip || !selected) return null;
    const rs = clip.reasons[selected] ?? [];
    let cur = rs[0];
    for (const r of rs) if (r.t <= tt + 0.01) cur = r;
    return cur ? { now: explain(cur.why, lang), recent: rs.filter((r) => r.t <= tt + 0.01).slice(-5).reverse() } : null;
  }, [clip, selected, tt, lang]);
  const log = clip ? clip.log.filter((l) => l.t <= tt + 0.01) : [];
  const active = !!clip && panel === 'watch';
  const side = poss?.offense ?? offSide;
  const offName = side === 'A' ? tr({ en: 'Red', fr: 'Rouges' }) : tr({ en: 'Blue', fr: 'Bleus' });
  const nameOfId = (id: string) => {
    const p = SIM_SCENARIO.players.find((x) => x.id === id);
    return p ? `#${p.number} ${p.name.split(' ').slice(-1)[0]}` : id;
  };
  const resultText = (p: Possession) =>
    p.result?.kind === 'made'
      ? tr({ en: `Scored ${p.result.pts}.`, fr: `Panier à ${p.result.pts} points.` })
      : p.result?.kind === 'turnover'
        ? tr({ en: 'Turnover.', fr: 'Perte de balle.' })
        : p.result?.kind === 'violation'
          ? tr({ en: 'Shot-clock violation.', fr: 'Violation des 24 secondes.' })
          : tr({ en: 'Missed, defensive rebound.', fr: 'Raté, rebond défensif.' });
  const readNo = (d: Decision) => (d.passNo === 0 ? tr({ en: 'Before the first pass', fr: 'Avant la première passe' }) : tr({ en: `After pass ${d.passNo}`, fr: `Après la passe ${d.passNo}` }));
  const ended = mode === 'reads' && !decision && !!poss && !modelView;
  const waitingCard = mode === 'reads' && !!decision && tt >= decision.t - 0.05;

  const readsBlock = mode === 'reads' && (
    <div className="space-y-3">
      {modelView && (
        <div className="rounded border border-[#f2b33d]/40 bg-[#f2b33d]/10 p-3.5">
          <div className="eyebrow !text-[#f2b33d]">{tr({ en: 'The model’s way', fr: 'La version du modèle' })}</div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/90">
            {tr({ en: 'Same start, every read made for the best expected points. ', fr: 'Même départ, chaque lecture faite pour le meilleur rendement attendu. ' })}
            {resultText(modelView)}
          </p>
          <button onClick={backToMine} className="mt-3 h-9 w-full rounded border border-white/20 text-[13px] font-semibold hover:bg-white/10">
            {tr({ en: 'Back to my play', fr: 'Revenir à ma version' })}
          </button>
        </div>
      )}
      {decision && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: waitingCard ? 1 : 0.55, y: 0 }} className="rounded border border-white/15 bg-white/[0.05] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="eyebrow !text-[#f2b33d]">
              {tr({ en: 'Your read', fr: 'Votre lecture' })} · {readNo(decision)}
            </div>
            <button onClick={() => setShowNumbers((v) => !v)} className="text-[11.5px] text-white/55 underline-offset-2 hover:underline">
              {showNumbers ? tr({ en: 'Hide the numbers', fr: 'Masquer les chiffres' }) : tr({ en: 'Show the numbers', fr: 'Voir les chiffres' })}
            </button>
          </div>
          <p className="mt-1.5 text-[14px] font-semibold">{nameOfId(decision.who)}</p>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/85">{tr(decision.read)}</p>
          <ul className="mt-3 space-y-1.5">
            {decision.options.map((o) => {
              const top = decision.options[0].ev || 1;
              return (
                <li key={o.id}>
                  <button disabled={!waitingCard} onClick={() => chooseOption(o.id)} className="w-full rounded border border-white/12 bg-[#0d1118] px-3 py-2 text-left hover:border-[#f2b33d]/70 disabled:opacity-60">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-white">{tr(o.label)}</span>
                      {showNumbers && <span className={`shrink-0 font-mono text-[11.5px] ${o.id === decision.best ? 'text-[#f2b33d]' : 'text-white/50'}`}>{o.ev.toFixed(2)}</span>}
                    </div>
                    <div className="mt-0.5 text-[12px] leading-snug text-white/55">{tr(o.detail)}</div>
                    {showNumbers && (
                      <div className="mt-1.5 h-1 rounded bg-white/10">
                        <div className={`h-1 rounded ${o.id === decision.best ? 'bg-[#f2b33d]' : 'bg-white/35'}`} style={{ width: `${Math.max(4, Math.min(100, (o.ev / top) * 100))}%` }} />
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          {showNumbers && <p className="mt-2 text-[11.5px] text-white/45">{tr({ en: 'Numbers are expected points for the possession if you choose that option.', fr: 'Les chiffres sont les points attendus pour la possession avec cette option.' })}</p>}
        </motion.div>
      )}
      {ended && poss && (
        <div className="rounded border border-white/15 bg-white/[0.05] p-3.5">
          <div className="eyebrow !text-white/55">{tr({ en: 'End of the possession', fr: 'Fin de la possession' })}</div>
          <p className="mt-1 text-[14px] font-semibold">{resultText(poss)}</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={showModelWay} className="h-10 rounded bg-[#f2b33d] text-[13px] font-semibold text-black hover:bg-[#f5c25f]">
              {tr({ en: 'See the model’s way', fr: 'Voir la version du modèle' })}
            </button>
            <button onClick={nextPossession} className="h-10 rounded border border-white/20 text-[13px] font-semibold hover:bg-white/10">
              {tr({ en: 'Next possession', fr: 'Possession suivante' })}
            </button>
          </div>
        </div>
      )}
      {reads.some((r) => r.chosen) && (
        <div>
          <div className="eyebrow !text-white/45">{tr({ en: 'Your reads', fr: 'Vos lectures' })}</div>
          <ol className="mt-2 space-y-1.5">
            {reads.map((r, i) => {
              if (!r.chosen) return null;
              const mine = r.d.options.find((o) => o.id === r.chosen);
              const best = r.d.options.find((o) => o.id === r.d.best);
              const same = r.chosen === r.d.best;
              return (
                <li key={i} className="rounded border border-white/10 p-2.5 text-[12.5px] leading-snug">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white/85">
                      {i + 1}. {readNo(r.d)} · {nameOfId(r.d.who)}
                    </span>
                    <button onClick={() => rewindTo(i)} className="shrink-0 text-[11.5px] text-[#f2b33d] hover:underline">
                      {tr({ en: 'Try again', fr: 'Rejouer' })}
                    </button>
                  </div>
                  <div className="mt-1 text-white/70">
                    {tr({ en: 'You: ', fr: 'Vous : ' })}
                    {mine ? tr(mine.label) : ''}
                  </div>
                  <div className={same ? 'text-[#8fd18f]' : 'text-white/55'}>
                    {same ? tr({ en: 'Same as the model.', fr: 'Comme le modèle.' }) : `${tr({ en: 'Model: ', fr: 'Modèle : ' })}${best ? tr(best.label) : ''}${mine && best ? ` (${best.ev.toFixed(2)} vs ${mine.ev.toFixed(2)})` : ''}`}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </div>
  );
  const opt = <T extends string>(rec: Record<T, { en: string; fr: string }>, keys: T[]) => keys.map((k) => ({ value: k, label: tr(rec[k]) }));

  const setupPanel = (
    <div className="space-y-4">
      <div>
        <div className="eyebrow !text-[#ff8f80]">{tr({ en: 'Red · offense first', fr: 'Rouges · attaquent d’abord' })}</div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Select label={tr({ en: 'System', fr: 'Système' })} value={setup.offense} options={(Object.keys(FORMATIONS) as OffSystem[]).map((k) => ({ value: k, label: tr(FORMATIONS[k].name) }))} onChange={(v) => setSetup({ ...setup, offense: v })} />
          <Select label={tr({ en: 'First action', fr: 'Première action' })} value={setup.action} options={OFF_ACTIONS.map((k) => ({ value: k, label: tr(ACTION_NAMES[k]) }))} onChange={(v) => setSetup({ ...setup, action: v })} />
        </div>
        {['cornerDrive', 'wingDrive', 'topDrive'].includes(setup.action) && (
          <div className="mt-2">
            <Select label={tr({ en: 'Drive direction', fr: 'Direction de la pénétration' })} value={setup.driveTo} options={[{ value: 'baseline', label: tr({ en: 'Toward the baseline', fr: 'Vers la ligne de fond' }) }, { value: 'middle', label: tr({ en: 'Toward the middle', fr: 'Vers le milieu' }) }]} onChange={(v) => setSetup({ ...setup, driveTo: v as 'baseline' | 'middle' })} />
          </div>
        )}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Select label={tr({ en: 'Their defense', fr: 'Leur défense' })} value={setup.defA} options={opt(DEF_NAMES, Object.keys(DEF_NAMES) as DefSystem[])} onChange={(v) => setSetup({ ...setup, defA: v })} />
          <Select label={tr({ en: 'Level', fr: 'Niveau' })} value={setup.levelA} options={LEVELS.map((l) => ({ value: l, label: tr(LEVEL_NAMES[l]) }))} onChange={(v) => setSetup({ ...setup, levelA: v })} />
        </div>
      </div>
      <div>
        <div className="eyebrow !text-[#a9c1ff]">{tr({ en: 'Blue', fr: 'Bleus' })}</div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Select label={tr({ en: 'Defense', fr: 'Défense' })} value={setup.defense} options={opt(DEF_NAMES, Object.keys(DEF_NAMES) as DefSystem[])} onChange={(v) => setSetup({ ...setup, defense: v })} />
          <Select label={tr({ en: 'Level', fr: 'Niveau' })} value={setup.levelB} options={LEVELS.map((l) => ({ value: l, label: tr(LEVEL_NAMES[l]) }))} onChange={(v) => setSetup({ ...setup, levelB: v })} />
        </div>
        <div className="mt-2">
          <Select label={tr({ en: 'Their offense', fr: 'Leur attaque' })} value={setup.offB} options={(Object.keys(FORMATIONS) as OffSystem[]).map((k) => ({ value: k, label: tr(FORMATIONS[k].name) }))} onChange={(v) => setSetup({ ...setup, offB: v })} />
        </div>
      </div>
      <Select label={tr({ en: 'Start from', fr: 'Démarrer' })} value={setup.start} options={opt(START_NAMES, Object.keys(START_NAMES) as StartKind[])} onChange={(v) => setSetup({ ...setup, start: v })} />
      <div>
        <span className="eyebrow !text-white/45">{tr({ en: 'How you play', fr: 'Comment jouer' })}</span>
        <div className="mt-1 grid grid-cols-2 gap-1 rounded border border-white/12 p-1">
          {(['reads', 'watch'] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`h-9 rounded-sm text-[13px] font-semibold ${mode === m ? 'bg-white text-black' : 'text-white/75 hover:bg-white/10'}`}>
              {m === 'reads' ? tr({ en: 'Make the reads', fr: 'Faire les lectures' }) : tr({ en: 'Just watch', fr: 'Regarder' })}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[12px] leading-snug text-white/50">
          {mode === 'reads'
            ? tr({ en: 'The play stops at every read: you choose to shoot, drive or pass, and see what happens. Then compare with the model.', fr: 'L’action s’arrête à chaque lecture : vous choisissez tir, pénétration ou passe, et voyez la suite. Puis comparez avec le modèle.' })
            : tr({ en: 'The players make every decision themselves.', fr: 'Les joueurs prennent toutes les décisions eux-mêmes.' })}
        </p>
      </div>
      {mode === 'watch' && <label className="flex items-center justify-between gap-3 text-[13.5px] text-white/85">
        {tr({ en: 'Keep playing possession after possession', fr: 'Enchaîner les possessions' })}
        <input type="checkbox" checked={continuous} onChange={(e) => setContinuous(e.target.checked)} className="h-4 w-4 accent-[#f2b33d]" />
      </label>}
      <button onClick={run} className="h-12 w-full rounded bg-[#f2b33d] text-[15px] font-semibold text-black hover:bg-[#f5c25f]">
        {tr({ en: 'Play', fr: 'Lancer' })}
      </button>
      <p className="text-[12.5px] leading-relaxed text-white/50">
        {tr({
          en: 'Nobody is scripted. Your choices set the context; each of the ten players reads the floor and decides, possession after possession. Tap any player to see why he moves.',
          fr: 'Rien n’est scripté. Vos choix fixent le contexte ; chacun des dix joueurs lit le terrain et décide, possession après possession. Touchez un joueur pour savoir pourquoi il bouge.',
        })}
      </p>
    </div>
  );

  const watchPanel = active && (
    <div className="space-y-4">
      {readsBlock}
      <AnimatePresence mode="wait">
        {sel && reason ? (
          <motion.div key={sel.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded border border-white/10 bg-white/[0.04] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[14px] font-semibold">
                <span className={sel.team === 'O' ? 'text-[#ff8f80]' : 'text-[#a9c1ff]'}>#{sel.number}</span> {sel.name} <span className="text-white/45">· {sel.pos}</span>
              </div>
              <button onClick={() => setSelected(null)} className="text-white/50 hover:text-white" aria-label="close">
                <IClose size={16} />
              </button>
            </div>
            <div className="eyebrow mt-3 !text-[#f2b33d]">{reason.now.title}</div>
            <p className="mt-1 text-[14px] leading-relaxed text-white/90">{reason.now.text}</p>
            {reason.recent.length > 1 && (
              <ul className="mt-3 space-y-1 border-t border-white/10 pt-2.5">
                {reason.recent.slice(1).map((r, i) => (
                  <li key={i} className="flex gap-2 text-[12px] text-white/55">
                    <span className="w-9 shrink-0 font-mono">{r.t.toFixed(1)}s</span>
                    <span>{explain(r.why, lang).title}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        ) : (
          <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded border border-dashed border-white/15 p-3 text-[13px] text-white/60">
            {tr({ en: 'Tap a player on the court to see what he is doing and why.', fr: 'Touchez un joueur sur le terrain pour voir ce qu’il fait et pourquoi.' })}
          </motion.p>
        )}
      </AnimatePresence>
      <div>
        <div className="eyebrow !text-white/45">{tr({ en: 'Play-by-play', fr: 'Action par action' })}</div>
        <ul className="mt-2 space-y-1.5">
          {log.length === 0 && <li className="text-[13px] text-white/45">{tr({ en: `${offName} bring it up…`, fr: `${offName} remontent le ballon…` })}</li>}
          {log.map((l, i) => (
            <li key={i} className="flex gap-2 text-[13px] leading-snug">
              <span className="w-9 shrink-0 font-mono text-white/40">{l.t.toFixed(1)}s</span>
              <span className={l.tone === 'def' ? 'text-[#a9c1ff]' : l.tone === 'off' ? 'text-white' : 'text-white/75'}>{tr(l.text)}</span>
            </li>
          ))}
        </ul>
      </div>
      {history.length > 1 && (
        <div>
          <div className="eyebrow !text-white/45">{tr({ en: 'Possessions', fr: 'Possessions' })}</div>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {history.map((h, i) => (
              <li key={i} className={`rounded-sm px-2 py-1 font-mono text-[11px] ${h.offense === 'A' ? 'bg-[#ff8f80]/15 text-[#ffb3a8]' : 'bg-[#a9c1ff]/15 text-[#c8d6ff]'}`}>
                {h.result?.kind === 'made' ? `+${h.result.pts}` : h.result?.kind === 'turnover' ? 'TO' : h.result?.kind === 'violation' ? '24' : h.result?.kind === 'miss-def' ? tr({ en: 'miss', fr: 'raté' }) : '…'}
              </li>
            ))}
          </ul>
        </div>
      )}
      <button onClick={() => { usePlayback.getState().pause(); simRef.current = null; setPoss(null); setClip(null); setDecision(null); setReads([]); setModelView(null); setPanel('setup'); }} className="h-10 w-full rounded border border-white/15 text-[13.5px] font-semibold text-white hover:bg-white/10">
        {tr({ en: 'Change the setup', fr: 'Changer la configuration' })}
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0e14] text-white">
      <header className="relative z-20 flex shrink-0 items-center gap-2 border-b border-white/[0.08] bg-[#0d1118] py-2 gutter" style={{ paddingTop: 'max(8px, env(safe-area-inset-top, 0px))' }}>
        <IconButton dark label={tr({ en: 'Exit', fr: 'Quitter' })} onClick={onExit}>
          <IClose size={18} />
        </IconButton>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{tr({ en: '5-on-5 Simulator', fr: 'Simulateur 5 contre 5' })}</div>
          <div className="truncate font-mono text-[10.5px] uppercase tracking-wider text-white/45">{active ? `${offName} · ${tr({ en: 'ball', fr: 'ballon' })}` : tr({ en: 'Basketball intelligence engine', fr: 'Moteur d’intelligence basket' })}</div>
        </div>
        {active && (
          <div className="flex items-center overflow-hidden rounded-sm border border-white/10 font-mono text-[13px]">
            <span className="bg-[#ff8f80]/15 px-2 py-1 text-[#ffb3a8]">{poss && !modelView ? (poss.scoredAt !== undefined && tt >= poss.scoredAt ? poss.score.A : poss.scoreBefore.A) : scoreNow.A}</span>
            <span className="bg-[#a9c1ff]/15 px-2 py-1 text-[#c8d6ff]">{poss && !modelView ? (poss.scoredAt !== undefined && tt >= poss.scoredAt ? poss.score.B : poss.scoreBefore.B) : scoreNow.B}</span>
          </div>
        )}
        <select aria-label="camera" value={camera} onChange={(e) => setCamera(e.target.value as CameraMode)} className="h-9 rounded border border-white/12 bg-[#0d1118] px-2 text-[12.5px]">
          <option value="broadcast">{tr({ en: 'Broadcast', fr: 'Télé' })}</option>
          <option value="follow">{tr({ en: 'Follow the ball', fr: 'Suivre le ballon' })}</option>
          <option value="overhead">{tr({ en: 'Overhead', fr: 'Vue du dessus' })}</option>
          <option value="behind">{tr({ en: 'Behind the play', fr: 'Derrière l’action' })}</option>
          <option value="baseline">{tr({ en: 'Baseline', fr: 'Ligne de fond' })}</option>
          {selected && <option value="eyes">{tr({ en: 'Selected player’s eyes', fr: 'Yeux du joueur choisi' })}</option>}
          {selected && <option value="shoulder">{tr({ en: 'Over his shoulder', fr: 'Par-dessus son épaule' })}</option>}
        </select>
        <IconButton dark label={tr({ en: 'Send feedback', fr: 'Donner mon avis' })} onClick={() => { usePlayback.getState().pause(); useFeedback.getState().show(); }}>
          <IChat size={18} />
        </IconButton>
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row land:flex-row">
        <div className="relative min-h-0 flex-1">
          <Stage
            scenario={SIM_SCENARIO}
            frozen={null}
            showOverlays={false}
            camera={camera}
            focus={selected ?? 'a1'}
            vision={camera === 'eyes' || camera === 'shoulder'}
            selected={selected}
            onSelect={setSelected}
            onEnd={onEnd}
            fullCourt
            attackFar={poss?.attack === 'far'}
          />
          {waitingCard && narrow && (
            <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
              <span className="rounded-full bg-[#f2b33d] px-3 py-1 text-[12px] font-semibold text-black shadow">{tr({ en: 'Your read: choose below', fr: 'À vous de lire : choisissez en dessous' })}</span>
            </div>
          )}
          {!active && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
              <p className="max-w-sm rounded bg-black/55 px-4 py-3 text-center text-[14px] text-white/85 backdrop-blur">{tr({ en: 'Choose the systems, then press Play.', fr: 'Choisissez les systèmes, puis appuyez sur Lancer.' })}</p>
            </div>
          )}
          {active && (
            <div className="absolute bottom-2 left-2 z-10 flex items-center gap-1 rounded border border-white/10 bg-black/60 px-1 py-0.5 backdrop-blur-sm sm:bottom-3 sm:left-3">
              <IconButton dark label={playing ? 'pause' : 'play'} onClick={() => (playing ? usePlayback.getState().pause() : usePlayback.getState().play())}>
                {playing ? <IPause size={18} /> : <IPlay size={18} />}
              </IconButton>
              <IconButton dark label="replay" onClick={() => usePlayback.getState().restart()}>
                <IReplay size={18} />
              </IconButton>
              <button onClick={() => usePlayback.getState().setSpeed(speed === 1 ? 0.5 : speed === 0.5 ? 0.25 : 1)} className="h-8 min-w-[40px] rounded-sm bg-white/10 px-1.5 font-mono text-[11px]" aria-label="speed">
                {speed}×
              </button>
              <button onClick={nextPossession} className="h-8 rounded-sm px-2 text-[12px] font-semibold hover:bg-white/10">
                {tr({ en: 'Next possession', fr: 'Possession suivante' })} ›
              </button>
            </div>
          )}
        </div>
        <aside className="thin-scroll relative z-10 max-h-[46vh] shrink-0 overflow-y-auto border-t border-white/[0.08] bg-[#10141b] p-4 lg:max-h-none lg:w-[400px] lg:border-l lg:border-t-0 lg:p-5 land:!max-h-none land:w-[44%] land:border-l land:border-t-0" style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}>
          {panel === 'setup' || !active ? setupPanel : watchPanel}
        </aside>
      </div>
    </div>
  );
  void narrow;
}
