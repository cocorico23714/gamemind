/**
 * The concept framework.
 *
 * A concept is a piece of basketball written the way a coach teaches it:
 *  - roles (who does what: ball handler, screener, corner spacers; on defense the
 *    ball handler's defender, the screener's defender, the low man, the nail...);
 *  - where it happens on the floor;
 *  - steps, each with what every role does and what has to happen before the next one;
 *  - the defense's answer, coverage by coverage;
 *  - reads: the moments where the ball handler (or the user) chooses what comes next.
 *
 * The director runs the active concept every tick. Players with a role do what the step
 * says. Everyone else follows the free-play rules, which already read distance to the
 * ball, to the ball handler and to the ball handler's defender.
 */
import type { Anim, Bi, Vec2 } from '@/engine/types';
import { callout, posA, setTask, type Agent, type Recorder, type Task, type Why, type World } from '@/sim/core';
import { measure, type Measures } from './measure';

export interface Intent {
  to: Vec2;
  gait: Task['gait'];
  face: Task['face'];
  pose?: Anim;
  why: Why;
}

/** One option at a read. The user can pick it; the model scores it. */
export interface Choice {
  id: string;
  kind: 'shoot' | 'drive' | 'pass' | 'hold' | 'move';
  label: Bi;
  /** Why it is (or is not) a good idea, in one sentence. */
  detail: Bi;
  /** Expected points (the model's estimate). */
  ev: number;
  to?: string;
  side?: 'baseline' | 'middle' | 'left' | 'right';
  pass?: 'chest' | 'bounce' | 'skip' | 'lob' | 'pocket' | 'kick' | 'dump';
  /** Concept-specific move (reject, re-screen, post entry...). */
  move?: string;
}

export interface Decision {
  /** World time of the read. */
  t: number;
  who: string;
  /** What the defense did, so the user knows what he is reading. */
  read: Bi;
  options: Choice[];
  /** The option the model would pick. */
  best: string;
  /** Which pass of the possession this is (0 before the first pass). */
  passNo: number;
}

export interface PlayState {
  concept: string;
  variant: string;
  step: string;
  t0: number;
  /** When the current step started. */
  ts: number;
  /** Offensive roles → player ids. */
  roles: Record<string, string>;
  /** Defensive roles → player ids (filled by the concept as the defense reacts). */
  droles: Record<string, string>;
  /** +1: the action goes to the offense's right; −1 to the left. */
  side: number;
  coverage: string;
  data: Record<string, unknown>;
  /** Defensive intents for this tick, applied after the free defense. */
  dIntent: Record<string, Intent>;
  /** Offensive players the concept moved this tick (free play leaves them alone). */
  busy: Record<string, true>;
}

export interface Ctx {
  w: World;
  r: Recorder;
  M: Measures;
  P: PlayState;
  /** Time in the current step, and since the concept started. */
  el: number;
  total: number;
  /** Move an offensive player (by role or id). */
  O(roleOrId: string, i: Intent): void;
  /** Move a defensive player (by id). */
  D(id: string, i: Intent): void;
  pos(id: string): Vec2;
  /** Change step. */
  to(step: string): void;
  end(): void;
  say(id: string, text: Bi, tone?: 'off' | 'def'): void;
}

export interface ConceptSpec {
  /** Coach's description, step by step, used by the app and the explanations. */
  summary: Bi;
  roles: Record<string, Bi>;
  defenseRoles: Record<string, Bi>;
  steps: { id: string; title: Bi; text: Bi }[];
  coverages: Record<string, Bi>;
  reads: Bi[];
}

export interface Concept {
  id: string;
  family: string;
  name: Bi;
  variants: Record<string, Bi>;
  spec: ConceptSpec;
  /** Pick the players and the side. Null when the concept cannot run from here. */
  cast(w: World, variant: string, H: string): Omit<PlayState, 'step' | 't0' | 'ts' | 'dIntent' | 'busy' | 'concept' | 'variant'> | null;
  first: string;
  steps: Record<string, (c: Ctx) => void>;
  /** Free-play rules can ask the concept where a non-role offensive player should space. */
  spacing?: (c: Ctx, a: Agent) => Intent | null;
}

const REGISTRY: Record<string, Concept> = {};
export function register(c: Concept) {
  REGISTRY[c.id] = c;
}
export const conceptOf = (id: string) => REGISTRY[id];
export const concepts = () => Object.values(REGISTRY);

type Boards = { play?: PlayState };
export const playOf = (w: World): PlayState | undefined => (w.board[w.offense] as Boards).play;

export function startPlay(w: World, conceptId: string, variant: string, H: string): boolean {
  const C = REGISTRY[conceptId];
  if (!C) return false;
  const cast = C.cast(w, variant, H);
  if (!cast) return false;
  (w.board[w.offense] as Boards).play = { ...cast, concept: conceptId, variant, step: C.first, t0: w.t, ts: w.t, dIntent: {}, busy: {} };
  return true;
}

export function endPlay(w: World) {
  (w.board[w.offense] as Boards).play = undefined;
}

function ctx(w: World, r: Recorder, P: PlayState): Ctx {
  const M = measure(w);
  const c: Ctx = {
    w,
    r,
    M,
    P,
    el: w.t - P.ts,
    total: w.t - P.t0,
    O(roleOrId, i) {
      const id = P.roles[roleOrId] ?? roleOrId;
      const a = w.byId[id];
      if (!a || a.side !== w.offense) return;
      P.busy[id] = true;
      setTask(w, a, { kind: i.why.key, to: i.to, gait: i.gait, face: i.face, pose: i.pose }, i.why);
    },
    D(id, i) {
      if (!w.byId[id] || w.byId[id].side === w.offense) return;
      P.dIntent[id] = i;
    },
    pos: (id) => posA(w, P.roles[id] ?? id),
    to(step) {
      P.step = step;
      P.ts = w.t;
      c.el = 0;
    },
    end() {
      endPlay(w);
    },
    say(id, text, tone = 'off') {
      callout(w, P.roles[id] ?? id, text, tone);
    },
  };
  return c;
}

/** Offense phase: run the active concept's current step. Returns the ids it moved. */
export function directOffense(w: World, r: Recorder): Record<string, true> {
  const P = playOf(w);
  if (!P) return {};
  const C = REGISTRY[P.concept];
  P.busy = {};
  P.dIntent = {};
  const c = ctx(w, r, P);
  C.steps[P.step]?.(c);
  return playOf(w) ? P.busy : {};
}

/** Defense phase: the concept's defensive answers override the free defense. */
export function directDefense(w: World) {
  const P = playOf(w);
  if (!P) return;
  for (const [id, i] of Object.entries(P.dIntent)) {
    const a = w.byId[id];
    if (!a) continue;
    setTask(w, a, { kind: i.why.key, to: i.to, gait: i.gait, face: i.face, pose: i.pose }, i.why);
  }
}

/** Free-play spacing hint for a non-role player while a concept runs. */
export function spacingHint(w: World, r: Recorder, a: Agent): Intent | null {
  const P = playOf(w);
  if (!P) return null;
  const C = REGISTRY[P.concept];
  if (!C.spacing || Object.values(P.roles).includes(a.id)) return null;
  return C.spacing(ctx(w, r, P), a);
}
