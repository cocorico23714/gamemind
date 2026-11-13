/**
 * Timeline compiler. Scenarios describe actions; this turns them into keyframes
 * for ten players and a ball. Nothing here knows about any specific scenario.
 */
import { COURT, dist, spot, toward, shotArc } from './court';
import { DEFENSE } from './difficulty';
import { disguisePositions, freeze, type Frozen } from './resolve';
import { trackDefenders, type AnimWindow } from './choreo';
import { applySpacing, holderAt } from './spacing';
import { inferCoverage, offBallScreen, pickAndRoll, type PnrCast } from './pnr';
import type { Anim, BallSeg, Bi, Clip, Key, Level, Mark, PassType, Response, Scenario, SetupOp, Vec2 } from './types';

/** Cruise speed for each way of moving, m/s. */
const SPEED: Partial<Record<Anim, number>> = { run: 5.4, jog: 3.2, slide: 2.6, dribble: 4.6, closeout: 5.2, screen: 3.2, post: 2.2, box: 2, contest: 3.5 };
/** Fastest a player can go in each, m/s. A forced move that would need more arrives late instead. */
const VMAX: Partial<Record<Anim, number>> = { run: 7.4, jog: 4.4, slide: 3.6, dribble: 6.4, closeout: 7.0, screen: 4.4, post: 3, box: 3, contest: 5 };
/** Acceleration of an athlete from a standstill, m/s². */
const ACCEL = 7.5;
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
  /** Pairs meant to make contact (a screen, a trap), allowed to touch. */
  contacts: [string, string][] = [];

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

  /**
   * A new action that starts while the player is still travelling interrupts the old
   * one where he actually is at that moment, instead of teleporting him to its end.
   */
  private interrupt(id: string, t: number) {
    if ((this.busyUntil[id] ?? 0) <= t + 1e-3) return;
    const tr = this.tracks[id];
    let p = tr[tr.length - 1].p;
    let anim = tr[tr.length - 1].anim;
    for (let i = 0; i < tr.length - 1; i++) {
      if (t >= tr[i].t && t <= tr[i + 1].t) {
        const u = (t - tr[i].t) / Math.max(1e-6, tr[i + 1].t - tr[i].t);
        p = { x: tr[i].p.x + (tr[i + 1].p.x - tr[i].p.x) * u, z: tr[i].p.z + (tr[i + 1].p.z - tr[i].p.z) * u };
        anim = tr[i].anim;
        break;
      }
    }
    while (tr.length > 1 && tr[tr.length - 1].t > t) tr.pop();
    tr.push({ t, p: { ...p }, anim });
    this.pos[id] = { ...p };
    this.busyUntil[id] = t;
  }

  /** Move a player. Returns the time the move ends. */
  move(id: string, to: Vec2, anim: Anim = 'run', at = this.t, dur?: number): number {
    this.interrupt(id, Math.max(at, 0));
    const from = this.pos[id];
    const start = Math.max(at, 0);
    const d = dist(from, to);
    if (d < 0.02) return this.pose(id, anim === 'contest' || anim === 'box' ? anim : this.restAnim(id), start, dur ?? 0.2);
    // Arms go up for a contest only on arrival; on the way he runs.
    const arrive: Anim | null = anim === 'contest' || anim === 'box' ? anim : null;
    if (arrive) anim = d > 1.2 ? 'closeout' : 'slide';
    // A defender asked to cover ground faster than he can shuffle turns and runs.
    if (dur !== undefined && anim === 'slide' && d / Math.max(0.05, dur) > 3.2) anim = 'run';
    const v = SPEED[anim] ?? 4;
    // Starting and stopping cost time: a body reaches cruise speed in about v/a seconds.
    const natural = Math.max(0.3, d / v + Math.min(v / ACCEL, Math.sqrt(d / ACCEL)));
    const time = dur !== undefined ? Math.max(dur, (d / (VMAX[anim] ?? 6)) * 1.5, 0.2) : natural;
    this.touched.add(id);
    this.key(id, start, from, anim);
    this.key(id, start + time, to, arrive ?? (anim === 'screen' ? 'screen' : this.restAnim(id)));
    this.pos[id] = { ...to };
    this.busyUntil[id] = start + time;
    return start + time;
  }

  /**
   * Travel through waypoints without stopping at each one: accelerate once, carry
   * speed through the turns (the sampler curves them), decelerate once at the end.
   */
  path(id: string, pts: Vec2[], anim: Anim = 'run', at = this.t, speeds: number[] = []): number {
    this.interrupt(id, Math.max(at, 0));
    if (pts.length && dist(pts[0], this.pos[id]) < 1.2) pts = [{ ...this.pos[id] }, ...pts.slice(1)];
    const way = pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 0.08);
    if (dist(way[0], this.pos[id]) > 0.08) way.unshift({ ...this.pos[id] });
    if (way.length < 2) return this.pose(id, this.restAnim(id), at, 0.2);
    this.touched.add(id);
    let t = Math.max(at, 0);
    this.key(id, t, way[0], anim);
    for (let i = 1; i < way.length; i++) {
      const d = dist(way[i - 1], way[i]);
      const v = Math.min(speeds[i - 1] ?? SPEED[anim] ?? 4, VMAX[anim] ?? 6);
      let dt = d / v;
      if (i === 1) dt += Math.min(0.5 * v / ACCEL, Math.sqrt(d / ACCEL));
      if (i === way.length - 1) dt += Math.min(0.5 * v / ACCEL, Math.sqrt(d / ACCEL));
      t += Math.max(0.15, dt);
      this.key(id, t, way[i], i === way.length - 1 ? this.restAnim(id) : anim);
    }
    this.pos[id] = { ...way[way.length - 1] };
    this.busyUntil[id] = t;
    return t;
  }

  pose(id: string, anim: Anim, at = this.t, dur = 0.5): number {
    this.interrupt(id, at);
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
    // Lead the receiver: the ball arrives as he arrives, never before he gets there.
    if ((this.busyUntil[to] ?? 0) > at + flight) at = this.busyUntil[to] - flight;
    if ((this.busyUntil[from] ?? 0) > at) at = this.busyUntil[from];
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
    // He picks it off when he gets there, not before.
    if ((this.busyUntil[by] ?? 0) > at + flight) at = this.busyUntil[by] - flight;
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
    const flight = shotArc(dist(this.pos[id], COURT.rim)).flight;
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

/** Handler, screener and their defenders, plus the low man, for a pick-and-roll. */
function castOf(s: Scenario, f: Frozen, handler: string, screener: string): PnrCast {
  const guard = (o: string) => s.players.find((p) => p.team === 'D' && p.guards === o)?.id;
  const lows = Object.entries(f.dp.defense).filter(([, d]) => d.role === 'low').map(([id]) => id);
  const sp = f.pos[screener];
  const low = lows.sort((a, z) => dist(f.pos[a], COURT.rim) - dist(f.pos[z], COURT.rim))[0];
  void sp;
  return { handler, screener, hd: guard(handler), sd: guard(screener), low };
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
  // A pick-and-roll in the setup starts before the screen: the handler on the far side
  // of it with his man in front of him, the big with the screener.
  for (let i = 0; i < s.setup.length - 1; i++) {
    const op = s.setup[i];
    const nx = s.setup[i + 1];
    if (op.op !== 'screen' || nx.op !== 'together' || !holder) continue;
    const drib = nx.ops.find((o) => o.op === 'dribble' && o.id === holder);
    if (!drib || drib.op !== 'dribble') continue;
    const sc = spot(op.at);
    const ex = spot(drib.to);
    const ax = sc.x - COURT.rim.x;
    const az = sc.z - COURT.rim.z;
    const al = Math.hypot(ax, az) || 1;
    const away = { x: ax / al, z: az / al };
    const e = { x: ex.x - sc.x, z: ex.z - sc.z };
    const ea = e.x * away.x + e.z * away.z;
    let lat = { x: e.x - away.x * ea, z: e.z - away.z * ea };
    const ll = Math.hypot(lat.x, lat.z);
    lat = ll < 0.2 ? { x: Math.sign(ex.x - sc.x || 1), z: 0 } : { x: lat.x / ll, z: lat.z / ll };
    const guard = (o: string) => s.players.find((p) => p.team === 'D' && p.guards === o)?.id;
    if (!s.start?.[holder]) start[holder] = { x: Math.max(-6.8, Math.min(6.8, sc.x - lat.x * 1.3 + away.x * 0.85)), z: Math.min(12.5, sc.z - lat.z * 1.3 + away.z * 0.85) };
    const hd = guard(holder);
    if (hd && !s.start?.[hd]) start[hd] = toward(start[holder], COURT.rim, 1.0);
    const sd = guard(op.id);
    if (sd && !s.start?.[sd]) start[sd] = toward(start[op.id], COURT.rim, 1.5);
    break;
  }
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
  for (let i = 0; i < s.setup.length; i++) {
    const op = s.setup[i];
    const nx = s.setup[i + 1];
    // A screen followed by the handler dribbling off it is a pick-and-roll: stage it.
    if (op.op === 'screen' && nx?.op === 'together' && b.holder) {
      const drib = nx.ops.find((o) => o.op === 'dribble' && o.id === b.holder);
      const sMove = nx.ops.find((o) => o.op === 'move' && o.id === op.id);
      if (drib && drib.op === 'dribble') {
        const cast = castOf(s, frozen, b.holder, op.id);
        const screenAt = spot(op.at);
        const r = pickAndRoll(b, cast, {
          coverage: inferCoverage(frozen.pos, cast, screenAt),
          screenAt,
          exitTo: spot(drib.to),
          action: sMove && sMove.op === 'move' ? (dist(spot(sMove.to), COURT.rim) > 6.2 ? 'pop' : 'roll') : 'stay',
          screenerTo: sMove && sMove.op === 'move' ? spot(sMove.to) : undefined,
          at: t,
        });
        for (const o of nx.ops) if (o !== drib && o !== sMove) runOp(o, t);
        t = Math.max(r.tEnd, r.sEnd);
        i++;
        continue;
      }
    }
    t = runOp(op, t);
  }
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
  applySpacing(clip, { pinEnd: true, holderAt: (t) => holderAt(clip, t), contact: b.contacts });
  return { clip, frozen };
}

export interface Outcome {
  /** The option that was chosen (lets the clip stage coverages and actions). */
  option?: string;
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
    applySpacing(clip, { pinEnd: !!endAt, holderAt: (t) => holderAt(clip, t), contact: b.contacts });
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

  // A coverage call: the pick-and-roll is played out with that coverage first.
  const chosen = out.option ? f.dp.options.find((o) => o.id === out.option) : undefined;
  if (chosen?.action.kind === 'coverage' && !out.stopped) {
    const offense = s.players.filter((p) => p.team === 'O' && p.id !== handler).map((p) => p.id);
    const bigs = offense.filter((id) => (f.players[id].pos === 'C' || f.players[id].pos === 'PF') && dist(f.pos[id], f.pos[handler]) < 3.6);
    const screener = (bigs.length ? bigs : offense).sort((a, z) => dist(f.pos[a], f.pos[handler]) - dist(f.pos[z], f.pos[handler]))[0];
    const cast = castOf(s, f, handler, screener);
    const k = r.key;
    const action = k === 'resp.pop' ? 'pop' : k === 'resp.shortroll' || k === 'resp.4v3' ? 'shortroll' : 'roll';
    const sAt = f.pos[screener];
    let exitTo: Vec2 | undefined;
    if (r.actor === handler && r.shot === 'pullup3') {
      const away = { x: sAt.x - COURT.rim.x, z: sAt.z - COURT.rim.z };
      const l = Math.hypot(away.x, away.z) || 1;
      const side = Math.sign(sAt.x - f.pos[handler].x || 1);
      exitTo = { x: sAt.x + side * 1.5 + (away.x / l) * 0.35, z: sAt.z + (away.z / l) * 0.35 };
    } else if (r.actor === handler && r.shot === 'pullup2' && r.at) exitTo = r.at;
    const screenerTo = r.actor === screener && r.at ? r.at : undefined;
    const res = pickAndRoll(b, cast, { coverage: chosen.action.coverage, action, screenerTo, exitTo, at: b.t });
    if (k === 'resp.postsmall') b.pose(screener, 'post', res.sEnd, 0.8);
    b.t = res.tEnd + 0.05;
  }

  // An off-ball screen: the cutter comes off it, his defender chases the chosen way.
  if (chosen?.action.kind === 'chase' && !out.stopped) {
    const me = s.user;
    const X = f.players[me]?.guards;
    if (X) {
      const screener = s.players.filter((p) => p.team === 'O' && p.id !== X && p.id !== f.ball).map((p) => p.id).sort((a, z) => dist(f.pos[a], f.pos[X]) - dist(f.pos[z], f.pos[X]))[0];
      const sd = f.guardOf[screener];
      const cutTo = r.actor === X && r.at ? r.at : spot('rightWing');
      const res = offBallScreen(b, { cutter: X, screener, xd: me, sd }, chosen.action.style, cutTo, b.t);
      if (r.actor === screener && r.at) {
        b.move(screener, r.at, 'run', res.tq + 0.2);
        b.pose(screener, 'post', b.busyUntil[screener], 0.8);
      }
      b.t = Math.max(b.t, res.tq);
    }
  }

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
    // A finish or a pull-up away from where he stands: he drives there first.
    if (!r.drive && r.at && r.shot && r.shot !== 'three' && r.shot !== 'pullup3' && dist(b.pos[shooter], r.at) > 1.2) {
      const target = r.shot === 'rim' ? toward(r.at, b.pos[shooter], 0.5) : r.at;
      const gd = s.players.filter((p) => p.team === 'D').map((p) => p.id).sort((a, z) => dist(b.pos[a], b.pos[shooter]) - dist(b.pos[z], b.pos[shooter]))[0];
      const end = b.move(shooter, target, 'dribble', b.t);
      if (gd && dist(b.pos[gd], b.pos[shooter]) < 2.5) b.move(gd, toward(target, b.pos[gd], 0.75), 'run', b.t + D.react * 0.5, end - b.t - D.react * 0.3);
      b.t = end;
    }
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
