/**
 * The simulator: one call per possession. The world carries over from one possession
 * to the next, so the game is continuous: a missed shot becomes a rebound, becomes
 * a fast break, becomes the next half-court set.
 */
import { COURT } from '@/engine/court';
import type { Clip, Vec2 } from '@/engine/types';
import '@/brain/concepts/ballscreen';
import '@/brain/concepts/offscreen';
import '@/brain/concepts/postup';
import { exploreOf, setExplore } from '@/brain/decide';
import type { Decision } from '@/brain/play';
import {
  DT,
  cloneWorld,
  RIM,
  createWorld,
  moveAgents,
  record,
  recorder,
  toClip,
  toW,
  ballSeg,
  type LogLine,
  type Recorder,
  type Reason,
  type SimConfig,
  type Side,
  type World,
} from './core';
import { copyMemory, remember, thinkDefense } from './defense';
import { changePossession, stepBall, strip } from './game';
import { FORMATIONS, drivePlacement, thinkOffense } from './offense';

export type { SimConfig, Side } from './core';
export type { Choice, Decision } from '@/brain/play';

export interface Possession {
  clip: Clip & { reasons: Record<string, Reason[]>; log: LogLine[] };
  offense: Side;
  result: World['result'];
  score: Record<Side, number>;
  /** Score when the possession started, and the clip time a basket counted (if any). */
  scoreBefore: Record<Side, number>;
  scoredAt?: number;
  /** Which basket the offense attacked (for the camera). */
  attack: 'near' | 'far';
}

export class Simulation {
  w: World;
  constructor(cfg: SimConfig) {
    this.w = createWorld(cfg);
    place(this.w);
  }

  /** The starting picture, before anything moves (for the setup screen). */
  preview(): Clip {
    const w = this.w;
    const r = recorder(w);
    if (w.ball.mode === 'held') ballSeg(r, { t0: 0, t1: 60, type: 'hold', holder: w.ball.holder });
    record(w, r, true);
    w.t += 0.5;
    record(w, r, true);
    const c = toClip(w, r);
    w.t -= 0.5;
    return c;
  }

  /** Play until the ball changes hands (or 40 s), and return that possession. */
  next(): Possession {
    this.begin();
    const out = this.advance();
    return out.possession!;
  }

  /* ---------------- explore: stop at every read ---------------- */

  private cur?: { r: Recorder; start: number; off: Side; attack: 'near' | 'far'; scoreBefore: Record<Side, number>; done: boolean };

  /** Turn explore mode on: the simulation stops at each read and waits for choose(). */
  setExplore(on: boolean, perfect = false) {
    setExplore(this.w, on || perfect ? { on, perfect, asked: {}, passNo: 0, history: [] } : undefined);
  }

  /** Start a possession (explore mode: call advance() after). */
  begin() {
    const w = this.w;
    const E = exploreOf(w);
    if (E) {
      E.asked = {};
      E.passNo = 0;
      E.history = [];
      E.pending = undefined;
      E.forced = undefined;
    }
    const r = recorder(w);
    this.cur = { r, start: w.t, off: w.offense, attack: w.attack, scoreBefore: { ...w.score }, done: false };
    w.result = undefined;
    if (w.ball.mode === 'held') ballSeg(r, { t0: 0, t1: 60, type: 'hold', holder: w.ball.holder });
    else {
      const p = toW(w, { x: 0.3, z: 27.0 });
      ballSeg(r, { t0: 0, t1: 60, type: 'free', pts: [{ t: 0, x: p.x, y: 0.13, z: p.z }] });
    }
    record(w, r, true);
  }

  /** Run until the next read (explore) or the end of the possession. */
  advance(): { clip: Possession['clip']; decision?: Decision; possession?: Possession } {
    const w = this.w;
    const c = this.cur!;
    const r = c.r;
    const tick = () => {
      remember(w);
      thinkOffense(w, r);
      thinkDefense(w);
      {
        // A trap that poked the ball away.
        const db = w.board[w.offense === 'A' ? 'B' : 'A'] as { pressSteal?: string };
        if (db.pressSteal && w.ball.mode === 'held') {
          const thief = db.pressSteal;
          db.pressSteal = undefined;
          const victim = w.byId[w.ball.holder].def.name.split(' ').slice(-1)[0];
          const who = w.byId[thief].def.name.split(' ').slice(-1)[0];
          strip(w, r, thief, { en: `${who} pokes the ball away from ${victim} in the trap.`, fr: `${who} arrache le ballon à ${victim} dans la prise à deux.` });
        }
      }
      moveAgents(w);
      w.t += DT;
      stepBall(w, r);
      record(w, r);
    };
    while (w.t - c.start < 40) {
      tick();
      const E = exploreOf(w);
      if (E?.pending && E.on) {
        record(w, r, true);
        const { key: _k, ...d } = E.pending;
        void _k;
        return { clip: toClip(w, r), decision: { ...d, t: d.t - r.t0 } };
      }
      if (w.offense !== c.off) break;
      if (w.ball.mode === 'held' && w.shotClock <= 0) {
        w.result = { kind: 'violation', by: c.off, pts: 0 };
        w.log.push({ t: w.t, text: { en: 'Shot-clock violation.', fr: 'Violation des 24 secondes.' }, tone: 'def' });
        changePossession(w, c.off === 'A' ? 'B' : 'A', 'violation');
        break;
      }
    }
    // Hold the last frame a moment so the change of possession reads.
    for (let i = 0; i < 6; i++) tick();
    record(w, r, true);
    c.done = true;
    const clip = toClip(w, r);
    const madeLine = clip.log.find((l) => l.text.en.startsWith('Good!'));
    const possession = { clip, offense: c.off, result: w.result, score: { ...w.score }, scoreBefore: c.scoreBefore, scoredAt: madeLine?.t, attack: c.attack };
    return { clip, possession };
  }

  /** Answer the pending read with one of its options. */
  choose(id: string) {
    const E = exploreOf(this.w);
    if (!E?.pending) return;
    E.forced = { key: E.pending.key, id };
    E.pending = undefined;
    const who = this.w.byId[E.forced.key.split('@')[0]];
    for (const a of this.w.agents) a.nextThink = Math.min(a.nextThink, this.w.t);
    void who;
  }

  /** Everything needed to come back to this exact moment. */
  snapshot(): SimSnapshot {
    const w2 = cloneWorld(this.w);
    copyMemory(this.w, w2);
    return { w: w2, cur: this.cur ? structuredClone(this.cur) : undefined };
  }

  restore(s: SimSnapshot) {
    const w2 = cloneWorld(s.w);
    copyMemory(s.w, w2);
    this.w = w2;
    this.cur = s.cur ? structuredClone(s.cur) : undefined;
  }

  /** From a snapshot, how the model would play the rest of the possession (every read perfect). */
  static modelWay(s: SimSnapshot): Possession {
    const sim = Object.create(Simulation.prototype) as Simulation;
    sim.restore(s);
    setExplore(sim.w, { on: false, perfect: true, asked: {}, passNo: exploreOf(sim.w)?.passNo ?? 0, history: [] });
    const E = exploreOf(sim.w)!;
    E.pending = undefined;
    return sim.advance().possession!;
  }
}

export interface SimSnapshot {
  w: World;
  cur?: Simulation['cur'];
}

/** Starting positions for the chosen situation. */
function place(w: World) {
  const cfg = w.cfg;
  const A = cfg.first;
  const B: Side = A === 'A' ? 'B' : 'A';
  const setOffense = (side: Side) => {
    w.offense = side;
    w.attack = side === 'A' ? 'near' : 'far';
  };
  const formation = (side: Side) => FORMATIONS[cfg.teams[side].offense].slots;
  const putOffense = (side: Side) => {
    const slots = formation(side);
    const offs = w.agents.filter((a) => a.side === side);
    const keys = Object.keys(slots);
    const prefer = FORMATIONS[cfg.teams[side].offense].prefer;
    const used = new Set<string>();
    for (const a of offs) {
      const s = (prefer[a.def.pos] ?? []).find((k) => !used.has(k)) ?? keys.find((k) => !used.has(k))!;
      used.add(s);
      a.p = toW(w, slots[s]);
      a.slot = s;
    }
  };
  const putDefense = (side: Side, offSide: Side) => {
    for (const d of w.agents.filter((a) => a.side === side)) {
      const man = d.def.guards && w.byId[d.def.guards]?.side === offSide ? w.byId[d.def.guards] : w.agents.find((o) => o.side === offSide && o.def.pos === d.def.pos)!;
      const mp = toW(w, { x: 0, z: 0 }); // placeholder to keep types
      void mp;
      const ma = w.attack === 'near' ? man.p : { x: -man.p.x, z: 28 - man.p.z };
      const g = { x: ma.x + (RIM.x - ma.x) * 0.18, z: ma.z + (RIM.z - ma.z) * 0.18 };
      d.p = toW(w, g);
      d.face = Math.atan2(man.p.x - d.p.x, man.p.z - d.p.z);
    }
  };
  const pg = (side: Side) => w.agents.find((a) => a.side === side && a.def.pos === 'PG')!;
  const c = (side: Side) => w.agents.find((a) => a.side === side && a.def.pos === 'C')!;

  switch (cfg.start) {
    case 'set': {
      setOffense(A);
      putOffense(A);
      const drive = drivePlacement(cfg.teams[A].action, 1);
      let handler = pg(A);
      if (drive) {
        // The driver starts at the named spot with the ball.
        // A wing or guard drives; the one standing nearest that spot swaps with him.
        const offs = w.agents.filter((a) => a.side === A);
        const near = [...offs].sort((x, y) => dist2(toWinv(w, x.p), drive) - dist2(toWinv(w, y.p), drive))[0];
        const act = cfg.teams[A].action;
        const wings = offs.filter((a) => (act === 'topDrive' ? a.def.pos === 'PG' : a.def.pos === 'SF' || a.def.pos === 'SG'));
        handler = near.def.pos === 'SF' || near.def.pos === 'SG' || (act === 'topDrive' && near.def.pos === 'PG') ? near : wings.sort((x, y) => y.def.attrs.handle - x.def.attrs.handle)[0] ?? near;
        if (handler !== near) {
          const tmp = handler.p;
          near.p = tmp;
          const ts = handler.slot;
          handler.slot = near.slot;
          near.slot = ts;
        }
        handler.p = toW(w, drive);
      }
      putDefense(B, A);
      w.ball = { mode: 'held', holder: handler.id, dribbling: true, since: 0 };
      w.phase = 'set';
      w.board[A] = { setAt: 0 };
      w.board[B] = {};
      break;
    }
    case 'defRebound': {
      // B just missed at its basket; A's center has the rebound.
      setOffense(B);
      putOffense(B);
      putDefense(A, B);
      const big = c(A);
      big.p = toW(w, { x: 0.8, z: 2.4 });
      w.ball = { mode: 'held', holder: big.id, dribbling: false, since: 0 };
      changePossession(w, A, 'rebound');
      w.byId[big.id].act = { anim: 'catch', until: 0.4 };
      break;
    }
    case 'steal': {
      setOffense(B);
      putOffense(B);
      putDefense(A, B);
      const thief = w.agents.find((a) => a.side === A && a.def.pos === 'SG')!;
      thief.p = toW(w, { x: 3.6, z: 7.6 });
      w.ball = { mode: 'held', holder: thief.id, dribbling: true, since: 0 };
      changePossession(w, A, 'steal');
      break;
    }
    case 'break2on1':
    case 'break3on2': {
      // A just stole it at midcourt and runs with numbers: the count is set, the rest chase.
      setOffense(B);
      putOffense(B);
      putDefense(A, B);
      const three = cfg.start === 'break3on2';
      const by = (side: Side, pos: string) => w.agents.find((a) => a.side === side && a.def.pos === pos)!;
      const runner = by(A, three ? 'PG' : 'SG');
      changePossession(w, A, 'steal');
      const put = (a: (typeof w.agents)[number], x: number, z: number) => {
        a.p = toW(w, { x, z });
        a.vel = { x: 0, z: 0 };
      };
      if (three) {
        put(runner, 0.5, 15.5);
        put(by(A, 'SG'), 6.2, 14.6);
        put(by(A, 'SF'), -6.2, 14.9);
        put(by(A, 'PF'), -2.2, 20.5);
        put(by(A, 'C'), 2.6, 22.5);
        put(by(B, 'PG'), 0.3, 9.6);
        put(by(B, 'SF'), -0.2, 4.6);
        put(by(B, 'SG'), 3.4, 18.6);
        put(by(B, 'PF'), -3.2, 21.2);
        put(by(B, 'C'), 1.2, 23.4);
      } else {
        put(runner, 1.6, 15.2);
        put(by(A, 'PG'), -4.8, 14.6);
        put(by(A, 'SF'), 5.6, 20.2);
        put(by(A, 'PF'), -2.4, 21.6);
        put(by(A, 'C'), 1.8, 23.2);
        put(by(B, 'PG'), 0.2, 8.2);
        put(by(B, 'SG'), 3.0, 18.4);
        put(by(B, 'SF'), -3.4, 19.4);
        put(by(B, 'PF'), -1.2, 22.0);
        put(by(B, 'C'), 2.4, 24.0);
      }
      w.ball = { mode: 'held', holder: runner.id, dribbling: true, since: 0 };
      break;
    }
    case 'madeBasket': {
      // B just scored at its basket; A takes it out.
      setOffense(B);
      putOffense(B);
      putDefense(A, B);
      changePossession(w, A, 'made');
      w.ball = { mode: 'dead', until: Infinity, next: 'end' };
      void pg;
      break;
    }
  }
  for (const a of w.agents) a.task = { kind: 'idle', to: w.attack === 'near' ? a.p : { x: -a.p.x, z: 28 - a.p.z }, gait: 'jog', face: 'ball' };
  void COURT;
}

const toWinv = (w: World, p: Vec2) => (w.attack === 'near' ? p : { x: -p.x, z: 28 - p.z });
const dist2 = (a: Vec2, b: Vec2) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
