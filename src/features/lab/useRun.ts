import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DecisionEval, Grade, Level, OptionEval, Scenario } from '@/engine/types';
import { evaluateDecision } from '@/engine/evaluate';
import { freeze, type Frozen } from '@/engine/resolve';
import { ClipBuilder, consequenceClip, setupClip, type Outcome } from '@/engine/timeline';
import { sampleOutcome } from '@/engine/play';
import { rng } from '@/engine/rng';
import { TIMER } from '@/engine/difficulty';
import { usePlayback } from '@/three/playback';
import { useProgress } from '@/state/progress';

export type Phase = 'setup' | 'scout' | 'decide' | 'playing' | 'feedback' | 'compare';

export interface Choice {
  optionId: string;
  eval: OptionEval | null;
  outcome: Outcome | null;
  timedOut: boolean;
}

export interface RunStep {
  dpId: string;
  grade: Grade;
}

export function staticClip(f: Frozen) {
  const teams = Object.fromEntries(f.scenario.players.map((p) => [p.id, p.team])) as Record<string, 'O' | 'D'>;
  return new ClipBuilder(f.pos, f.ball, teams).build(0.15);
}

const GRADE_VAL: Record<Grade, number> = { excellent: 1, good: 0.85, acceptable: 0.7, risky: 0.4, poor: 0.15 };

export function useRun(scenario: Scenario, off: Level, def: Level, opts: { record: boolean; onDecision?: (g: Grade) => void }) {
  const load = usePlayback((s) => s.load);
  const [phase, setPhase] = useState<Phase>('setup');
  const [dpId, setDpId] = useState(scenario.first);
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const [evalr, setEvalr] = useState<DecisionEval | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [steps, setSteps] = useState<RunStep[]>([]);
  const [deadline, setDeadline] = useState<number | null>(null);
  const recordDecision = useProgress((s) => s.recordDecision);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const userTeam = scenario.players.find((p) => p.id === scenario.user)?.team ?? 'O';
  const timerLevel = userTeam === 'O' ? def : off;
  const windowSec = TIMER[timerLevel];

  const start = useCallback(() => {
    const { clip, frozen: f } = setupClip(scenario, off, def);
    setDpId(scenario.first);
    setFrozen(f);
    setEvalr(evaluateDecision(scenario, scenario.first, off, def));
    setChoice(null);
    setCompareId(null);
    setSteps([]);
    setDeadline(null);
    setPhase('setup');
    load(clip, true);
  }, [scenario, off, def, load]);

  useEffect(() => {
    start();
  }, [start]);

  const enterDecide = useCallback(() => {
    setPhase('decide');
    setDeadline(windowSec ? Date.now() + windowSec * 1000 : null);
  }, [windowSec]);

  /** Timed levels pause on a scouting step; the clock starts when the user is ready. */
  const enterRead = useCallback(() => {
    if (windowSec) {
      setPhase('scout');
      setDeadline(null);
    } else enterDecide();
  }, [windowSec, enterDecide]);

  const [previewId, setPreviewId] = useState<string | null>(null);
  const previewRef = useRef<string | null>(null);
  const frozenRef = useRef<Frozen | null>(null);
  frozenRef.current = frozen;

  const onClipEnd = useCallback(() => {
    const p = phaseRef.current;
    if (p === 'setup') enterRead();
    else if (p === 'playing') setPhase('feedback');
    else if ((p === 'decide' || p === 'scout') && previewRef.current && frozenRef.current) {
      // The preview is over: back to the frozen picture, the question still open.
      previewRef.current = null;
      setPreviewId(null);
      load(staticClip(frozenRef.current), false);
    }
  }, [enterRead, load]);

  const dp = scenario.decisions[dpId];
  const optionLabel = (id: string) => dp?.options.find((o) => o.id === id);

  const record = useCallback(
    (oe: OptionEval | null, out: Outcome | null, optionId: string, grade: Grade) => {
      setSteps((s) => [...s, { dpId, grade }]);
      opts.onDecision?.(grade);
      if (!opts.record || !evalr) return;
      const o = dp.options.find((x) => x.id === optionId);
      const concepts = [...(o?.concepts ?? []), ...scenario.concepts];
      recordDecision(
        {
          at: Date.now(),
          scenario: scenario.id,
          decision: dpId,
          option: optionId,
          grade,
          ev: oe?.ev ?? 0,
          bestEv: evalr.bestEv,
          made: out && !out.advanced && !out.stopped && !out.turnover ? out.made : out?.turnover ? false : null,
          off,
          def,
          mode: scenario.mode,
        },
        concepts,
      );
    },
    [dp, dpId, evalr, off, def, scenario, recordDecision, opts],
  );

  const choose = useCallback(
    (optionId: string) => {
      if (phaseRef.current !== 'decide' || !evalr || !frozen) return;
      previewRef.current = null;
      setPreviewId(null);
      const oe = evalr.options.find((o) => o.optionId === optionId)!;
      const out = sampleOutcome(oe, rng(`${scenario.id}:${dpId}:${optionId}:${attempt}:${Math.random()}`));
      const nextId = oe.next ?? oe.cont;
      const next = out.advanced && nextId ? freeze(scenario, nextId, off, def) : undefined;
      const clip = consequenceClip(frozen, out, next);
      setChoice({ optionId, eval: oe, outcome: out, timedOut: false });
      setDeadline(null);
      setPhase('playing');
      load(clip, true);
      record(oe, out, optionId, oe.grade);
    },
    [evalr, frozen, scenario, dpId, attempt, off, def, load, record],
  );

  // Decision window
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (phase !== 'decide' || !deadline) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [phase, deadline]);
  useEffect(() => {
    if (phase === 'decide' && deadline && now >= deadline) {
      setChoice({ optionId: '__timeout', eval: null, outcome: null, timedOut: true });
      setDeadline(null);
      setPhase('feedback');
      record(null, null, '__timeout', 'poor');
    }
  }, [now, deadline, phase, record]);
  const remaining = deadline ? Math.max(0, (deadline - now) / 1000) : null;

  /**
   * Before answering: watch what an option is (the action itself, cut before its result),
   * so the choice is made on what you saw, not on the wording. The clock waits meanwhile.
   */
  const preview = useCallback(
    (optionId: string) => {
      const p = phaseRef.current;
      if ((p !== 'decide' && p !== 'scout') || !evalr || !frozen) return;
      const oe = evalr.options.find((o) => o.optionId === optionId);
      if (!oe) return;
      const out = sampleOutcome(oe, rng(`preview:${scenario.id}:${dpId}:${optionId}`));
      const full = consequenceClip(frozen, { ...out, advanced: false });
      // Show the move starting and the first reaction, not how it ends.
      const cut = Math.min(full.duration, Math.max(1.1, Math.min(1.9, full.duration * 0.55)));
      const shotSeg = full.ball.find((b) => b.type === 'shot');
      const clip = { ...full, duration: shotSeg ? Math.min(cut, shotSeg.t0 + 0.28) : cut };
      previewRef.current = optionId;
      setPreviewId(optionId);
      setDeadline((d) => (d ? d + clip.duration * 1000 + 600 : d));
      load(clip, true);
    },
    [evalr, frozen, scenario, dpId, load],
  );

  /** Watch what another option would have produced (not recorded). */
  const watch = useCallback(
    (optionId: string) => {
      if (!evalr || !frozen) return;
      const oe = evalr.options.find((o) => o.optionId === optionId)!;
      const out = sampleOutcome(oe, rng(`watch:${scenario.id}:${dpId}:${optionId}:${attempt}`));
      const nextId = oe.next ?? oe.cont;
      const next = out.advanced && nextId ? freeze(scenario, nextId, off, def) : undefined;
      setCompareId(optionId);
      setPhase('compare');
      load(consequenceClip(frozen, { ...out, advanced: out.advanced && !!next }, next), true);
    },
    [evalr, frozen, scenario, dpId, attempt, off, def, load],
  );

  const replayMine = useCallback(() => {
    if (!choice?.eval || !choice.outcome || !frozen) return;
    const nid = choice.eval.next ?? choice.eval.cont;
    const next = choice.outcome.advanced && nid ? freeze(scenario, nid, off, def) : undefined;
    setCompareId(null);
    setPhase('compare');
    load(consequenceClip(frozen, choice.outcome, next), true);
  }, [choice, frozen, scenario, off, def, load]);

  /** After an advantage, continue to the next read. */
  const advance = useCallback(() => {
    const nextId = choice?.eval?.next ?? choice?.eval?.cont;
    if (!nextId) return;
    const f = freeze(scenario, nextId, off, def);
    setDpId(nextId);
    setFrozen(f);
    setEvalr(evaluateDecision(scenario, nextId, off, def));
    setChoice(null);
    setCompareId(null);
    load(staticClip(f), false);
    enterRead();
  }, [choice, scenario, off, def, load, enterRead]);

  const retry = useCallback(() => {
    setAttempt((a) => a + 1);
    start();
  }, [start]);

  const runScore = useMemo(() => (steps.length ? steps.reduce((s, x) => s + GRADE_VAL[x.grade], 0) / steps.length : 0), [steps]);
  const canAdvance = !!(choice?.outcome?.advanced && (choice.eval?.next || choice.eval?.cont));

  /** Skip the lead-in and go straight to the read. */
  const skipSetup = useCallback(() => {
    if (phaseRef.current !== 'setup') return;
    const pb = usePlayback.getState();
    if (pb.clip) pb.setT(pb.clip.duration);
    pb.pause();
    enterRead();
  }, [enterRead]);

  const actor = dp?.actor ?? scenario.user;
  return { preview, previewId, phase, dp, dpId, frozen, evalr, choice, compareId, steps, runScore, remaining, windowSec, onClipEnd, choose, watch, replayMine, advance, retry, canAdvance, optionLabel, ready: enterDecide, skipSetup, actor };
}
