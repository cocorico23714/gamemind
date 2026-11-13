import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { Grade, Level, OptionEval, PlayerDef, Reason, Scenario } from '@/engine/types';
import { LEVEL_NAMES } from '@/engine/difficulty';
import { Stage, type CameraMode, type OverlayKey } from '@/three/Stage';
import { usePlayback } from '@/three/playback';
import { frames } from '@/three/Humanoid';
import { useT } from '@/i18n';
import { useSettings } from '@/state/settings';
import { useNav } from '@/state/nav';
import { CONCEPT_BY_ID } from '@/content/curriculum';
import { GradePill, IconButton } from '@/ui/kit';
import { ICamera, IChat, IClipboard, IClose, IEye, IPause, IPlay, IReplay, IChevron } from '@/ui/icons';
import { useFeedback } from '@/features/feedback/Feedback';
import { useRun, staticClip, type Phase } from './useRun';
import { autoScouting, headline } from '@/engine/scouting';
import type { Frozen } from '@/engine/resolve';
import type { DecisionPoint } from '@/engine/types';
import { freeze } from '@/engine/resolve';
import { evaluateDecision } from '@/engine/evaluate';

/* ------------------------------------------------------------------ */

const SPEEDS = [0.25, 0.5, 1];

function Scoreboard({ s }: { s: Scenario }) {
  const { t } = useT();
  return (
    <div className="flex items-stretch overflow-hidden rounded-sm border border-white/10 font-mono text-[12px] text-white/90">
      <span className="px-2 py-1">{t('play.quarter', { q: s.clock.quarter })}</span>
      <span className="border-l border-white/10 px-2 py-1 num">{s.clock.game}</span>
      <span className="border-l border-white/10 px-2 py-1 num">
        <span className="text-[#ff8f80]">{s.clock.score[0]}</span>–<span className="text-[#a9c1ff]">{s.clock.score[1]}</span>
      </span>
      <span className="border-l border-white/10 bg-[#f2b33d] px-2 py-1 font-semibold text-black num" title={t('play.shotClock')}>
        {s.clock.shot}
      </span>
    </div>
  );
}

function Popover({ open, onClose, children, className = '' }: { open: boolean; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <button aria-label="close" className="fixed inset-0 z-40 cursor-default" onClick={onClose} />
      <div className={`absolute z-50 rounded border border-white/10 bg-[#141922] p-1.5 text-white shadow-2xl ${className}`}>{children}</div>
    </>
  );
}

/* ---------------- playback controls ---------------- */

function Controls({ phase }: { phase: Phase }) {
  const { t } = useT();
  const playing = usePlayback((s) => s.playing);
  const speed = usePlayback((s) => s.speed);
  const clip = usePlayback((s) => s.clip);
  const [tt, setTt] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTt(usePlayback.getState().t), 80);
    return () => window.clearInterval(id);
  }, []);
  if (!clip) return null;
  const disabled = phase === 'decide';
  return (
    <div className="flex items-center gap-1 rounded border border-white/10 bg-black/55 px-1 py-0.5 backdrop-blur-sm">
      <IconButton dark label={playing ? t('play.pause') : t('play.play')} disabled={disabled} onClick={() => (playing ? usePlayback.getState().pause() : usePlayback.getState().play())}>
        {playing ? <IPause size={18} /> : <IPlay size={18} />}
      </IconButton>
      <IconButton dark label={t('play.replay')} disabled={disabled} onClick={() => usePlayback.getState().restart()}>
        <IReplay size={18} />
      </IconButton>
      <input
        id="scrub"
        type="range"
        min={0}
        max={clip.duration}
        step={0.01}
        value={tt}
        disabled={disabled}
        aria-label="timeline"
        onChange={(e) => {
          usePlayback.getState().pause();
          usePlayback.getState().setT(parseFloat(e.target.value));
        }}
        className="mx-1 h-1 w-20 cursor-pointer accent-[#f2b33d] sm:w-40"
      />
      <button onClick={() => usePlayback.getState().setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} className="h-8 min-w-[40px] rounded-sm bg-white/10 px-1.5 font-mono text-[11px] text-white sm:hidden land:!block" aria-label="speed">
        {t('play.speedLabel', { n: speed })}
      </button>
      {SPEEDS.map((s) => (
        <button key={s} onClick={() => usePlayback.getState().setSpeed(s)} className={`hidden h-8 rounded-sm px-1.5 font-mono text-[11px] sm:block land:!hidden ${speed === s ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}>
          {t('play.speedLabel', { n: s })}
        </button>
      ))}
    </div>
  );
}

/* ---------------- player card (tap on the court) ---------------- */

/** Move one player at a decision, the same way the Studio does. */
function movePlayer(sc: Scenario, dpId: string, id: string, x: number, z: number): Scenario {
  const n: Scenario = JSON.parse(JSON.stringify(sc));
  const p = n.players.find((pp) => pp.id === id);
  const dp = n.decisions[dpId];
  if (!p || !dp) return sc;
  const ref = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
  if (p.team === 'O') dp.offense[id] = ref;
  else dp.defense[id] = { ...dp.defense[id], at: ref };
  return n;
}

/** What-if: live grades of every option while players are dragged around. */
function WhatIfPanel({ base, edited, dpId, off, def, onReset, onClose }: { base: Scenario; edited: Scenario; dpId: string; off: Level; def: Level; onReset: () => void; onClose: () => void }) {
  const { tr } = useT();
  const before = useMemo(() => evaluateDecision(base, dpId, off, def), [base, dpId, off, def]);
  const after = useMemo(() => {
    try {
      return evaluateDecision(edited, dpId, off, def);
    } catch {
      return before;
    }
  }, [edited, dpId, off, def, before]);
  const dp = base.decisions[dpId];
  return (
    <div className="w-[min(340px,calc(100vw-24px))] rounded border border-white/10 bg-[#121720]/95 p-3 text-white shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between">
        <div className="eyebrow !text-[#f2b33d]">{tr({ en: 'What if', fr: 'Et si' })}</div>
        <div className="flex gap-1">
          <button onClick={onReset} className="h-7 rounded-sm px-2 text-[12px] text-white/70 hover:bg-white/10">{tr({ en: 'Reset', fr: 'Réinitialiser' })}</button>
          <button onClick={onClose} className="h-7 rounded-sm px-2 text-[12px] text-white/70 hover:bg-white/10">{tr({ en: 'Done', fr: 'Terminer' })}</button>
        </div>
      </div>
      <p className="mt-1 text-[12.5px] leading-snug text-white/60">{tr({ en: 'Drag any player on the court. Every option is re-read live.', fr: 'Déplacez un joueur sur le terrain. Chaque option est relue en direct.' })}</p>
      <ul className="mt-2 divide-y divide-white/10">
        {dp.options.map((o) => {
          const a = after.options.find((x) => x.optionId === o.id);
          const b = before.options.find((x) => x.optionId === o.id);
          if (!a || !b) return null;
          const d = a.ev - b.ev;
          return (
            <li key={o.id} className="flex items-center gap-2 py-1.5 text-[13px]">
              <span className="min-w-0 flex-1 truncate">{tr(o.label)}</span>
              <span className="font-mono text-white/70">{a.ev.toFixed(2)}</span>
              <span className={`w-12 text-right font-mono text-[12px] ${Math.abs(d) < 0.005 ? 'text-white/35' : (d > 0) === (after.userSide === 'O') ? 'text-[#7ee0a1]' : 'text-[#ff8f80]'}`}>
                {Math.abs(d) < 0.005 ? '·' : (d > 0 ? '+' : '') + d.toFixed(2)}
              </span>
              <GradePill grade={a.grade} />
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[11px] text-white/40">{tr({ en: 'Expected points for the offense.', fr: 'Points attendus pour l’attaque.' })}</p>
    </div>
  );
}

function PlayerCard({ p, scenario, onClose, onEyes }: { p: PlayerDef; scenario: Scenario; onClose: () => void; onEyes?: () => void }) {
  const { t, tr } = useT();
  const [open, setOpen] = useState(true);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, []);
  const anim = frames[p.id]?.anim ?? 'idle';
  const guards = p.guards ? scenario.players.find((x) => x.id === p.guards) : undefined;
  const team = p.team === 'O' ? 'text-[#ff8f80]' : 'text-[#a9c1ff]';
  const ratings: (keyof PlayerDef['attrs'])[] = p.team === 'O' ? ['three', 'finishing', 'passing', 'handle'] : ['perimeterD', 'rimProtect', 'handle', 'passing'];
  const list = (title: string, items?: { en: string; fr: string }[], tone = 'text-white/85') =>
    items?.length ? (
      <div>
        <div className="eyebrow !text-white/45">{title}</div>
        <ul className="mt-1 space-y-1">
          {items.map((x, i) => (
            <li key={i} className={`text-[13px] leading-snug ${tone}`}>
              {tr(x)}
            </li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <motion.div layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="w-[min(320px,calc(100vw-32px))] overflow-hidden rounded border border-white/10 bg-[#121720]/95 text-white shadow-2xl backdrop-blur">
      <div className="flex items-center gap-1 pr-1">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left">
          <span className={`display shrink-0 text-[22px] font-extrabold ${team}`}>#{p.number}</span>
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold">{p.name}</span>
            <span className="block truncate font-mono text-[10.5px] uppercase tracking-wider text-white/55">
              {p.pos} · {p.heightCm} cm · {tr(headline(p))}
            </span>
          </span>
          <IChevron size={16} className={`ml-auto shrink-0 text-white/50 transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
        {onEyes && (
          <IconButton dark label="eyes" onClick={onEyes} className="h-8 w-8 shrink-0">
            <IEye size={16} />
          </IconButton>
        )}
        <IconButton dark label={t('common.close')} onClick={onClose} className="h-8 w-8 shrink-0">
          <IClose size={16} />
        </IconButton>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="thin-scroll max-h-[46vh] overflow-y-auto border-t border-white/[0.08] px-3.5 pb-3.5">
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
              <dt className="text-white/50">{t('tip.role')}</dt>
              <dd>{p.id === scenario.user ? tr({ en: 'You', fr: 'Vous' }) : tr(p.role)}</dd>
              <dt className="text-white/50">{t('tip.action')}</dt>
              <dd>{t(`anim.${anim}`)}</dd>
              {guards && (
                <>
                  <dt className="text-white/50">{t('tip.guards')}</dt>
                  <dd>
                    #{guards.number} {guards.name}
                  </dd>
                </>
              )}
            </dl>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
              {ratings.map((k) => (
                <div key={k}>
                  <div className="flex justify-between font-mono text-[10.5px] text-white/55">
                    <span>{t(`attr.${k}`)}</span>
                    <span className="num">{p.attrs[k]}</span>
                  </div>
                  <div className="mt-0.5 h-1 rounded-full bg-white/10">
                    <div className={`h-full rounded-full ${p.team === 'O' ? 'bg-[#ff8f80]' : 'bg-[#a9c1ff]'}`} style={{ width: `${p.attrs[k]}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-2.5">
              {list(t('tip.tendencies'), p.tendencies)}
              {list(t('tip.strengths'), p.strengths, 'text-[#9fe0bd]')}
              {list(t('tip.weaknesses'), p.weaknesses, 'text-[#ffb59c]')}
            </div>
            <ScoutTable p={p} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ---------------- scouting before the decision ---------------- */

/** Who matters at this decision, in reading order. */
function relevant(scenario: Scenario, dp: DecisionPoint, frozen: Frozen | null, actor: string): { id: string; tag: 'you' | 'matchup' | 'ball' | 'target' | 'help' }[] {
  const out: { id: string; tag: 'you' | 'matchup' | 'ball' | 'target' | 'help' }[] = [];
  const add = (id: string | undefined, tag: (typeof out)[number]['tag']) => {
    if (id && !out.some((x) => x.id === id) && scenario.players.some((p) => p.id === id)) out.push({ id, tag });
  };
  const me = scenario.players.find((p) => p.id === actor)!;
  const guardOf = (o: string) => scenario.players.find((p) => p.team === 'D' && p.guards === o)?.id;
  if (me.team === 'O') add(guardOf(actor), 'matchup');
  else add(me.guards, 'matchup');
  add(dp.ball, 'ball');
  for (const o of dp.options) if (o.action.kind === 'pass') add(o.action.to, 'target');
  if (me.team === 'D' && dp.ball) add(guardOf(dp.ball), 'help');
  for (const [id, plan] of Object.entries(dp.defense)) if (plan.role === 'rim' || plan.role === 'low' || plan.role === 'nail') add(id, 'help');
  if (frozen) {
    // Shooters the play could reach.
    const shooters = scenario.players.filter((p) => p.team === 'O' && (p.model?.catchShoot3 ?? 0) >= 0.38).map((p) => p.id);
    for (const id of shooters) add(id, 'target');
  }
  add(actor, 'you');
  return out.slice(0, 6);
}

const TAG: Record<'you' | 'matchup' | 'ball' | 'target' | 'help', { en: string; fr: string }> = {
  you: { en: 'You', fr: 'Vous' },
  matchup: { en: 'Your matchup', fr: 'Votre duel' },
  ball: { en: 'Ball', fr: 'Balle' },
  target: { en: 'Can receive', fr: 'Peut recevoir' },
  help: { en: 'Help', fr: 'Aide' },
};

function ScoutRow({ p, tag, defaultOpen }: { p: PlayerDef; tag: keyof typeof TAG; defaultOpen: boolean }) {
  const { tr } = useT();
  const [open, setOpen] = useState(defaultOpen);
  const sc = autoScouting(p);
  const tone = p.team === 'O' ? 'text-[#ff8f80]' : 'text-[#a9c1ff]';
  return (
    <li className="border-t border-white/[0.08] first:border-t-0">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 py-2.5 text-left">
        <span className={`display w-9 shrink-0 text-[20px] font-extrabold ${tone}`}>#{p.number}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="truncate text-[14px] font-semibold text-white">{p.name}</span>
            <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-white/40">{tr(TAG[tag])}</span>
          </span>
          <span className="block truncate text-[12.5px] text-white/65">{tr(headline(p))}</span>
        </span>
        <IChevron size={15} className={`shrink-0 text-white/40 transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.18 }} className="overflow-hidden">
            <div className="pb-3 pl-12">
              {[...(p.tendencies ?? []), ...(p.strengths ?? []), ...(p.weaknesses ?? [])].slice(0, 3).map((x, i) => (
                <p key={i} className="text-[12.5px] leading-snug text-white/75">
                  {tr(x)}
                </p>
              ))}
              <table className="mt-1.5 w-full text-[12.5px]">
                <tbody>
                  {sc.rows.map((r, i) => (
                    <tr key={i} className="border-t border-white/[0.06]">
                      <td className="py-1 pr-2 text-white/65">{tr(r.label)}</td>
                      {r.values.map((v, j) => (
                        <td key={j} className="py-1 pl-2 text-right font-mono text-white num">
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}

function ScoutingReport({ scenario, dp, frozen, actor, compact }: { scenario: Scenario; dp: DecisionPoint; frozen: Frozen | null; actor: string; compact?: boolean }) {
  const { tr } = useT();
  const rows = relevant(scenario, dp, frozen, actor);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <div className="eyebrow !text-white/45">{tr({ en: 'Scouting report', fr: 'Rapport de scouting' })}</div>
        <span className="font-mono text-[10.5px] text-white/35">{tr({ en: 'Tap a row to open it', fr: 'Touchez une ligne pour l’ouvrir' })}</span>
      </div>
      <ul className="mt-1.5">
        {rows.map((r, i) => {
          const p = scenario.players.find((x) => x.id === r.id)!;
          return <ScoutRow key={`${dp.id}-${r.id}`} p={p} tag={r.tag} defaultOpen={!compact && i === 0} />;
        })}
      </ul>
    </div>
  );
}

function ScoutTable({ p }: { p: PlayerDef }) {
  const { tr } = useT();
  const s = autoScouting(p);
  return (
    <div className="mt-3">
      <div className="eyebrow !text-white/45">{tr(s.title)}</div>
      <div className="mt-1 overflow-x-auto">
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="text-left font-mono text-[10.5px] uppercase tracking-wider text-white/50">
              <th className="py-1 pr-2 font-normal" />
              {s.columns.map((c, i) => (
                <th key={i} className="py-1 pl-2 text-right font-normal">
                  {tr(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r, i) => (
              <tr key={i} className="border-t border-white/[0.08]">
                <td className="py-1.5 pr-2 text-white/80">{tr(r.label)}</td>
                {r.values.map((v, j) => (
                  <td key={j} className="py-1.5 pl-2 text-right font-mono num text-white">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------------- decision panel ---------------- */

function Timer({ remaining, total }: { remaining: number; total: number }) {
  const { t } = useT();
  const low = remaining < 2.5;
  return (
    <div className="mt-3">
      <div className="h-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full transition-[width] duration-100 ease-linear ${low ? 'bg-[#ff5a4f]' : 'bg-[#f2b33d]'}`} style={{ width: `${(remaining / total) * 100}%` }} />
      </div>
      <div className={`mt-1 text-right font-mono text-[11px] num ${low ? 'text-[#ff8f80]' : 'text-white/55'}`}>{t('play.time', { s: remaining.toFixed(1) })}</div>
    </div>
  );
}

function DecisionPanel({ run, scenario }: { run: ReturnType<typeof useRun>; scenario: Scenario }) {
  const { t, tr } = useT();
  const user = scenario.players.find((p) => p.id === run.actor)!;
  return (
    <div>
      <div className="eyebrow !text-[#f2b33d]">{t('play.decide')}</div>
      <h2 className="mt-1.5 text-[19px] font-semibold leading-snug text-white">{tr(run.dp.prompt)}</h2>
      <p className="mt-1 text-[13px] text-white/55">{t('play.youAre', { n: user.number, name: user.name })}</p>
      {run.remaining !== null && run.windowSec && <Timer remaining={run.remaining} total={run.windowSec} />}
      <ol className="mt-3 space-y-1.5">
        {run.dp.options.map((o, i) => (
          <li key={o.id} className={`flex items-stretch gap-1.5 rounded ${run.previewId === o.id ? 'ring-1 ring-[#f2b33d]' : ''}`}>
            <button
              onClick={() => run.choose(o.id)}
              className="group flex min-w-0 flex-1 items-center gap-3 rounded border border-white/10 bg-white/[0.04] px-3 py-2.5 text-left text-[14.5px] font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.08] active:bg-white/[0.12]"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-white/15 font-mono text-[11px] text-white/60 group-hover:text-white">{i + 1}</span>
              <span className="min-w-0 flex-1">{tr(o.label)}</span>
              <IChevron size={16} className="shrink-0 text-white/30 group-hover:text-white/70" />
            </button>
            <button
              onClick={() => run.preview(o.id)}
              aria-label={tr({ en: 'Watch this option in 3D', fr: 'Voir cette option en 3D' })}
              title={tr({ en: 'Watch this option in 3D', fr: 'Voir cette option en 3D' })}
              className={`flex w-12 shrink-0 flex-col items-center justify-center rounded border text-[10px] font-semibold uppercase tracking-wide transition-colors ${run.previewId === o.id ? 'border-[#f2b33d] bg-[#f2b33d]/15 text-[#f2b33d]' : 'border-white/10 bg-white/[0.04] text-white/60 hover:border-white/30 hover:text-white'}`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              3D
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[12px] leading-snug text-white/45">{tr({ en: 'Tap 3D to watch what an option looks like before you answer. The clock waits.', fr: 'Touchez 3D pour voir à quoi ressemble une option avant de répondre. Le chrono attend.' })}</p>
      <p className="mt-3 hidden font-mono text-[10.5px] text-white/35 lg:block">{t('play.keys', { n: run.dp.options.length })}</p>
      <div className="mt-5">
        <ScoutingReport scenario={scenario} dp={run.dp} frozen={run.frozen} actor={run.actor} compact={!!run.windowSec} />
      </div>
    </div>
  );
}

function ScoutPanel({ run, scenario }: { run: ReturnType<typeof useRun>; scenario: Scenario }) {
  const { t, tr } = useT();
  const user = scenario.players.find((p) => p.id === run.actor)!;
  return (
    <div>
      <div className="eyebrow !text-[#f2b33d]">{tr({ en: 'Read before you decide', fr: 'Lisez avant de décider' })}</div>
      <h2 className="mt-1.5 text-[19px] font-semibold leading-snug text-white">{tr(run.dp.prompt)}</h2>
      <p className="mt-1 text-[13px] text-white/55">{t('play.youAre', { n: user.number, name: user.name })}</p>
      <div className="mt-4">
        <ScoutingReport scenario={scenario} dp={run.dp} frozen={run.frozen} actor={run.actor} />
      </div>
      <button onClick={run.ready} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded bg-[#f2b33d] text-[14.5px] font-semibold text-black hover:bg-[#f5c25f]">
        {tr({ en: `Ready: start the ${run.windowSec}s clock`, fr: `Prêt : lancer le chrono de ${run.windowSec} s` })}
      </button>
      <p className="mt-2 text-center text-[12px] text-white/45">{tr({ en: 'The clock only runs once you are ready. Take the time you need to read.', fr: 'Le chrono ne démarre que quand vous êtes prêt. Prenez le temps de lire.' })}</p>
    </div>
  );
}

/* ---------------- feedback panel ---------------- */

function ReasonLine({ r }: { r: Reason }) {
  const { t } = useT();
  const mark = r.sign > 0 ? 'bg-[#3fbf7f]' : r.sign < 0 ? 'bg-[#ff6a5c]' : 'bg-white/35';
  return (
    <li className="flex gap-2.5 text-[13.5px] leading-snug text-white/85">
      <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${mark}`} />
      <span>{t(r.key, r.vars)}</span>
    </li>
  );
}

const GRADE_TEXT: Record<Grade, string> = { excellent: 'text-[#4fd497]', good: 'text-[#9bd66a]', acceptable: 'text-[#f2c75a]', risky: 'text-[#ff9a52]', poor: 'text-[#ff6a6a]' };

function FeedbackPanel({ run, scenario, onExit, finishLabel }: { run: ReturnType<typeof useRun>; scenario: Scenario; onExit: () => void; finishLabel: string }) {
  const { t, tr } = useT();
  const open = useNav((s) => s.open);
  const c = run.choice!;
  const userSide = run.evalr!.userSide;
  const sorted = [...run.evalr!.options].sort((a, b) => (userSide === 'O' ? b.ev - a.ev : a.ev - b.ev));
  const best = sorted[0];
  const mine: OptionEval | null = c.eval;
  const grade: Grade = c.timedOut ? 'poor' : mine!.grade;
  const opt = run.dp.options.find((o) => o.id === c.optionId);
  const bestOpt = run.dp.options.find((o) => o.id === best.optionId)!;
  const excellentCount = run.evalr!.options.filter((o) => o.grade === 'excellent').length;
  const out = c.outcome;
  const goodDecision = grade === 'excellent' || grade === 'good';

  let message = '';
  let result = '';
  if (c.timedOut) message = t('play.timeout');
  else if (out?.advanced && mine?.cont) {
    message = tr({ en: 'The play continues. Your grade is for this decision; the next read starts from here.', fr: 'L’action continue. Votre note porte sur cette décision ; la lecture suivante part d’ici.' });
    result = tr({ en: 'Play continues', fr: 'L’action continue' });
  } else if (out?.advanced) {
    message = t('play.advanced');
    result = tr({ en: 'Advantage created', fr: 'Avantage créé' });
  } else if (out?.stopped) {
    message = t('play.stopped');
    result = tr({ en: 'Cut off', fr: 'Coupé' });
  } else if (out?.turnover) {
    message = t('play.turnover') + ' ' + (goodDecision ? t('play.goodMiss') : t('play.badMiss'));
    result = tr({ en: 'Turnover', fr: 'Perte de balle' });
  } else if (out) {
    // In defense, the offense scoring is the bad outcome.
    const success = userSide === 'O' ? out.made : !out.made;
    message =
      userSide === 'O'
        ? goodDecision ? (success ? t('play.goodMake') : t('play.goodMiss')) : success ? t('play.badMake') : t('play.badMiss')
        : goodDecision ? (success ? t('play.goodStop') : t('play.goodScoredOn')) : success ? t('play.badStop') : t('play.badScoredOn');
    result = userSide === 'O' ? (out.made ? tr({ en: 'Score', fr: 'Panier' }) : tr({ en: 'Miss', fr: 'Raté' })) : out.made ? tr({ en: 'They scored', fr: 'Ils marquent' }) : tr({ en: 'Stop', fr: 'Stop' });
  }
  const maxEv = Math.max(...run.evalr!.options.map((o) => o.ev), 0.01);
  const concepts = [...new Set([...(opt?.concepts ?? []), ...(bestOpt.concepts ?? []), ...scenario.concepts])].filter((id) => CONCEPT_BY_ID[id]).slice(0, 6);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="eyebrow !text-white/45">{t('play.decision')}</div>
            <div className={`display mt-1 text-[44px] font-extrabold uppercase ${GRADE_TEXT[grade]}`}>{t(`grade.${grade}`)}</div>
          </div>
          {result && (
            <div className="text-right">
              <div className="eyebrow !text-white/45">{t('play.result')}</div>
              <div className="mt-1 text-[15px] font-semibold text-white">{result}</div>
            </div>
          )}
        </div>
        {opt && <p className="mt-1 text-[14px] font-medium text-white/90">{tr(opt.label)}</p>}
        <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">{message}</p>
        {mine && (
          <p className="mt-2 font-mono text-[12px] text-white/55 num">
            {userSide === 'O' ? t('play.ev') : t('play.evAllowed')}: <span className="text-white">{mine.ev.toFixed(2)}</span> · {t('play.best')}: {best.ev.toFixed(2)}
          </p>
        )}
      </div>

      {mine && (
        <div>
          <div className="eyebrow !text-white/45">{t('play.why')}</div>
          <ul className="mt-2 space-y-1.5">
            {mine.reasons.map((r, i) => (
              <ReasonLine key={i} r={r} />
            ))}
          </ul>
        </div>
      )}

      {opt && (
        <div className="border-l-2 border-[#f2b33d] pl-3">
          <div className="eyebrow !text-white/45">{t('play.coach')}</div>
          <p className="mt-1 text-[14px] leading-relaxed text-white/90">{tr(opt.insight)}</p>
        </div>
      )}

      {(c.timedOut || best.optionId !== c.optionId) && !(grade === 'excellent') && (
        <div className="rounded border border-[#4fd497]/30 bg-[#4fd497]/[0.06] p-3">
          <div className="eyebrow !text-[#4fd497]">{t('play.best')}</div>
          <p className="mt-1 text-[14px] font-semibold text-white">{tr(bestOpt.label)}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-white/75">{tr(bestOpt.insight)}</p>
          <button onClick={() => run.watch(best.optionId)} className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#4fd497] hover:underline">
            <IPlay size={14} /> {t('play.watchBest')}
          </button>
        </div>
      )}

      <div>
        <div className="flex items-baseline justify-between">
          <div className="eyebrow !text-white/45">{t('play.alternatives')}</div>
          {excellentCount > 1 && <span className="text-[11.5px] text-white/50">{t('play.multiple')}</span>}
        </div>
        <ul className="mt-2 space-y-1">
          {sorted.map((o) => {
            const label = run.dp.options.find((x) => x.id === o.optionId)!.label;
            const me = o.optionId === c.optionId;
            const watching = run.phase === 'compare' && run.compareId === o.optionId;
            return (
              <li key={o.optionId}>
                <button
                  onClick={() => (me ? run.replayMine() : run.watch(o.optionId))}
                  className={`w-full rounded px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06] ${me ? 'bg-white/[0.05] ring-1 ring-white/15' : ''} ${watching ? 'ring-1 ring-[#f2b33d]' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[13.5px] text-white/90">
                      {tr(label)}
                      {me && <span className="ml-1.5 font-mono text-[10px] uppercase text-white/45">· {t('play.yours')}</span>}
                    </span>
                    <span className="shrink-0">
                      <GradePill grade={o.grade} />
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1 flex-1 rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-white/60" style={{ width: `${(o.ev / maxEv) * 100}%` }} />
                    </div>
                    <span className="w-9 text-right font-mono text-[11px] text-white/60 num">{o.ev.toFixed(2)}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-1.5 text-[11.5px] text-white/40">{tr({ en: 'Tap an option to watch how it plays out.', fr: 'Touchez une option pour voir comment elle se déroule.' })}</p>
      </div>

      {run.dp.variation && goodDecision && (
        <div>
          <div className="eyebrow !text-white/45">{t('play.variation')}</div>
          <p className="mt-1 text-[13.5px] leading-relaxed text-white/80">{tr(run.dp.variation)}</p>
        </div>
      )}

      {concepts.length > 0 && (
        <div>
          <div className="eyebrow !text-white/45">{t('play.related')}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {concepts.map((id) => (
              <button key={id} onClick={() => open({ kind: 'concept', id })} className="rounded-sm border border-white/[0.12] px-2 py-1 text-[12.5px] text-white/80 hover:border-white/35 hover:text-white">
                {tr(CONCEPT_BY_ID[id].name)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 pb-1 pt-1">
        {run.canAdvance && (
          <button onClick={run.advance} className="h-11 flex-1 rounded bg-[#f2b33d] px-4 text-[14px] font-semibold text-black hover:bg-[#f5c25f]">
            {t('play.nextRead')}
          </button>
        )}
        <button onClick={run.retry} className="h-11 flex-1 rounded border border-white/15 px-4 text-[14px] font-semibold text-white hover:bg-white/10">
          {t('play.tryAgain')}
        </button>
        {!run.canAdvance && (
          <button onClick={onExit} className="h-11 flex-1 rounded bg-white px-4 text-[14px] font-semibold text-black hover:bg-white/90">
            {finishLabel}
          </button>
        )}
      </div>
      <button onClick={() => { usePlayback.getState().pause(); useFeedback.getState().show(); }} className="inline-flex items-center gap-1.5 self-start text-[12.5px] text-white/50 hover:text-white/85">
        <IChat size={15} />
        {tr({ en: 'Something looked wrong in this play? Tell us', fr: 'Quelque chose clochait dans cette action ? Dites-le-nous' })}
      </button>
    </div>
  );
}

/* ---------------- the player ---------------- */

export interface ScenarioPlayerProps {
  scenario: Scenario;
  off: Level;
  def: Level;
  record?: boolean;
  finishLabel?: string;
  onFinish: (score: number, steps: { dpId: string; grade: Grade }[]) => void;
  onExit: () => void;
}

export function ScenarioPlayer({ scenario, off, def, record = true, finishLabel, onFinish, onExit }: ScenarioPlayerProps) {
  const { t, tr } = useT();
  const run = useRun(scenario, off, def, { record });
  const narrowInit = typeof window !== 'undefined' && window.innerWidth < 900;
  const [camera, setCamera] = useState<CameraMode>(narrowInit ? 'behind' : 'court');
  const [focus, setFocus] = useState<string>(scenario.user);
  const [vision, setVision] = useState(false);
  const [whatIf, setWhatIf] = useState<Scenario | null>(null);
  const [tour, setTour] = useState<{ ids: string[]; back: CameraMode } | null>(null);
  useEffect(() => setFocus(run.actor), [run.actor]);
  const whatIfFrozen = useMemo(() => {
    if (!whatIf) return null;
    try {
      return freeze(whatIf, run.dpId, off, def);
    } catch {
      return run.frozen;
    }
  }, [whatIf, run.dpId, off, def, run.frozen]);
  useEffect(() => {
    if (whatIfFrozen) usePlayback.getState().load(staticClip(whatIfFrozen), false);
  }, [whatIfFrozen]);
  const lockOn = (id: string, mode: CameraMode = camera === 'shoulder' ? 'shoulder' : 'eyes') => {
    setFocus(id);
    setCamera(mode);
  };
  // Perspective tour: replay the clip while the camera moves through key players' eyes.
  useEffect(() => {
    if (!tour) return;
    const id = window.setInterval(() => {
      const pb = usePlayback.getState();
      if (!pb.clip) return;
      const seg = Math.min(tour.ids.length - 1, Math.floor((pb.t / pb.clip.duration) * tour.ids.length));
      setFocus(tour.ids[seg]);
      if (pb.ended) {
        setTour(null);
        setCamera(tour.back);
      }
    }, 120);
    return () => window.clearInterval(id);
  }, [tour]);
  const tourIds = () => {
    const dp = run.dp;
    const guardOf = (o: string) => scenario.players.find((p) => p.team === 'D' && p.guards === o)?.id;
    const ids = [dp.ball, guardOf(dp.ball), ...Object.entries(dp.defense).filter(([, pl]) => pl.role === 'low' || pl.role === 'rim' || pl.role === 'help').map(([id]) => id), run.actor];
    return [...new Set(ids.filter(Boolean) as string[])].slice(0, 4);
  };
  const startTour = () => {
    setTour({ ids: tourIds(), back: camera === 'eyes' || camera === 'shoulder' ? (narrowInit ? 'behind' : 'court') : camera });
    setCamera('eyes');
    const pb = usePlayback.getState();
    if (run.choice?.eval && (!pb.clip || pb.clip.duration < 1)) run.replayMine();
    else pb.restart();
  };
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<'camera' | 'overlays' | 'scout' | null>(null);
  const [sheetOpen, setSheetOpen] = useState(true);
  const overlays = useSettings((s) => s.overlays);
  const setSettings = useSettings((s) => s.set);
  const selectedPlayer = scenario.players.find((p) => p.id === selected);
  const opponents = scenario.players.filter((p) => p.scouting);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (run.phase === 'decide') {
        const n = parseInt(e.key, 10);
        if (n >= 1 && n <= run.dp.options.length) run.choose(run.dp.options[n - 1].id);
      } else if (e.key === ' ') {
        e.preventDefault();
        const pb = usePlayback.getState();
        if (pb.playing) {
          pb.pause();
        } else {
          pb.play();
        }
      } else if (e.key === 'r' || e.key === 'R') usePlayback.getState().restart();
      if (e.key === 'Escape' && !menu && !selected) onExit();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [run, menu, selected, onExit]);

  useEffect(() => {
    if (run.phase === 'decide' || run.phase === 'feedback' || run.phase === 'scout') setSheetOpen(true);
  }, [run.phase]);

  const finish = () => onFinish(run.runScore, run.steps);
  const showOverlays = run.phase === 'decide' || run.phase === 'feedback' || run.phase === 'scout';
  const views: CameraMode[] = ['court', 'broadcast', 'behind', 'baseline', 'overhead', 'follow'];
  const quick = (() => {
    const me = scenario.players.find((p) => p.id === run.actor)!;
    const guardOf = (o: string) => scenario.players.find((p) => p.team === 'D' && p.guards === o)?.id;
    const helpSide = Object.entries(run.dp.defense).find(([, pl]) => pl.role === 'low')?.[0] ?? Object.entries(run.dp.defense).find(([, pl]) => pl.role === 'help')?.[0];
    const wing = scenario.players.find((p) => p.team === 'O' && p.id !== run.dp.ball && /Wing|Corner/.test(JSON.stringify(run.dp.offense[p.id] ?? '')))?.id;
    return [
      { id: run.actor, label: { en: 'You', fr: 'Vous' } },
      { id: me.team === 'O' ? guardOf(run.actor) : me.guards, label: me.team === 'O' ? { en: 'Your defender', fr: 'Votre défenseur' } : { en: 'Your man', fr: 'Votre joueur' } },
      { id: run.dp.ball, label: { en: 'Ball handler', fr: 'Porteur' } },
      { id: guardOf(run.dp.ball), label: { en: 'On-ball defender', fr: 'Défenseur du porteur' } },
      { id: helpSide, label: { en: 'Help side', fr: 'Côté aide' } },
      { id: wing, label: { en: 'Wing', fr: 'Aile' } },
    ].filter((q, i, a) => q.id && a.findIndex((x) => x.id === q.id) === i) as { id: string; label: { en: string; fr: string } }[];
  })();
  const focusP = scenario.players.find((p) => p.id === focus);
  const locked = camera === 'eyes' || camera === 'shoulder';
  const ovs: OverlayKey[] = ['help', 'open', 'mismatch', 'lanes', 'drives', 'assign'];

  const panelBody =
    run.phase === 'decide' ? (
      <DecisionPanel run={run} scenario={scenario} />
    ) : run.phase === 'scout' ? (
      <ScoutPanel run={run} scenario={scenario} />
    ) : (run.phase === 'feedback' || run.phase === 'compare') && run.choice ? (
      <FeedbackPanel run={run} scenario={scenario} onExit={finish} finishLabel={finishLabel ?? t('play.done')} />
    ) : (
      <div>
        <div className="eyebrow !text-white/45">{run.phase === 'playing' ? tr({ en: 'Watch it play out', fr: 'Regardez la suite' }) : t('play.watch')}</div>
        <h2 className="mt-1.5 text-[18px] font-semibold leading-snug text-white">{tr(scenario.title)}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-white/70">{tr(scenario.summary)}</p>
        <div className="mt-4 grid grid-cols-3 gap-3 border-y border-white/[0.08] py-3 font-mono text-[11px] uppercase tracking-wider">
          <div>
            <div className="text-white/40">{t('lab.offense')}</div>
            <div className="mt-0.5 text-[#ff8f80]">{tr(LEVEL_NAMES[off])}</div>
          </div>
          <div>
            <div className="text-white/40">{t('lab.defense')}</div>
            <div className="mt-0.5 text-[#a9c1ff]">{tr(LEVEL_NAMES[def])}</div>
          </div>
          <div>
            <div className="text-white/40">{tr({ en: 'Reads', fr: 'Lectures' })}</div>
            <div className="mt-0.5 text-white num">{Object.keys(scenario.decisions).length}</div>
          </div>
        </div>
        <p className="mt-3 text-[13px] text-white/55">{tr(scenario.situation)}</p>
        <div className="mt-4">
          <ScoutingReport scenario={scenario} dp={run.dp} frozen={run.frozen} actor={run.actor} />
        </div>
        <button onClick={run.skipSetup} className="mt-5 h-11 w-full rounded border border-white/15 text-[14px] font-semibold text-white hover:bg-white/10">
          {tr({ en: 'Skip to the decision', fr: 'Aller à la décision' })}
        </button>
      </div>
    );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b0e14] text-white" role="dialog" aria-label={tr(scenario.title)}>
      {/* HUD */}
      <header className="relative z-20 flex shrink-0 items-center gap-2 border-b border-white/[0.08] bg-[#0d1118] py-2 gutter" style={{ paddingTop: 'max(8px, env(safe-area-inset-top, 0px))' }}>
        <IconButton dark label={t('play.exit')} onClick={onExit}>
          <IClose size={18} />
        </IconButton>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{tr(scenario.title)}</div>
          <div className="truncate font-mono text-[10.5px] uppercase tracking-wider text-white/45">
            {scenario.mode === 'offense' ? t('lab.youOffense') : t('lab.youDefense')} · {tr(LEVEL_NAMES[off])} / {tr(LEVEL_NAMES[def])}
          </div>
        </div>
        <div className="hidden sm:block">
          <Scoreboard s={scenario} />
        </div>
        <div className="relative flex items-center">
          {opponents.length > 0 && (
            <IconButton dark label={t('play.scouting')} onClick={() => setMenu(menu === 'scout' ? null : 'scout')}>
              <IClipboard size={18} />
            </IconButton>
          )}
          <IconButton dark label={t('play.overlays')} onClick={() => setMenu(menu === 'overlays' ? null : 'overlays')}>
            <IEye size={18} />
          </IconButton>
          <IconButton dark label={t('play.camera')} onClick={() => setMenu(menu === 'camera' ? null : 'camera')}>
            <ICamera size={18} />
          </IconButton>
          <IconButton dark label={tr({ en: 'Send feedback', fr: 'Donner mon avis' })} onClick={() => { usePlayback.getState().pause(); useFeedback.getState().show(); }}>
            <IChat size={18} />
          </IconButton>
          <Popover open={menu === 'camera'} onClose={() => setMenu(null)} className="right-0 top-11 max-h-[78vh] w-[min(340px,calc(100vw-24px))] overflow-y-auto p-2.5">
            <div className="eyebrow px-1 !text-white/45">{tr({ en: 'Court views', fr: 'Vues du terrain' })}</div>
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              {views.map((c) => (
                <button key={c} onClick={() => { setCamera(c); setMenu(null); }} className={`h-9 rounded-sm px-2.5 text-left text-[13.5px] ${camera === c ? 'bg-white text-black' : 'bg-white/[0.05] hover:bg-white/10'}`}>
                  {t(`cam.${c}`)}
                </button>
              ))}
            </div>
            <div className="eyebrow mt-4 px-1 !text-white/45">{tr({ en: "Through a player's eyes", fr: 'Par les yeux d’un joueur' })}</div>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {quick.map((q) => (
                <button key={q.id} onClick={() => { lockOn(q.id); setMenu(null); }} className={`h-8 rounded-sm px-2.5 text-[12.5px] ${locked && focus === q.id ? 'bg-[#f2b33d] text-black' : 'bg-white/[0.06] hover:bg-white/10'}`}>
                  {tr(q.label)}
                </button>
              ))}
            </div>
            <ul className="mt-2 grid grid-cols-2 gap-1">
              {scenario.players.map((p) => (
                <li key={p.id}>
                  <button onClick={() => { lockOn(p.id); setMenu(null); }} className={`flex h-9 w-full items-center gap-2 rounded-sm px-2 text-left text-[12.5px] ${locked && focus === p.id ? 'bg-white text-black' : 'hover:bg-white/10'}`}>
                    <span className={`w-7 shrink-0 font-semibold ${p.team === 'O' ? 'text-[#ff8f80]' : 'text-[#a9c1ff]'}`}>#{p.number}</span>
                    <span className="truncate">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid grid-cols-2 gap-1">
              {(['eyes', 'shoulder'] as CameraMode[]).map((c) => (
                <button key={c} onClick={() => setCamera(c)} className={`h-9 rounded-sm text-[13px] ${camera === c ? 'bg-white text-black' : 'bg-white/[0.05] hover:bg-white/10'}`}>
                  {t(`cam.${c}`)}
                </button>
              ))}
            </div>
            <label className="mt-2 flex cursor-pointer items-center justify-between gap-3 rounded-sm px-1 py-2 text-[13px]">
              {tr({ en: 'Show what he sees', fr: 'Montrer ce qu’il voit' })}
              <input id="vision" type="checkbox" className="h-4 w-4 accent-[#f2b33d]" checked={vision} onChange={(e) => setVision(e.target.checked)} />
            </label>
          </Popover>
          <Popover open={menu === 'overlays'} onClose={() => setMenu(null)} className="right-0 top-11 w-56">
            {ovs.map((k) => (
              <label key={k} className="flex cursor-pointer items-center justify-between gap-3 rounded-sm px-2.5 py-2 text-[13.5px] hover:bg-white/10">
                {t(`ov.${k}`)}
                <input id={`ov-${k}`} type="checkbox" className="h-4 w-4 accent-[#f2b33d]" checked={overlays[k]} onChange={(e) => setSettings({ overlays: { ...overlays, [k]: e.target.checked } })} />
              </label>
            ))}
          </Popover>
          <Popover open={menu === 'scout'} onClose={() => setMenu(null)} className="right-0 top-11 max-h-[70vh] w-[min(360px,calc(100vw-24px))] overflow-y-auto p-3.5">
            <div className="eyebrow !text-white/45">{t('play.opponents')}</div>
            {opponents.map((p) => (
              <div key={p.id} className="mt-3">
                <div className="text-[14px] font-semibold">
                  #{p.number} {p.name} <span className="font-mono text-[11px] text-white/50">{p.pos}</span>
                </div>
                <ScoutTable p={p} />
              </div>
            ))}
            <p className="mt-3 text-[12.5px] text-white/55">{tr(scenario.situation)}</p>
          </Popover>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col lg:flex-row land:flex-row">
        {/* Court */}
        <div className="relative min-h-0 flex-1">
          <Stage
            scenario={whatIf ?? scenario}
            frozen={whatIfFrozen ?? run.frozen}
            showOverlays={showOverlays}
            camera={camera}
            focus={focus}
            vision={vision || locked}
            selected={selected}
            onSelect={setSelected}
            onEnd={whatIf ? undefined : run.onClipEnd}
            onDrag={whatIf ? (id, x, z) => setWhatIf((w) => (w ? movePlayer(w, run.dpId, id, x, z) : w)) : undefined}
          />
          {whatIf && (
            <div className="absolute left-3 top-14 z-20 sm:top-3">
              <WhatIfPanel base={scenario} edited={whatIf} dpId={run.dpId} off={off} def={def} onReset={() => setWhatIf(JSON.parse(JSON.stringify(scenario)))} onClose={() => { setWhatIf(null); setCamera(narrowInit ? 'behind' : 'court'); if (run.frozen) usePlayback.getState().load(staticClip(run.frozen), false); }} />
            </div>
          )}
          {/* Perspective bar: who you are looking through, step to the next player */}
          {(locked || tour) && focusP && (
            <div className="absolute right-3 top-14 z-10 flex items-center gap-1 rounded border border-white/10 bg-black/60 p-1 backdrop-blur sm:top-3">
              <button aria-label="previous player" onClick={() => { const i = scenario.players.findIndex((p) => p.id === focus); setFocus(scenario.players[(i + 9) % 10].id); }} className="h-8 w-8 rounded-sm text-white/80 hover:bg-white/10">‹</button>
              <span className="px-1 text-[12.5px]">
                <span className="text-white/55">{tr({ en: 'Eyes of', fr: 'Yeux de' })} </span>
                <span className={focusP.team === 'O' ? 'text-[#ff8f80]' : 'text-[#a9c1ff]'}>#{focusP.number}</span> {focusP.name}
              </span>
              <button aria-label="next player" onClick={() => { const i = scenario.players.findIndex((p) => p.id === focus); setFocus(scenario.players[(i + 1) % 10].id); }} className="h-8 w-8 rounded-sm text-white/80 hover:bg-white/10">›</button>
              {!tour && (
                <button onClick={() => setCamera(narrowInit ? 'behind' : 'court')} className="h-8 rounded-sm px-2 text-[12px] text-white/70 hover:bg-white/10">
                  {tr({ en: 'Exit', fr: 'Quitter' })}
                </button>
              )}
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-between p-3 sm:hidden">
            <div className="pointer-events-auto">
              <Scoreboard s={scenario} />
            </div>
          </div>
          <AnimatePresence>
            {selectedPlayer && (
              <div className="absolute left-3 top-14 z-10 sm:top-3">
                <PlayerCard p={selectedPlayer} scenario={scenario} onClose={() => setSelected(null)} onEyes={() => { lockOn(selectedPlayer.id, 'eyes'); setSelected(null); }} />
              </div>
            )}
          </AnimatePresence>
          <div className="absolute bottom-2 left-2 z-10 sm:bottom-3 sm:left-3" style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
            <Controls phase={run.phase} />
          </div>
          <div className="absolute right-2 top-2 z-10 flex flex-col items-end gap-1.5 sm:bottom-3 sm:right-3 sm:top-auto sm:flex-row land:!bottom-auto land:!top-2">
            {run.phase === 'feedback' && !whatIf && (
              <button onClick={() => { usePlayback.getState().pause(); setWhatIf(JSON.parse(JSON.stringify(scenario))); setCamera('overhead'); }} className="h-9 rounded border border-[#f2b33d]/40 bg-black/60 px-2.5 text-[12px] font-semibold text-[#f2b33d] backdrop-blur-sm hover:bg-white/10 sm:h-10 sm:px-3 sm:text-[12.5px]">
                {tr({ en: 'What if…', fr: 'Et si…' })}
              </button>
            )}
            {run.phase !== 'decide' && !whatIf && !locked && (
              <button onClick={startTour} className="h-9 rounded border border-white/10 bg-black/60 px-2.5 text-[12px] font-semibold text-white backdrop-blur-sm hover:bg-white/10 sm:h-10 sm:px-3 sm:text-[12.5px]">
                <span className="sm:hidden land:!inline">{tr({ en: 'Tour', fr: 'Tour' })}</span>
                <span className="hidden sm:inline land:!hidden">{tr({ en: 'Perspective tour', fr: 'Tour des perspectives' })}</span>
              </button>
            )}
          </div>
        </div>

        {/* Panel: right column on desktop, bottom sheet on phones */}
        <aside
          className={`thin-scroll relative z-10 shrink-0 overflow-y-auto border-white/[0.08] bg-[#10141b] lg:h-auto lg:w-[400px] lg:border-l xl:w-[430px] ${sheetOpen ? 'max-h-[44vh] sm:max-h-[40vh]' : 'max-h-[64px]'} border-t lg:max-h-none lg:border-t-0 land:!max-h-none land:w-[44%] land:border-l land:border-t-0`}
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <button onClick={() => setSheetOpen((o) => !o)} className="sticky top-0 z-10 flex w-full justify-center bg-[#10141b] pb-1 pt-2 lg:hidden land:hidden" aria-label="toggle panel">
            <span className="h-1 w-10 rounded-full bg-white/25" />
          </button>
          <div className="p-4 pt-2 lg:p-5">{panelBody}</div>
        </aside>
      </div>
    </div>
  );
}
