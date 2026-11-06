/**
 * Pick-and-roll choreography. One function stages the action the way it happens on
 * a real floor, for any coverage:
 *
 *  1. The screener arrives, squares up and plants his feet on the ball defender.
 *  2. The handler sets his man up, then comes off shoulder to shoulder, downhill.
 *  3. The ball defender is hit, then goes over the top (or under, or switches).
 *  4. The big shows the coverage: sits in a drop, hedges and recovers, blitzes, switches.
 *  5. The screener opens to the ball and rolls, pops or short-rolls once the handler
 *     has cleared him, never before.
 *  6. The low man tags the roller.
 */
import { COURT, clamp, dist, lerp, toward } from './court';
import type { ClipBuilder } from './timeline';
import type { Vec2 } from './types';

export type Coverage = 'drop' | 'hedge' | 'switch' | 'blitz' | 'ice' | 'over' | 'under';
export type ScreenerAction = 'roll' | 'pop' | 'shortroll' | 'slip' | 'stay';

export interface PnrCast {
  handler: string;
  screener: string;
  /** Defender on the ball. */
  hd?: string;
  /** Screener's defender (the big). */
  sd?: string;
  /** Low man who tags the roller. */
  low?: string;
}

export interface PnrPlan {
  coverage: Coverage;
  /** Where the screen is set (defaults to the screener's position). */
  screenAt?: Vec2;
  /** Where the handler finishes his dribble off the screen. */
  exitTo?: Vec2;
  action: ScreenerAction;
  /** Where the screener ends up (roll/pop target). */
  screenerTo?: Vec2;
  /** Start time. */
  at: number;
}

const R = COURT.rim;
const norm = (v: Vec2): Vec2 => {
  const l = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / l, z: v.z / l };
};
const add = (a: Vec2, b: Vec2, k = 1): Vec2 => ({ x: a.x + b.x * k, z: a.z + b.z * k });
const onFloor = (p: Vec2): Vec2 => ({ x: clamp(p.x, -7.2, 7.2), z: clamp(p.z, 0.4, 13.4) });

/** Stage the action. Returns the time the handler has turned the corner and the geometry. */
export function pickAndRoll(b: ClipBuilder, cast: PnrCast, plan: PnrPlan) {
  const H = cast.handler;
  const S = cast.screener;
  const h0 = { ...b.pos[H] };
  const s = plan.screenAt ?? { ...b.pos[S] };
  // Directions: "away" points from the rim through the screen, "lat" is the way the
  // handler travels across the screen.
  const away = norm({ x: s.x - R.x, z: s.z - R.z });
  const rel = { x: s.x - h0.x, z: s.z - h0.z };
  const along = rel.x * away.x + rel.z * away.z;
  let lat = norm({ x: rel.x - away.x * along, z: rel.z - away.z * along });
  if (Math.hypot(rel.x - away.x * along, rel.z - away.z * along) < 0.25) lat = norm({ x: Math.sign(s.x || 1), z: 0 });
  if (plan.exitTo) {
    const e = { x: plan.exitTo.x - s.x, z: plan.exitTo.z - s.z };
    if (e.x * lat.x + e.z * lat.z < -0.3) lat = { x: -lat.x, z: -lat.z };
  }
  const toRim = { x: -away.x, z: -away.z };

  // 1. Screener into the screen.
  let t = plan.at;
  if (dist(b.pos[S], s) > 0.15) t = b.move(S, s, 'run', t);
  b.pose(S, 'screen', t, 0.35);
  const set = t + 0.1;
  if (cast.hd) b.contacts.push([S, cast.hd]);

  // 2. Handler: one set-up dribble away from the screen, then off it.
  const setupPt = onFloor(add(h0, lat, -0.55));
  const startUse = Math.max(plan.at + 0.2, set - 0.55);
  if (dist(h0, setupPt) > 0.2 && startUse - plan.at > 0.6) {
    b.move(H, setupPt, 'dribble', plan.at + 0.1, Math.max(0.4, startUse - plan.at - 0.35));
  }
  const q = onFloor(add(add(s, away, 0.68), lat, 0.05)); // shoulder to shoulder over the top
  const hedgeLike = plan.coverage === 'hedge' || plan.coverage === 'blitz';
  const e0 = onFloor(add(add(s, lat, 1.9), toRim, hedgeLike ? -0.1 : 0.75)); // downhill, unless the big jumps out
  const exit = plan.exitTo ? onFloor(plan.exitTo) : e0;
  const tStart = Math.max(b.busyUntil[H] ?? 0, set - 0.05);
  const handlerPts = [b.pos[H], q, hedgeLike ? onFloor(add(e0, away, 0.8)) : e0];
  if (dist(exit, handlerPts[handlerPts.length - 1]) > 0.5) handlerPts.push(exit);
  const tq = tStart + dist(b.pos[H], q) / 3.6 + 0.25;
  const tEnd = b.path(H, handlerPts, 'dribble', tStart, [3.6, 4.8, 4.4]);

  // 3. Ball defender.
  if (cast.hd) {
    const hd = cast.hd;
    const d0 = { ...b.pos[hd] };
    const hit = onFloor(add(add(s, lat, -0.55), away, 0.15)); // runs into the screener's chest
    const trail = onFloor(toward(exit, h0, 1.0));
    if (plan.coverage === 'under') {
      b.path(hd, [d0, onFloor(add(s, toRim, 0.95)), onFloor(toward(exit, R, 1.5))], 'slide', tStart + 0.1, [3.0, 4.8]);
    } else if (plan.coverage === 'switch') {
      // Hand the ball off to the big, take the screener.
      b.move(hd, hit, 'slide', tStart + 0.1, Math.max(0.35, tq - tStart));
    } else if (plan.coverage === 'ice') {
      b.move(hd, onFloor(add(add(h0, lat, 0.75), away, 0.25)), 'slide', plan.at + 0.1);
    } else {
      // Over the top: get hit, fight around the screener, chase from behind.
      b.move(hd, hit, 'slide', tStart + 0.05, Math.max(0.35, tq - tStart - 0.05));
      b.pose(hd, 'slide', tq, 0.22);
      const top = onFloor(add(add(s, away, 0.95), lat, 0.4));
      const chase = plan.coverage === 'blitz' ? onFloor(add(exit, away, 0.75)) : trail;
      b.path(hd, [hit, top, chase], 'run', tq + 0.22, [4.6, 5.6]);
    }
  }

  // 4. The big shows the coverage.
  if (cast.sd) {
    const sd = cast.sd;
    const d0 = { ...b.pos[sd] };
    switch (plan.coverage) {
      case 'hedge': {
        const show = onFloor(add(add(e0, away, 0.75), lat, 0.35));
        b.move(sd, show, 'run', set - 0.15, Math.max(0.45, tq - set + 0.25));
        b.pose(sd, 'stance', b.busyUntil[sd], 0.45);
        break; // recovery is staged with the roll below
      }
      case 'blitz':
        b.move(sd, onFloor(add(add(exit, lat, 0.7), away, 0.35)), 'run', set - 0.1, Math.max(0.5, tq - set + 0.35));
        b.pose(sd, 'contest', b.busyUntil[sd], 0.6);
        break;
      case 'switch':
        b.move(sd, onFloor(toward(exit, R, 1.25)), 'slide', set, Math.max(0.5, tEnd - set - 0.1));
        break;
      case 'ice':
        b.move(sd, onFloor(add(lerp(s, R, 0.45), lat, -0.6)), 'slide', set - 0.1);
        break;
      default: {
        // Drop: retreat with the ball, level with the handler, between him and the rim.
        const drop = onFloor(lerp(exit, R, 0.42));
        const deep = dist(d0, R) < dist(drop, R) ? d0 : drop;
        b.move(sd, deep, 'slide', set, Math.max(0.6, tEnd - set));
      }
    }
  }

  // 5. Screener opens and goes once the ball has cleared him.
  const go = tq + 0.12;
  let sTo = plan.screenerTo;
  if (!sTo) {
    if (plan.action === 'pop') sTo = onFloor(add(R, norm(add({ x: s.x - R.x, z: s.z - R.z }, lat, -0.9)), 7.1));
    else if (plan.action === 'shortroll') sTo = onFloor(lerp(s, R, 0.5));
    else if (plan.action === 'stay') sTo = s;
    else sTo = onFloor({ x: clamp(lerp(s, R, 0.85).x + lat.x * 0.5, -1.4, 1.4), z: Math.max(1.9, lerp(s, R, 0.85).z) });
  }
  let sEnd = go;
  if (dist(s, sTo) > 0.3) {
    const open = onFloor(add(add(s, lat, plan.action === 'pop' ? -0.35 : 0.35), toRim, plan.action === 'pop' ? -0.1 : 0.55));
    const anim = plan.action === 'pop' ? 'jog' : 'run';
    sEnd = b.path(S, [s, open, sTo], anim, go, plan.action === 'pop' ? [2.4, 4.0] : [2.6, 5.4]);
  }

  // The hedging big recovers to the roller; the switched guard fronts him.
  if (cast.sd && plan.coverage === 'hedge') {
    const back = onFloor(toward(sTo, exit, 1.0));
    b.path(cast.sd, [b.pos[cast.sd], back], 'run', Math.max(b.busyUntil[cast.sd], go + 0.25), [5.6]);
  }
  if (cast.hd && plan.coverage === 'switch') {
    b.path(cast.hd, [b.pos[cast.hd], onFloor(toward(sTo, R, -0.7))], 'run', go + 0.1, [4.8]);
  }

  // 6. Low man tags the roll.
  if (cast.low && (plan.action === 'roll' || plan.action === 'slip') && dist(sTo, R) < 3.5) {
    const tag = onFloor(toward(lerp(sTo, R, 0.35), b.pos[cast.low], 0.7));
    b.move(cast.low, tag, 'run', go + 0.35, Math.max(0.5, sEnd - go - 0.2));
  }

  return { tEnd, tq, sEnd, exit, screenerTo: sTo, lat, away };
}

/** Coverage implied by where the defenders stand at the decision (for setups). */
export function inferCoverage(pos: Record<string, Vec2>, cast: PnrCast, screenAt: Vec2): Coverage {
  const h = pos[cast.handler];
  if (!cast.sd || !cast.hd) return 'drop';
  const big = pos[cast.sd];
  const guard = pos[cast.hd];
  const nearBig = dist(big, h);
  if (dist(guard, screenAt) < 1.4 && nearBig < 2.0) return 'switch';
  if (nearBig < 1.6 && dist(guard, h) < 1.6) return 'blitz';
  if (nearBig < 2.1) return 'hedge';
  if (dist(guard, R) < dist(screenAt, R) - 0.6 && dist(guard, h) > 1.4) return 'under';
  return 'drop';
}

export type Chase = 'trail' | 'under' | 'top-lock' | 'switch';

/**
 * Off-ball screen (pin-down, down screen). The cutter sets his man up, comes off the
 * screener's shoulder to his spot; his defender trails, cheats under, top-locks or
 * switches; the screener holds until the cutter clears, then seals or steps out.
 */
export function offBallScreen(
  b: ClipBuilder,
  cast: { cutter: string; screener: string; xd?: string; sd?: string },
  chase: Chase,
  cutTo: Vec2,
  at: number,
) {
  const X = cast.cutter;
  const S = cast.screener;
  const x0 = { ...b.pos[X] };
  const s = { ...b.pos[S] };
  const toDest = norm({ x: cutTo.x - s.x, z: cutTo.z - s.z });
  // The side of the screener the cutter passes: toward his destination.
  const across = norm({ x: s.x - x0.x, z: s.z - x0.z });
  let side = { x: -across.z, z: across.x };
  if (side.x * toDest.x + side.z * toDest.z < 0) side = { x: -side.x, z: -side.z };
  b.pose(S, 'screen', at, 0.3);
  const backdoor = dist(cutTo, R) < 2.2;
  let tEnd: number;
  let tq: number;
  if (backdoor) {
    // Sells the pin-down, plants, cuts behind the top-lock.
    const fake = onFloor(toward(x0, s, 0.9));
    tq = b.move(X, fake, 'jog', at + 0.2);
    tEnd = b.path(X, [fake, onFloor(cutTo)], 'run', tq + 0.05, [5.6]);
  } else {
    const jab = onFloor(add(x0, across, -0.35));
    const q = onFloor(add(add(s, side, 0.62), across, 0.15));
    const t1 = b.move(X, jab, 'jog', at + 0.1, 0.45);
    tq = t1 + dist(jab, q) / 5 + 0.2;
    tEnd = b.path(X, [jab, q, onFloor(cutTo)], 'run', t1, [5.0, 5.4]);
  }
  if (cast.xd) {
    const xd = cast.xd;
    const d0 = { ...b.pos[xd] };
    const hit = onFloor(add(add(s, side, -0.1), across, -0.6));
    switch (chase) {
      case 'under': {
        // The short way: round the screener's other shoulder, meeting the cutter late.
        const under = onFloor(add(add(s, side, -0.9), across, 0.2));
        b.path(xd, [d0, under, onFloor(toward(cutTo, s, 2.4))], 'run', at + 0.45, [4.2, 4.8]);
        break;
      }
      case 'top-lock': {
        const lock = onFloor(add(x0, toDest, 0.75));
        b.move(xd, lock, 'slide', at, 0.5);
        if (backdoor) b.path(xd, [lock, onFloor(toward(cutTo, x0, 1.1))], 'run', tq + 0.3, [5.0]);
        else b.path(xd, [lock, onFloor(add(s, side, 1.2)), onFloor(toward(cutTo, s, 0.9))], 'run', tq - 0.1, [4.8, 5.0]);
        break;
      }
      case 'switch':
        b.move(xd, onFloor(toward(s, x0, 0.7)), 'slide', at + 0.3, 0.6);
        break;
      default:
        // Trail: attached to his hip, through the screen, a step behind on the catch.
        b.contacts.push([S, xd]);
        b.move(xd, hit, 'run', at + 0.25, Math.max(0.35, tq - at - 0.2));
        b.path(xd, [hit, onFloor(add(s, side, 1.05)), onFloor(toward(cutTo, s, 1.0))], 'run', tq + 0.12, [4.6, 5.2]);
    }
  }
  if (cast.sd && chase === 'switch') b.move(cast.sd, onFloor(toward(cutTo, R, 1.1)), 'run', tq, Math.max(0.5, tEnd - tq));
  else if (cast.sd) b.move(cast.sd, onFloor(add(b.pos[cast.sd], side, 0.6)), 'slide', tq, 0.5); // shows, then back
  return { tEnd, tq };
}
