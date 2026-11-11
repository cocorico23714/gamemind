/**
 * The simulator: one call per possession. The world carries over from one possession
 * to the next, so the game is continuous: a missed shot becomes a rebound, becomes
 * a fast break, becomes the next half-court set.
 */
import { COURT } from '@/engine/court';
import type { Clip, Vec2 } from '@/engine/types';
import {
  DT,
  RIM,
  createWorld,
  moveAgents,
  record,
  recorder,
  toClip,
  toW,
  ballSeg,
  type LogLine,
  type Reason,
  type SimConfig,
  type Side,
  type World,
} from './core';
import { remember, thinkDefense } from './defense';
import { changePossession, stepBall } from './game';
import { FORMATIONS, drivePlacement, thinkOffense } from './offense';

export type { SimConfig, Side } from './core';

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
    const w = this.w;
    const scoreBefore = { ...w.score };
    const r = recorder(w);
    const off = w.offense;
    const attack = w.attack;
    w.result = undefined;
    // Ball segment for the starting state.
    if (w.ball.mode === 'held') ballSeg(r, { t0: 0, t1: 60, type: 'hold', holder: w.ball.holder });
    else {
      const p = toW(w, { x: 0.3, z: 27.0 });
      ballSeg(r, { t0: 0, t1: 60, type: 'free', pts: [{ t: 0, x: p.x, y: 0.13, z: p.z }] });
    }
    record(w, r, true);
    const start = w.t;
    while (w.t - start < 40) {
      remember(w);
      thinkOffense(w, r);
      thinkDefense(w);
      moveAgents(w);
      w.t += DT;
      stepBall(w, r);
      record(w, r);
      if (w.offense !== off) break;
      if (w.ball.mode === 'held' && w.shotClock <= 0) {
        w.result = { kind: 'violation', by: off, pts: 0 };
        w.log.push({ t: w.t, text: { en: 'Shot-clock violation.', fr: 'Violation des 24 secondes.' }, tone: 'def' });
        changePossession(w, off === 'A' ? 'B' : 'A', 'violation');
        break;
      }
    }
    // Hold the last frame a moment so the change of possession reads.
    for (let i = 0; i < 6; i++) {
      remember(w);
      thinkOffense(w, r);
      thinkDefense(w);
      moveAgents(w);
      w.t += DT;
      stepBall(w, r);
      record(w, r);
    }
    record(w, r, true);
    const clip = toClip(w, r);
    const madeLine = clip.log.find((l) => l.text.en.startsWith('Good!'));
    return { clip, offense: off, result: w.result, score: { ...w.score }, scoreBefore, scoredAt: madeLine?.t, attack };
  }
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
