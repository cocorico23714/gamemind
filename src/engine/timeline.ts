/**
 * Timeline compiler. Scenarios describe actions; this turns them into keyframes
 * for ten players and a ball. Nothing here knows about any specific scenario.
 */
import { COURT, dist, spot, toward } from './court';
import { DEFENSE } from './difficulty';
import { disguisePositions, freeze, type Frozen } from './resolve';
import { trackDefenders, type AnimWindow } from './choreo';
import type { Anim, BallSeg, Bi, Clip, Key, Level, Mark, PassType, Response, Scenario, SetupOp, Vec2 } from './types';

const SPEED: Partial<Record<Anim, number>> = { run: 5.2, jog: 3.2, slide: 2.8, dribble: 4.4, closeout: 4.6, screen: 3.2, post: 2.2, box: 2, contest: 3.5 };
const PASS_SPEED: Record<PassType, number> = { chest: 13, kick: 14, skip: 13.5, bounce: 9.5, lob: 8, pocket: 10, dump: 10 };

export class ClipBuilder {
  t = 0;
  private end = 0;
  tracks: Record<string, Key[]> = {};
  pos: Record<string, Vec2> = {};
  rest: Record<string, Anim> = {};
  busyUntil: Record<string, number> = {};
  ball: BallSeg[] = [];
  marks: Mark[] = [];
  holder: string | null;
  holdStart = 0;
  /** Players given explicit actions; everyone else is choreographed afterwards. */
  touched = new Set<string>();
  windows: AnimWindow[] = [];

  constructor(pos: Record<string, Vec2>, holder: string | null, teams: Record<string, 'O' | 'D'>) {
    this.holder = holder;
    for (const [id, p] of Object.entries(pos)) {
      this.pos[id] = { ...p };
      this.rest[id] = teams[id] === 'D' ? 'stance' : 'idle';
      this.tracks[id] = [{ t: 0, p: { ...p }, anim: id === holder ? 'dribble' : this.rest[id] }];
      this.busyUntil[id] = 0;
    }
  }

  private key(id: string, t: number, p: Vec2, anim: Anim) {
    const tr = this.tracks[id];
    const last = tr[tr.length - 1];
    if (last && Math.abs(last.t - t) < 1e-4) {
      last.p = { ...p };
      last.anim = anim;
    } else if (last && last.t > t) {
      // keep keys ordered: drop anything after t
      while (tr.length && tr[tr.length - 1].t > t) tr.pop();
      tr.push({ t, p: { ...p }, anim });
    } else tr.push({ t, p: { ...p }, anim });
    this.end = Math.max(this.end, t);
  }

  private restAnim(id: string): Anim {
    return id === this.holder ? 'dribble' : this.rest[id];
  }

  /** Move a player. Returns the time the move ends. */
  move(id: string, to: Vec2, anim: Anim = 'run', at = this.t, dur?: number): number {
    const from = this.pos[id];
    const start = Math.max(at, 0);
    const d = dist(from, to);
    const time = dur ?? Math.max(0.25, d / (SPEED[anim] ?? 4));
    this.touched.add(id);
    this.key(id, start, from, anim);
    this.key(id, start + time, to, anim === 'screen' ? 'screen' : this.restAnim(id));
    this.pos[id] = { ...to };
    this.busyUntil[id] = start + time;
    return start + time;
  }

  pose(id: string, anim: Anim, at = this.t, dur = 0.5): number {
    const p = this.pos[id];
    this.touched.add(id);
    this.key(id, at, p, anim);
    this.key(id, at + dur, p, anim);
    this.end = Math.max(this.end, at + dur);
    return at + dur;
  }

  /** Pose a scripted player, or only tint the animation of a choreographed one. */
  poseOrWindow(id: string, anim: Anim, at: number, dur: number) {
    if (this.touched.has(id)) return this.pose(id, anim, at, dur);
    this.windows.push({ id, t0: at, t1: at + dur, anim });
    this.end = Math.max(this.end, at + dur);
    return at + dur;
  }

  settleAnim(id: string, at: number) {
    this.key(id, at, this.pos[id], this.restAnim(id));
  }

  pass(from: string, to: string, type: PassType = 'chest', at = this.t): number {
    const a = this.pos[from];
    const b = this.pos[to];
    const flight = dist(a, b) / PASS_SPEED[type] + (type === 'lob' ? 0.35 : 0);
    if (this.holder) this.ball.push({ t0: this.holdStart, t1: at, type: 'hold', holder: this.holder });
    this.pose(from, 'pass', at, 0.3);
    this.ball.push({ t0: at, t1: at + flight, type: 'pass', from, to, pass: type });
    this.holder = to;
    this.holdStart = at + flight;
    this.key(to, at + flight, this.pos[to], 'catch');
    this.key(to, at + flight + 0.25, this.pos[to], this.restAnim(to));
    this.key(from, at + 0.3, this.pos[from], this.rest[from]);
    this.end = Math.max(this.end, at + flight + 0.25);
    return at + flight;
  }

  intercept(from: string, by: string, at = this.t): number {
    const a = this.pos[from];
    const b = this.pos[by];
    const flight = dist(a, b) / 12;
    if (this.holder) this.ball.push({ t0: this.holdStart, t1: at, type: 'hold', holder: this.holder });
    this.pose(from, 'pass', at, 0.3);
    this.ball.push({ t0: at, t1: at + flight, type: 'pass', from, to: by, pass: 'chest' });
    this.holder = by;
    this.holdStart = at + flight;
    this.key(by, at + flight, this.pos[by], 'catch');
    this.end = Math.max(this.end, at + flight + 0.6);
    return at + flight;
  }

  shoot(id: string, made: boolean, at = this.t): number {
    const release = at + 0.42;
    if (this.holder) this.ball.push({ t0: this.holdStart, t1: release, type: 'hold', holder: this.holder });
    this.pose(id, 'shoot', at, 0.75);
    const flight = 0.55 + dist(this.pos[id], COURT.rim) * 0.07;
    this.ball.push({ t0: release, t1: release + flight, type: 'shot', from: id, made });
    this.holder = null;
    this.key(id, at + 0.75, this.pos[id], this.rest[id]);
    this.end = Math.max(this.end, release + flight + 1.1);
    return release + flight;
  }

  mark(at: string, text: Bi, tone: Mark['tone'], t = this.t, dur = 1.6) {
    this.marks.push({ t, dur, at, text, tone });
  }

  /** Advance the cursor to the end of everything scheduled so far. */
  sync(): number {
    this.t = Math.max(this.t, this.end);
    return this.t;
  }

  wait(d: number) {
    this.t = this.sync() + d;
    this.end = Math.max(this.end, this.t);
  }

  build(extra = 0.2): Clip {
    const duration = Math.max(this.end, this.t) + extra;
    if (this.holder) this.ball.push({ t0: this.holdStart, t1: duration, type: 'hold', holder: this.holder });
    for (const [id, tr] of Object.entries(this.tracks)) {
      const last = tr[tr.length - 1];
      if (last.t < duration) tr.push({ t: duration, p: { ...this.pos[id] }, anim: last.anim });
    }
    return { duration, tracks: this.tracks, ball: this.ball, marks: this.marks };
  }
}

const teamsOf = (s: Scenario) => Object.fromEntries(s.players.map((p) => [p.id, p.team])) as Record<string, 'O' | 'D'>;

/** The lead-in: from the starting look to the decision freeze. */
export function setupClip(s: Scenario, off: Level, def: Level): { clip: Clip; frozen: Frozen } {
  const frozen = freeze(s, s.first, off, def);
  const start: Record<string, Vec2> = {};
  const disguise = disguisePositions(s, s.first, def);
  for (const p of s.players) {
    const ref = s.start?.[p.id];
    start[p.id] = disguise[p.id] ?? (ref ? spot(ref) : { ...frozen.pos[p.id] });
  }
  const holder = s.startBall ?? frozen.ball;
  const b = new ClipBuilder(start, holder, teamsOf(s));
  const runOp = (op: SetupOp, at: number): number => {
    switch (op.op) {
      case 'pass':
        return b.pass(op.from, op.to, op.pass ?? 'chest', at);
      case 'move':
        return b.move(op.id, spot(op.to), op.anim ?? 'run', at);
      case 'dribble':
        return b.move(op.id, spot(op.to), 'dribble', at);
      case 'screen': {
        const e = b.move(op.id, spot(op.at), 'run', at);
        return b.pose(op.id, 'screen', e, 0.6);
      }
      case 'wait':
        return at + op.dur;
      case 'together': {
        let e = at;
        for (const o of op.ops) e = Math.max(e, runOp(o, at));
        return e;
      }
    }
  };
  let t = 0.4;
  for (const op of s.setup) t = runOp(op, t);
  b.t = t;
  // Settle: everyone to the resolved freeze, defenders slide, the disguise drops late.
  const settleAt = b.sync();
  const scriptedD = new Set([...b.touched].filter((id) => frozen.players[id]?.team === 'D'));
  for (const p of s.players) {
    if (p.team === 'D' && !scriptedD.has(p.id)) continue; // choreographed below
    const to = frozen.pos[p.id];
    if (dist(b.pos[p.id], to) > 0.05) b.move(p.id, to, p.team === 'D' ? (dist(b.pos[p.id], to) > 2.5 ? 'run' : 'slide') : p.id === b.holder ? 'dribble' : 'jog', settleAt + (disguise[p.id] ? 0.35 : 0));
  }
  b.sync();
  if (b.t < 1.6) b.wait(1.6 - b.t); // give defenders time to find their men
  for (const p of s.players) b.settleAnim(p.id, b.t);
  const clip = b.build(0.3);
  const D = DEFENSE[def];
  trackDefenders(
    clip,
    frozen.players,
    s.players.filter((p) => p.team === 'D' && !scriptedD.has(p.id)).map((p) => p.id),
    { react: D.react * 0.6, helpDepth: D.helpDepth, endAt: frozen.pos },
  );
  return { clip, frozen };
}

export interface Outcome {
  resp: Response;
  made: boolean;
  turnover: boolean;
  advanced: boolean;
  stopped: boolean;
}

const MADE_MARK: Bi = { en: 'Score', fr: 'Panier' };
const MISS_MARK: Bi = { en: 'Miss', fr: 'Raté' };
const TOV_MARK: Bi = { en: 'Turnover', fr: 'Perte de balle' };
const HELP_MARK: Bi = { en: 'Help', fr: 'Aide' };
const OPEN_MARK: Bi = { en: 'Open', fr: 'Démarqué' };
const STOP_MARK: Bi = { en: 'Cut off', fr: 'Coupé' };

/** The consequence of a decision, built from the chosen response. */
export function consequenceClip(f: Frozen, out: Outcome, nextFrozen?: Frozen): Clip {
  const s = f.scenario;
  const b = new ClipBuilder(f.pos, f.ball, teamsOf(s));
  const D = DEFENSE[f.def];
  const r = out.resp;
  b.t = 0.15;
  const defenders = s.players.filter((p) => p.team === 'D').map((p) => p.id);
  const done = (extra: number, endAt?: Record<string, Vec2>) => {
    const clip = b.build(extra);
    trackDefenders(clip, f.players, defenders.filter((id) => !b.touched.has(id)), { react: D.react, helpDepth: D.helpDepth, endAt, windows: b.windows });
    return clip;
  };

  if (out.advanced && nextFrozen) {
    // The advantage held: pass first if the ball moves, then everyone flows into the next freeze.
    if (nextFrozen.ball !== f.ball) {
      b.pass(f.ball, nextFrozen.ball, 'chest', b.t);
      b.sync();
    }
    for (const p of s.players) {
      const to = nextFrozen.pos[p.id];
      if (!to || p.team === 'D') continue; // defenders rotate into the next look on their own
      const anim: Anim = p.id === f.ball ? 'dribble' : 'jog';
      b.move(p.id, to, anim, b.t, Math.max(0.9, dist(b.pos[p.id], to) / 4.6));
    }
    b.sync();
    for (const p of s.players) b.settleAnim(p.id, b.t);
    if (b.t < 1.4) b.wait(1.4 - b.t);
    return done(0.25, nextFrozen.pos);
  }

  const handler = f.ball;
  const onBall = f.guardOf[handler];

  if (out.stopped) {
    const t = toward(f.pos[handler], COURT.rim, 1.4);
    b.move(handler, t, 'dribble');
    if (onBall) b.move(onBall, toward(t, COURT.rim, 0.7), 'slide');
    b.sync();
    b.mark(onBall ?? handler, STOP_MARK, 'def');
    b.move(handler, toward(t, f.pos[handler], 1.6), 'dribble');
    b.sync();
    return done(0.4);
  }

  // 1. Drive phase.
  if (r.drive) {
    const target = r.drive;
    const stopAt = r.via === handler && r.actor !== handler ? toward(target, f.pos[handler], 0.6) : target;
    const end = b.move(handler, stopAt, 'dribble');
    if (onBall) b.move(onBall, toward(stopAt, f.pos[handler], 0.9), 'slide', b.t, end - b.t);
    if (r.helper) {
      const hp = toward(f.pos[r.helper], stopAt, Math.max(0, dist(f.pos[r.helper], stopAt) - 0.9));
      b.move(r.helper, hp, 'run', b.t + D.react, Math.max(0.3, end - b.t - D.react + 0.1));
      b.mark(r.helper, HELP_MARK, 'def', end - 0.3);
    }
    b.t = end;
  }

  // 2. Passes.
  let shooter = r.actor;
  if (r.via && r.via !== b.holder && b.holder) {
    b.pass(b.holder, r.via, 'chest', b.t);
    b.sync();
  }
  if (r.at && dist(b.pos[r.actor], r.at) > 0.6 && r.actor !== b.holder) {
    b.move(r.actor, r.at, 'run', b.t);
  }
  if (r.actor !== b.holder && b.holder) {
    if (out.turnover) {
      const mid = { x: (b.pos[b.holder].x + b.pos[r.actor].x) / 2, z: (b.pos[b.holder].z + b.pos[r.actor].z) / 2 };
      let thief = '';
      let best = Infinity;
      for (const p of s.players) if (p.team === 'D') {
        const d = dist(b.pos[p.id], mid);
        if (d < best) { best = d; thief = p.id; }
      }
      b.move(thief, mid, 'run', b.t, 0.35);
      b.intercept(b.holder, thief, b.t + 0.15);
      b.sync();
      b.mark(thief, TOV_MARK, 'def');
      b.move(thief, { x: mid.x * 0.6, z: 12.8 }, 'dribble');
      b.sync();
      return done(0.4);
    }
    const type: PassType = r.key === 'resp.kick' || r.key === 'resp.4v3' ? (Math.abs(b.pos[b.holder].x - b.pos[r.actor].x) > 8 ? 'skip' : 'kick') : r.key === 'resp.lob' ? 'lob' : r.key === 'resp.roll' ? 'pocket' : 'chest';
    const catchT = b.pass(b.holder, r.actor, type, Math.max(b.t, (b.busyUntil[r.actor] ?? 0) - 0.4));
    // Nearest defender closes out during the flight.
    const near = s.players.filter((p) => p.team === 'D' && p.id !== r.helper).map((p) => ({ id: p.id, d: dist(b.pos[p.id], b.pos[r.actor]) })).sort((a, z) => a.d - z.d)[0];
    if (near) {
      const gap = 0.6 + (1 - D.contest) * 1.4 + (r.p > 0.5 ? 0.4 : 0);
      const to = toward(b.pos[r.actor], COURT.rim, gap);
      b.move(near.id, to, 'closeout', b.t + D.react * 0.6, Math.max(0.35, catchT - b.t + 0.3));
    }
    if (r.p * r.pts >= 1.15) b.mark(r.actor, OPEN_MARK, 'off', b.t);
    b.t = catchT + 0.25;
  } else if (out.turnover) {
    b.mark(handler, TOV_MARK, 'def');
    if (onBall) b.move(onBall, b.pos[handler], 'run', b.t, 0.4);
    b.sync();
    return done(0.5);
  } else {
    // Shooter is the handler: closest defender contests.
    const near = s.players.filter((p) => p.team === 'D').map((p) => ({ id: p.id, d: dist(b.pos[p.id], b.pos[shooter]) })).sort((a, z) => a.d - z.d)[0];
    if (near && near.d > 0.8) b.move(near.id, toward(b.pos[shooter], COURT.rim, 0.7 + (1 - D.contest)), 'contest', b.t, 0.5);
  }

  // 3. Shot.
  b.sync();
  const nearShooter = s.players.filter((p) => p.team === 'D').map((p) => ({ id: p.id, d: dist(b.pos[p.id], b.pos[shooter]) })).sort((a, z) => a.d - z.d)[0];
  if (nearShooter && nearShooter.d < 2.2) b.poseOrWindow(nearShooter.id, 'contest', b.t + 0.2, 0.6);
  const landT = b.shoot(shooter, out.made, b.t);
  // Bigs box out under the rim.
  for (const p of s.players) {
    if (p.id === shooter) continue;
    if (dist(b.pos[p.id], COURT.rim) < 3.6 && (p.pos === 'C' || p.pos === 'PF')) {
      if (p.team === 'D') b.poseOrWindow(p.id, 'box', landT - 0.4, 1.0);
      else b.pose(p.id, 'box', landT - 0.4, 1.0);
    }
  }
  b.mark(shooter, out.made ? MADE_MARK : MISS_MARK, out.made ? 'off' : 'neutral', landT, 1.4);
  b.sync();
  return done(0.2);
}

/** Recompute frozen positions for the next decision (used after an advance). */
export const freezeNext = (s: Scenario, id: string, off: Level, def: Level) => freeze(s, id, off, def);
