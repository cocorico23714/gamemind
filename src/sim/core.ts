/**
 * GameMind basketball simulation: core.
 *
 * The intelligence layer (offense.ts, defense.ts) decides what each player wants to do.
 * This file owns the physical world those decisions play out in:
 *  - a fixed 30 Hz clock, separate from rendering;
 *  - ten bodies with acceleration, top speed, turning and contact;
 *  - the ball: dribble, pass, shot, carom, loose ball;
 *  - a recorder that turns the simulation into the Clip format the 3D view already plays.
 *
 * Coordinates. The world is a full court: x across (−7.5…7.5), z along (0…28), one rim
 * at each end. The brains think in the "attack frame" of the team with the ball, where
 * the basket they attack is always at (0, 1.575) and their own baseline is at z = 28.
 */
import { COURT, clamp, dist } from '@/engine/court';
import { DEFENSE, OFFENSE } from '@/engine/difficulty';
import { hash } from '@/engine/rng';
import type { Anim, BallSeg, Bi, Clip, Key, Level, PlayerDef, Vec2 } from '@/engine/types';

export const DT = 1 / 30;
export const LENGTH = 28;
export const NEAR_RIM: Vec2 = { x: 0, z: COURT.rim.z };
export const FAR_RIM: Vec2 = { x: 0, z: LENGTH - COURT.rim.z };
export const RIM = COURT.rim; // in the attack frame

export type Side = 'A' | 'B';
export const other = (s: Side): Side => (s === 'A' ? 'B' : 'A');

export type DefSystem = 'man' | 'switch' | 'drop' | 'hedge' | 'blitz' | 'ice' | 'zone23' | 'zone32' | 'zone131' | 'zone122' | 'zone212' | 'zone113' | 'zoneBox1' | 'zoneDiamond1' | 'zoneTri2' | 'press221' | 'press1211' | 'pressure' | 'press';
export type OffSystem = '5out' | '4out1in' | '3out2in' | 'horns' | 'motion';
export type OffAction =
  | 'auto'
  | 'highPnR'
  | 'sidePnR'
  | 'emptyPnR'
  | 'pop'
  | 'slip'
  | 'spain'
  | 'dho'
  | 'pindown'
  | 'flare'
  | 'ucla'
  | 'postSplit'
  | 'duckIn'
  | 'hornsTwist'
  | 'hornsFlare'
  | 'ram'
  | 'drag'
  | 'doubleDrag'
  | 'zipper'
  | 'iverson'
  | 'floppy'
  | 'elevator'
  | 'hammer'
  | 'chicago'
  | 'stagger'
  | 'backscreen'
  | 'iso'
  | 'post'
  | 'giveGo'
  | 'cornerDrive'
  | 'wingDrive'
  | 'topDrive'
  | 'baselineDrive';
export type StartKind = 'set' | 'defRebound' | 'madeBasket' | 'steal' | 'break2on1' | 'break3on2';

export interface TeamConfig {
  players: PlayerDef[];
  name: Bi;
  offense: OffSystem;
  action: OffAction;
  defense: DefSystem;
  level: Level;
}

export interface SimConfig {
  teams: Record<Side, TeamConfig>;
  /** Who has the ball first. */
  first: Side;
  start: StartKind;
  seed: string;
  /** Drive direction for the drive actions: toward the baseline or the middle. */
  driveTo?: 'baseline' | 'middle';
}

/* ---------------- vectors ---------------- */

export const v = (x: number, z: number): Vec2 => ({ x, z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const add = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, z: a.z + b.z * k });
export const len = (a: Vec2) => Math.hypot(a.x, a.z);
export const norm = (a: Vec2): Vec2 => {
  const l = Math.hypot(a.x, a.z);
  return l < 1e-9 ? { x: 0, z: 0 } : { x: a.x / l, z: a.z / l };
};
export const lerp2 = (a: Vec2, b: Vec2, u: number): Vec2 => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
export const toward = (a: Vec2, b: Vec2, d: number): Vec2 => add(a, norm(sub(b, a)), d);
export const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z;
export const perp = (a: Vec2): Vec2 => ({ x: -a.z, z: a.x });
/** Distance from p to the segment ab, and where along it (0…1). */
export function segDist(p: Vec2, a: Vec2, b: Vec2): { d: number; u: number } {
  const ab = sub(b, a);
  const l2 = dot(ab, ab) || 1e-9;
  const u = clamp(dot(sub(p, a), ab) / l2);
  return { d: dist(p, add(a, ab, u)), u };
}

/* ---------------- agents ---------------- */

export interface Task {
  /** What he is doing, for the inspector (also an explanation key). */
  kind: string;
  /** Where he wants to be, attack frame. */
  to: Vec2;
  /** How he moves there. */
  gait: 'walk' | 'jog' | 'run' | 'sprint' | 'slide';
  /** What he looks at. */
  face: 'ball' | 'move' | 'rim' | Vec2;
  /** Pose to hold once there (screen, box, post, stance). */
  pose?: Anim;
}

export interface Why {
  key: string;
  vars?: Record<string, string | number>;
}

export interface Agent {
  id: string;
  side: Side;
  def: PlayerDef;
  p: Vec2; // world
  vel: Vec2; // world
  face: number; // world heading (radians, atan2(x, z))
  task: Task;
  why: Why;
  /** One-shot animation lock (shooting, passing, catching). */
  act: { anim: Anim; until: number } | null;
  /** Earliest time this player will make a new decision. */
  nextThink: number;
  /** Defensive assignment (current) and the original one. */
  man?: string;
  home?: string;
  /** Offensive slot in the formation. */
  slot?: string;
  /** Cooldown so cutters do not cut every half second. */
  cutUntil: number;
  /** Physical profile. */
  vmax: number;
  accel: number;
  slideMax: number;
}

export type BallState =
  | { mode: 'held'; holder: string; dribbling: boolean; since: number }
  | { mode: 'pass'; from: string; to: string; t0: number; t1: number; a: Vec2; b: Vec2; kind: 'chest' | 'bounce' | 'skip' | 'lob' | 'pocket' | 'kick' | 'dump'; steal?: string }
  | { mode: 'shot'; shooter: string; t0: number; t1: number; from: Vec2; made: boolean; pts: number; blocked?: string; rim: Vec2 }
  | { mode: 'loose'; t0: number; land: Vec2; landT: number; bounces: number }
  | { mode: 'dead'; until: number; next: 'inbound' | 'end' };

export interface LogLine {
  t: number;
  text: Bi;
  tone: 'off' | 'def' | 'neutral';
}

export interface Reason {
  t: number;
  why: Why;
  task: string;
}

export interface World {
  cfg: SimConfig;
  t: number;
  agents: Agent[];
  byId: Record<string, Agent>;
  ball: BallState;
  offense: Side;
  /** Which basket the offense attacks. */
  attack: 'near' | 'far';
  shotClock: number;
  score: Record<Side, number>;
  rand: () => number;
  /** Random generator state (kept on the world so a snapshot can be restored exactly). */
  rs: number;
  /** Phase of the possession. */
  phase: 'inbound' | 'advance' | 'set' | 'action' | 'attack' | 'shot' | 'rebound' | 'over';
  possessionStart: number;
  /** Free-form team memory (blackboards). */
  board: Record<Side, Record<string, unknown>>;
  log: LogLine[];
  marks: { t: number; dur: number; at: string; text: Bi; tone: 'off' | 'def' | 'neutral' }[];
  reasons: Record<string, Reason[]>;
  /** Possession result once it is over. */
  result?: { kind: 'made' | 'miss-def' | 'turnover' | 'violation'; by: Side; pts: number };
}

/* ---------------- frames ---------------- */

export function toA(w: World, p: Vec2): Vec2 {
  return w.attack === 'near' ? p : { x: -p.x, z: LENGTH - p.z };
}
export const toW = toA; // the mapping is its own inverse
export const posA = (w: World, id: string) => toA(w, w.byId[id].p);
export const offense = (w: World) => w.agents.filter((a) => a.side === w.offense);
export const defense = (w: World) => w.agents.filter((a) => a.side !== w.offense);
export function holder(w: World): string | null {
  return w.ball.mode === 'held' ? w.ball.holder : null;
}
/** Ball position, attack frame (where it is or where it is going for a pass in flight). */
export function ballA(w: World): Vec2 {
  const b = w.ball;
  if (b.mode === 'held') return posA(w, b.holder);
  if (b.mode === 'pass') {
    const u = clamp((w.t - b.t0) / Math.max(1e-6, b.t1 - b.t0));
    return lerp2(b.a, b.b, u);
  }
  if (b.mode === 'shot') return RIM;
  if (b.mode === 'loose') return b.land;
  return RIM;
}

/* ---------------- levels and bodies ---------------- */

export interface Brain {
  react: number;
  noise: number;
  /** Probability a helper/rotator does the right thing in time. */
  disc: number;
  helpDepth: number;
  rotations: boolean;
  find: number;
  spacing: number;
  cuts: boolean;
  screen: number;
  contest: number;
}

export function brain(w: World, a: Agent): Brain {
  const lvl = w.cfg.teams[a.side].level;
  const D = DEFENSE[lvl];
  const O = OFFENSE[lvl];
  const iq = (a.def.attrs.iq - 70) / 100; // −0.2…+0.25 around the level
  return {
    react: clamp(D.react * 0.55 - iq * 0.15, 0.08, 0.5),
    noise: clamp(0.22 - O.find * 0.18 - iq * 0.1, 0.02, 0.25),
    disc: clamp(0.45 + D.helpDepth * 0.5 + iq * 0.3, 0.3, 0.99),
    helpDepth: clamp(D.helpDepth + iq * 0.3, 0.1, 1),
    rotations: D.rotations || a.def.attrs.iq >= 85,
    find: clamp(O.find + iq * 0.3, 0.2, 0.98),
    spacing: clamp(O.spacing + iq * 0.2, 0.4, 1),
    cuts: O.cuts || a.def.attrs.iq >= 82,
    screen: O.screen,
    contest: D.contest,
  };
}

function physical(def: PlayerDef) {
  const s = def.attrs.speed / 100;
  const big = clamp((def.heightCm - 195) / 25); // 0 guard … 1 seven-footer
  return {
    vmax: 6.1 + s * 1.6 - big * 0.4,
    accel: 6.0 + s * 3.2 - big * 1.2,
    slideMax: 2.8 + s * 1.0 - big * 0.3,
  };
}

/* ---------------- setup ---------------- */

export function createWorld(cfg: SimConfig): World {
  const agents: Agent[] = [];
  for (const side of ['A', 'B'] as Side[]) {
    for (const def of cfg.teams[side].players) {
      agents.push({
        id: def.id,
        side,
        def,
        p: { x: 0, z: 10 },
        vel: { x: 0, z: 0 },
        face: Math.PI,
        task: { kind: 'idle', to: { x: 0, z: 10 }, gait: 'jog', face: 'ball' },
        why: { key: 'idle' },
        act: null,
        nextThink: 0,
        cutUntil: 0,
        ...physical(def),
      });
    }
  }
  const w: World = {
    cfg,
    t: 0,
    agents,
    byId: Object.fromEntries(agents.map((a) => [a.id, a])),
    ball: { mode: 'dead', until: 0, next: 'inbound' },
    offense: cfg.first,
    attack: 'near',
    shotClock: 24,
    score: { A: 0, B: 0 },
    rand: () => 0,
    rs: hash(cfg.seed),
    phase: 'set',
    possessionStart: 0,
    board: { A: {}, B: {} },
    log: [],
    marks: [],
    reasons: Object.fromEntries(agents.map((a) => [a.id, []])),
  };
  bindRand(w);
  return w;
}

/** Same generator as engine/rng, with its state on the world. */
export function bindRand(w: World) {
  w.rand = () => {
    let a = w.rs | 0;
    a = (a + 0x6d2b79f5) | 0;
    w.rs = a;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A deep copy of the world (for rewinding a decision). */
export function cloneWorld(w: World): World {
  const { rand: _r, ...rest } = w;
  void _r;
  const c = structuredClone(rest) as World;
  bindRand(c);
  return c;
}

/* ---------------- tasks and explanations ---------------- */

export function setTask(w: World, a: Agent, task: Task, why: Why) {
  const changed = a.task.kind !== task.kind || a.why.key !== why.key;
  a.task = task;
  a.why = why;
  if (changed) w.reasons[a.id].push({ t: w.t, why, task: task.kind });
}

export function say(w: World, text: Bi, tone: LogLine['tone'] = 'neutral') {
  w.log.push({ t: w.t, text, tone });
}

export function callout(w: World, id: string, text: Bi, tone: 'off' | 'def' | 'neutral') {
  const last = w.marks[w.marks.length - 1];
  if (last && last.at === id && last.text.en === text.en && w.t - last.t < 1.2) return;
  w.marks.push({ t: w.t, dur: 1.1, at: id, text, tone });
}

/* ---------------- movement controller ---------------- */

const GAIT: Record<Task['gait'], number> = { walk: 1.4, jog: 3.4, run: 5.6, sprint: 9, slide: 9 };

function wantedHeading(w: World, a: Agent): number | null {
  const f = a.task.face;
  let target: Vec2 | null = null;
  if (f === 'ball') target = toW(w, ballA(w));
  else if (f === 'rim') target = toW(w, RIM);
  else if (f === 'move') target = len(a.vel) > 0.6 ? add(a.p, a.vel) : null;
  else target = toW(w, f);
  if (!target) return null;
  const d = sub(target, a.p);
  if (len(d) < 0.05) return null;
  return Math.atan2(d.x, d.z);
}

/** Integrate one step: steer toward the task with an athlete's limits. */
export function moveAgents(w: World) {
  const n = w.agents.length;
  for (const a of w.agents) {
    if (a.act && (a.act.anim === 'shoot' || a.act.anim === 'pass' || a.act.anim === 'catch') && w.t < a.act.until) {
      // Feet planted while shooting, passing, catching: bleed off speed.
      a.vel = { x: a.vel.x * 0.75, z: a.vel.z * 0.75 };
    } else {
      const target = toW(w, a.task.to);
      const d = sub(target, a.p);
      const dl = len(d);
      const holderNow = holder(w) === a.id;
      let cap = Math.min(GAIT[a.task.gait], a.vmax * (a.task.gait === 'sprint' ? 1 : 0.94));
      if (a.task.gait === 'slide') cap = a.slideMax;
      if (holderNow) cap = Math.min(cap, a.vmax * 0.9);
      // Arrive: brake in time to stop on the spot.
      const brake = Math.sqrt(2 * a.accel * 0.9 * Math.max(0, dl - 0.08));
      const speed = dl < 0.08 ? 0 : Math.min(cap, brake);
      let want = dl < 1e-6 ? { x: 0, z: 0 } : { x: (d.x / dl) * speed, z: (d.z / dl) * speed };
      // Anticipate bodies ahead: bend the path around them, never through them.
      if (speed > 0.5) {
        const dir = norm(want);
        for (let j = 0; j < n; j++) {
          const o = w.agents[j];
          if (o === a) continue;
          const r = sub(o.p, a.p);
          const ahead = dot(r, dir);
          if (ahead <= 0 || ahead > 1.8) continue;
          const side = dot(r, perp(dir));
          if (Math.abs(side) > 0.75) continue;
          // Is the target just behind him? Then stop next to him instead (a screen, a box-out).
          if (dist(o.p, target) < 0.7) continue;
          const push = (0.75 - Math.abs(side)) * (1.8 - ahead) * 1.4;
          const away = side >= 0 ? -1 : 1;
          want = add(want, perp(dir), away * push * speed * 0.45);
        }
      }
      const dv = sub(want, a.vel);
      const dvl = len(dv);
      const maxDv = a.accel * DT;
      a.vel = dvl > maxDv ? add(a.vel, dv, maxDv / dvl) : want;
    }
    a.p = add(a.p, a.vel, DT);
    // Turn like a body, not a turret.
    const h = wantedHeading(w, a);
    if (h !== null) {
      let dh = h - a.face;
      while (dh > Math.PI) dh -= Math.PI * 2;
      while (dh < -Math.PI) dh += Math.PI * 2;
      const maxTurn = 7.5 * DT;
      a.face += clamp(dh, -maxTurn, maxTurn);
    }
  }
  separate(w);
  for (const a of w.agents) {
    a.p.x = clamp(a.p.x, -7.45, 7.45);
    a.p.z = clamp(a.p.z, -0.35, LENGTH + 0.35);
  }
}

/** Solid bodies: nobody stands inside anybody. The set screener and the ball keep their ground. */
function separate(w: World) {
  const hold = (a: Agent) => {
    let k = 1;
    const pose = a.act?.anim ?? (len(a.vel) < 0.3 ? a.task.pose : undefined);
    if (pose === 'screen') k = 6;
    else if (pose === 'post' || pose === 'box') k = 3;
    if (holder(w) === a.id) k *= 2;
    if (len(a.vel) < 0.4) k *= 1.5;
    return k;
  };
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < w.agents.length; i++)
      for (let j = i + 1; j < w.agents.length; j++) {
        const a = w.agents[i];
        const b = w.agents[j];
        const d = sub(b.p, a.p);
        let l = len(d);
        const min = 0.62;
        if (l >= min) continue;
        const nrm = l < 1e-4 ? { x: 1, z: 0 } : { x: d.x / l, z: d.z / l };
        if (l < 1e-4) l = 0;
        const pen = min - l;
        const ha = hold(a);
        const hb = hold(b);
        const ka = hb / (ha + hb);
        const kb = ha / (ha + hb);
        a.p = add(a.p, nrm, -pen * ka);
        b.p = add(b.p, nrm, pen * kb);
        // Contact takes speed out of both bodies.
        a.vel = add(a.vel, nrm, -Math.max(0, dot(a.vel, nrm)) * 0.6);
        b.vel = add(b.vel, nrm, -Math.min(0, dot(b.vel, nrm)) * 0.6);
      }
  }
}

/** What the body looks like this frame. */
export function animOf(w: World, a: Agent): Anim {
  if (a.act && w.t < a.act.until) return a.act.anim;
  const sp = len(a.vel);
  const isHolder = holder(w) === a.id;
  if (isHolder) {
    const b = w.ball as Extract<BallState, { mode: 'held' }>;
    return b.dribbling ? 'dribble' : sp > 0.5 ? 'dribble' : 'idle';
  }
  const onD = a.side !== w.offense;
  if (sp < 0.35) {
    if (a.task.pose && dist(toW(w, a.task.to), a.p) < 0.5) return a.task.pose;
    return onD ? 'stance' : 'idle';
  }
  // Moving with the chest turned away from the direction of travel: a slide.
  const mv = Math.atan2(a.vel.x, a.vel.z);
  let off = Math.abs(mv - a.face);
  while (off > Math.PI) off = Math.abs(off - Math.PI * 2);
  if (onD && off > 1.0 && sp < 4.2) return 'slide';
  if (a.task.kind === 'closeout' && sp > 2) return 'closeout';
  if (sp < 3.3) return 'jog';
  return 'run';
}

/* ---------------- recorder ---------------- */

export interface Recorder {
  t0: number;
  tracks: Record<string, Key[]>;
  ball: BallSeg[];
  lastAnim: Record<string, Anim>;
  every: number;
  tick: number;
}

export function recorder(w: World): Recorder {
  return { t0: w.t, tracks: Object.fromEntries(w.agents.map((a) => [a.id, []])), ball: [], lastAnim: {}, every: 2, tick: 0 };
}

export function record(w: World, r: Recorder, force = false) {
  r.tick++;
  const t = w.t - r.t0;
  for (const a of w.agents) {
    const anim = animOf(w, a);
    const tr = r.tracks[a.id];
    const changed = r.lastAnim[a.id] !== anim;
    if (force || changed || r.tick % r.every === 0) {
      const last = tr[tr.length - 1];
      if (last && Math.abs(last.t - t) < 1e-4) tr[tr.length - 1] = { t, p: { ...a.p }, anim };
      else tr.push({ t, p: { ...a.p }, anim });
      r.lastAnim[a.id] = anim;
    }
  }
}

/** Ball segments in clip time. Positions are world (the renderer uses world). */
export function ballSeg(r: Recorder, seg: BallSeg) {
  const last = r.ball[r.ball.length - 1];
  if (last && last.t1 > seg.t0) last.t1 = seg.t0;
  r.ball.push(seg);
}

export function toClip(w: World, r: Recorder): Clip & { reasons: Record<string, Reason[]>; log: LogLine[] } {
  const duration = Math.max(0.5, w.t - r.t0);
  const last = r.ball[r.ball.length - 1];
  if (last) last.t1 = Math.max(last.t1, duration + 1);
  const t0 = r.t0;
  return {
    duration,
    tracks: r.tracks,
    ball: r.ball,
    marks: w.marks.filter((m) => m.t >= t0).map((m) => ({ ...m, t: m.t - t0 })),
    reasons: Object.fromEntries(Object.entries(w.reasons).map(([id, rs]) => [id, rs.filter((x) => x.t >= t0 - 0.01).map((x) => ({ ...x, t: x.t - t0 }))])),
    log: w.log.filter((l) => l.t >= t0 - 0.01).map((l) => ({ ...l, t: l.t - t0 })),
  };
}
