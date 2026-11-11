/**
 * The brain's eyes: for every player, every tick, the measurements a coach would use to say
 * where he should be. Concepts and the free-play rules read these, never raw positions.
 *
 * All positions are in the attack frame (rim at (0, 1.575), offense attacking toward z = 0).
 */
import { dist, distToRim, isThree } from '@/engine/court';
import type { Vec2 } from '@/engine/types';
import { RIM, ballA, holder, posA, type World } from '@/sim/core';

export type Region =
  | 'rim' // restricted area
  | 'dunker' // baseline, just outside the lane
  | 'post' // block / mid-post
  | 'short-corner'
  | 'paint'
  | 'elbow'
  | 'mid' // inside the arc, none of the above
  | 'corner' // corner three
  | 'wing'
  | 'slot'
  | 'top'
  | 'deep' // well beyond the arc
  | 'backcourt';

export function region(p: Vec2): Region {
  const ax = Math.abs(p.x);
  if (p.z > 14) return 'backcourt';
  const r = distToRim(p);
  if (r < 1.25) return 'rim';
  if (isThree(p)) {
    if (r > 9) return 'deep';
    if (ax > 5.6 && p.z < 3.3) return 'corner';
    if (ax > 3.6) return 'wing';
    if (ax > 1.6) return 'slot';
    return 'top';
  }
  if (p.z < 2.0 && ax > 1.7 && ax < 3.4) return 'dunker';
  if (ax < 2.45 && p.z < 5.8) return ax > 1.6 && p.z < 4.2 ? 'post' : 'paint';
  if (p.z < 3.2 && ax >= 3.4) return 'short-corner';
  if (ax > 1.4 && ax < 3.4 && p.z >= 5.0 && p.z < 7.0) return 'elbow';
  return 'mid';
}

export interface Rel {
  id: string;
  off: boolean;
  p: Vec2;
  region: Region;
  /** Distance to the ball, to the ball handler, and to the ball handler's defender. */
  dBall: number;
  dHandler: number;
  dBallDef: number;
  /** 0 = has the ball, 1 = one pass away, 2 = two or more passes away (offense: himself; defense: his man). */
  passes: 0 | 1 | 2;
  /** On the side of the floor the ball is on. */
  strong: boolean;
  /** Defender: whom he guards. Offense: who guards him. */
  man?: string;
  dMan: number;
  /** Offense: how open he is (metres to the nearest defender). */
  space: number;
}

export interface Measures {
  ball: Vec2;
  handler: string | null;
  ballDef: string | null;
  rel: Record<string, Rel>;
}

/** Who guards whom: the defensive board's assignments when there are any, else the nearest. */
export function matchups(w: World): Record<string, string> {
  const dside = w.offense === 'A' ? 'B' : 'A';
  const man = (w.board[dside] as { man?: Record<string, string> }).man ?? {};
  const out: Record<string, string> = {};
  for (const d of w.agents) {
    if (d.side !== dside) continue;
    if (man[d.id]) out[d.id] = man[d.id];
  }
  return out;
}

function passesAway(w: World, id: string, H: string | null, ball: Vec2): 0 | 1 | 2 {
  if (H === id) return 0;
  const p = posA(w, id);
  const d = dist(p, ball);
  // One pass away: a direct, short-to-medium pass on the ball's side or right next to it.
  // A skip across the floor or to the far corner is two passes away.
  const sameSide = Math.sign(p.x) === Math.sign(ball.x) || Math.abs(ball.x) < 1.6 || Math.abs(p.x) < 1.6;
  if (d < 4.2) return 1;
  if (sameSide && d < 7.6) return 1;
  return 2;
}

export function measure(w: World): Measures {
  const H = holder(w);
  const ball = ballA(w);
  const m = matchups(w);
  const guardOf: Record<string, string> = {};
  for (const [d, o] of Object.entries(m)) guardOf[o] = d;
  const ballDef = H ? (guardOf[H] ?? null) : null;
  const hp = H ? posA(w, H) : ball;
  const bdp = ballDef ? posA(w, ballDef) : hp;
  const rel: Record<string, Rel> = {};
  for (const a of w.agents) {
    const off = a.side === w.offense;
    const p = posA(w, a.id);
    const manId = off ? guardOf[a.id] : m[a.id];
    const ref = off ? a.id : (manId ?? a.id);
    let space = 9;
    if (off) {
      for (const d of w.agents) if (d.side !== w.offense) space = Math.min(space, dist(posA(w, d.id), p));
    }
    rel[a.id] = {
      id: a.id,
      off,
      p,
      region: region(p),
      dBall: dist(p, ball),
      dHandler: dist(p, hp),
      dBallDef: dist(p, bdp),
      passes: off ? passesAway(w, a.id, H, ball) : manId ? passesAway(w, manId, H, ball) : 2,
      strong: Math.abs(ball.x) < 1.2 || Math.sign(posA(w, ref).x) === Math.sign(ball.x),
      man: manId,
      dMan: manId ? dist(p, posA(w, manId)) : 9,
      space,
    };
  }
  return { ball, handler: H, ballDef, rel };
}

/** The weak-side defender closest to the baseline: the low man who protects the rim. */
export function lowMan(w: World, M: Measures, not: string[] = []): string | null {
  const cands = Object.values(M.rel).filter((r) => !r.off && r.man && !r.strong && !not.includes(r.id) && r.man !== M.handler);
  cands.sort((a, b) => posA(w, a.man!).z - posA(w, b.man!).z);
  return cands[0]?.id ?? null;
}

/** The defender whose man is at the top or weak slot: he sits at the nail. */
export function nailMan(w: World, M: Measures, not: string[] = []): string | null {
  const cands = Object.values(M.rel).filter((r) => !r.off && r.man && !not.includes(r.id) && r.man !== M.handler && r.passes >= 1);
  cands.sort((a, b) => Math.abs(posA(w, a.man!).x) + posA(w, a.man!).z * 0.2 - (Math.abs(posA(w, b.man!).x) + posA(w, b.man!).z * 0.2));
  // Prefer someone whose man is above the free-throw line.
  const high = cands.filter((r) => posA(w, r.man!).z > 5.5);
  return (high[0] ?? cands[0])?.id ?? null;
}

export const rimDist = (p: Vec2) => dist(p, RIM);
