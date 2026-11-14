/**
 * "Watch it in 3D": a possession played by the 5-on-5 engine that shows the concept,
 * with one sentence telling the learner what to look at. Used on the concept page and
 * in the "Learn" level of the journey.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { demoFor, type Demo } from '@/content/demos';
import type { Scenario } from '@/engine/types';
import { useT } from '@/i18n';
import { Simulation, type Possession } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
import { useNav } from '@/state/nav';
import { Stage } from '@/three/Stage';
import { usePlayback } from '@/three/playback';

const DEMO_SCENARIO: Scenario = {
  id: 'demo',
  mode: 'offense',
  tier: 1,
  title: { en: 'Demonstration', fr: 'Démonstration' },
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

/** A possession where the concept really happens (tries a few, keeps the first that qualifies). */
export function demoPossession(conceptId: string, demo: Demo, n: number): Possession {
  let last: Possession | null = null;
  for (let i = 0; i < 48; i++) {
    const sim = new Simulation({
      teams: {
        A: { players: TEAM_A, name: { en: 'Red', fr: 'Rouges' }, offense: demo.offense, action: demo.action, defense: 'man', level: 'allstar' },
        B: { players: TEAM_B, name: { en: 'Blue', fr: 'Bleus' }, offense: '4out1in', action: 'auto', defense: demo.defense, level: 'allstar' },
      },
      first: 'A',
      start: demo.start,
      seed: `demo-${conceptId}-${n}-${i}`,
      driveTo: demo.driveTo,
    });
    const p = sim.next();
    last = p;
    if (!demo.need?.length) return p;
    const keys = new Set(Object.values(p.clip.reasons).flatMap((rs) => rs.map((r) => r.why.key)));
    if (demo.need.every((k) => keys.has(k))) return p;
  }
  return last!;
}

export function ConceptDemo({ conceptId, autoPlay = false, title }: { conceptId: string; autoPlay?: boolean; title?: string }) {
  const { tr } = useT();
  const demo = useMemo(() => demoFor(conceptId), [conceptId]);
  const [poss, setPoss] = useState<Possession | null>(null);
  const [n, setN] = useState(0);
  const [tt, setTt] = useState(0);
  const [ended, setEnded] = useState(false);
  const open = useNav((s) => s.open);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      usePlayback.getState().pause();
    };
  }, []);
  useEffect(() => {
    setPoss(null);
    setN(0);
  }, [conceptId]);
  useEffect(() => {
    if (!poss) return;
    const id = window.setInterval(() => setTt(usePlayback.getState().t), 200);
    return () => window.clearInterval(id);
  }, [poss]);

  const play = useCallback(
    (k: number) => {
      if (!demo) return;
      const p = demoPossession(conceptId, demo, k);
      setPoss(p);
      setN(k);
      setEnded(false);
      usePlayback.getState().load(p.clip, true);
    },
    [conceptId, demo],
  );
  const replay = () => {
    if (!poss) return;
    setEnded(false);
    usePlayback.getState().load(poss.clip, true);
  };

  // Quiz previews start playing as soon as they open.
  const started = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (autoPlay && demo && !started.current) {
      started.current = true;
      play(0);
      window.setTimeout(() => box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
    }
  }, [autoPlay, demo, play]);

  if (!demo) return null;
  const line = poss ? [...poss.clip.log].reverse().find((l) => l.t <= tt + 0.01) : null;

  return (
    <div ref={box} className="overflow-hidden rounded border border-ink/10 bg-[#0b0e14] text-white">
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
        <div className="font-mono text-[11px] uppercase tracking-wider text-[#f2b33d]">{title ?? tr({ en: 'Watch it in 3D', fr: 'À voir en 3D' })}</div>
        {poss && (
          <button onClick={() => open({ kind: 'sim' })} className="text-[12px] text-white/60 underline-offset-2 hover:text-white hover:underline">
            {tr({ en: 'Open the simulator', fr: 'Ouvrir le simulateur' })}
          </button>
        )}
      </div>
      <p className="px-3.5 pb-3 text-[14px] leading-relaxed text-white/85">{tr(demo.watch)}</p>
      {!poss ? (
        <div className="px-3.5 pb-3.5">
          <button onClick={() => play(0)} className="flex h-11 w-full items-center justify-center gap-2 rounded bg-[#f2b33d] text-[14px] font-semibold text-black hover:bg-[#f5c25f]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
            {tr({ en: 'Play the demonstration', fr: 'Lancer la démonstration' })}
          </button>
        </div>
      ) : (
        <>
          <div className="relative aspect-[16/10] w-full sm:aspect-video">
            <Stage scenario={DEMO_SCENARIO} frozen={null} showOverlays={false} camera="broadcast" focus="a1" selected={null} onSelect={() => {}} onEnd={() => mounted.current && setEnded(true)} fullCourt attackFar={poss.attack === 'far'} />
            {line && (
              <div className="pointer-events-none absolute inset-x-2 bottom-2 rounded bg-black/65 px-2.5 py-1.5 text-[12.5px] leading-snug text-white/90 backdrop-blur-sm">{tr(line.text)}</div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 p-3">
            <button onClick={replay} className="h-10 rounded border border-white/20 text-[13px] font-semibold hover:bg-white/10">
              {ended ? tr({ en: 'Watch again', fr: 'Revoir' }) : tr({ en: 'Restart', fr: 'Recommencer' })}
            </button>
            <button onClick={() => play(n + 1)} className="h-10 rounded border border-white/20 text-[13px] font-semibold hover:bg-white/10">
              {tr({ en: 'Another example', fr: 'Un autre exemple' })}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
