/**
 * Transition: the break counted in numbers, the running corridors, and the retreat.
 *
 * Everything here is worked out from positions: who is level with or ahead of the ball,
 * which defenders are between the ball and the rim. The simulator executes it.
 *
 * Offense, five corridors:
 *   ball        the middle of the floor, so both sides stay open
 *   two wide    one along each sideline, sprinting to the corner, then cutting to the rim
 *   rim run     straight down the middle to the front of the rim
 *   trailer     last up the floor, arrives at the top as the safety and the late shot
 *
 * Defense, built from the rim out:
 *   alone       one back against two: stay in the middle, delay, give up the pass late
 *   tandem      two back against three: the top one stops the ball, the bottom one has
 *               the rim and takes the first pass; the top one then drops to the rim
 *   the rest    sprint to the paint ahead of the ball, then find a man
 */
import { dist, distToRim } from '@/engine/court';
import type { Vec2 } from '@/engine/types';
import { RIM, posA, type World } from '@/sim/core';

export type BreakLabel = '1-on-0' | '2-on-1' | '3-on-1' | '3-on-2';

export interface Break {
  /** Attackers level with or ahead of the ball (the handler included). */
  atk: string[];
  /** Defenders between the ball and the rim, nearest the rim first. */
  back: string[];
  label: BreakLabel | null;
}

export function countBreak(w: World, H: string): Break {
  const hp = posA(w, H);
  const atk = w.agents.filter((a) => a.side === w.offense && (a.id === H || posA(w, a.id).z <= hp.z + 1.0)).map((a) => a.id);
  const back = w.agents
    .filter((a) => a.side !== w.offense && posA(w, a.id).z < hp.z + 0.3)
    .sort((a, b) => distToRim(posA(w, a.id)) - distToRim(posA(w, b.id)))
    .map((a) => a.id);
  const n = atk.length;
  const m = back.length;
  let label: BreakLabel | null = null;
  if (m === 0) label = '1-on-0';
  else if (m === 1 && n >= 3) label = '3-on-1';
  else if (m === 1 && n >= 2) label = '2-on-1';
  else if (m === 2 && n >= 3) label = '3-on-2';
  return { atk, back, label };
}

export type Corridor = 'wide-left' | 'wide-right' | 'rim' | 'trail';

/** Who runs which corridor: decided once when the break starts, from where everyone is. */
export function corridors(w: World, H: string): Record<string, Corridor> {
  const others = w.agents.filter((a) => a.side === w.offense && a.id !== H);
  const out: Record<string, Corridor> = {};
  const bigs = others.filter((o) => o.def.pos === 'C' || o.def.pos === 'PF').sort((a, b) => posA(w, a.id).z - posA(w, b.id).z);
  // The big nearest the far rim runs to it; the other one trails. With one big, the last player up the floor trails.
  const rim = bigs[0] ?? [...others].sort((a, b) => posA(w, a.id).z - posA(w, b.id).z)[0];
  const rest = others.filter((o) => o !== rim);
  const trail = bigs[1] ?? [...rest].sort((a, b) => posA(w, b.id).z - posA(w, a.id).z)[0];
  if (rim) out[rim.id] = 'rim';
  if (trail && rest.length > 2) out[trail.id] = 'trail';
  const wings = rest.filter((o) => out[o.id] === undefined).sort((a, b) => posA(w, a.id).x - posA(w, b.id).x);
  if (wings.length === 1) out[wings[0].id] = posA(w, H).x > 0 ? 'wide-left' : 'wide-right';
  else
    wings.forEach((o, i) => {
      out[o.id] = i === 0 ? 'wide-left' : i === wings.length - 1 ? 'wide-right' : 'trail';
    });
  return out;
}

/** Where a corridor leads right now. `attack` is true once the handler has an advantage to play. */
export function corridorSpot(w: World, H: string, id: string, c: Corridor, br: Break): { to: Vec2; key: string; sprint: boolean } {
  const hp = posA(w, H);
  const me = posA(w, id);
  const bs = Math.sign(hp.x) || 1;
  if (c === 'rim') {
    // Front of the rim; on a two-against-one he runs the lane opposite the ball to split the defender.
    if (br.label === '2-on-1' || br.label === '3-on-1') return { to: { x: -bs * 1.7, z: 2.3 }, key: 'tr-rim-wide', sprint: true };
    return { to: me.z > 5 ? { x: 0.4, z: 1.7 } : { x: -bs * 2.6, z: 1.4 }, key: 'rim-run', sprint: true };
  }
  if (c === 'trail') return { to: { x: bs * 2.6, z: Math.max(9.2, hp.z + 1.5) }, key: 'trail', sprint: false };
  const s = c === 'wide-left' ? -1 : 1;
  // Wide first, to stretch the retreat; then cut to the rim when the ball attacks with numbers.
  const cut = !!br.label && br.back.length <= 2 && hp.z < 10.5 && me.z < 8.5;
  if (cut) return { to: { x: s * 2.4, z: 2.6 }, key: 'tr-wide-cut', sprint: true };
  return { to: me.z > 8 ? { x: s * 6.8, z: Math.max(1.3, me.z - 7) } : { x: s * 6.6, z: 1.3 }, key: 'lane', sprint: true };
}

export interface RetreatJob {
  to: Vec2;
  key: 'tr-lone' | 'tr-tandem-top' | 'tr-tandem-low' | 'tr-first-pass' | 'tr-tandem-drop';
  sprint: boolean;
}

/**
 * Outnumbered at the rim: the jobs of the one or two defenders who are back.
 * `passTo` is where the ball is flying, if a pass is in the air.
 */
export function retreatJobs(w: World, H: string | null, ball: Vec2, passTo: Vec2 | null): Record<string, RetreatJob> {
  const out: Record<string, RetreatJob> = {};
  const defs = w.agents.filter((a) => a.side !== w.offense);
  // A defender the ball has just gone past is still in the play: he turns and stays in his job.
  const back = defs.filter((d) => posA(w, d.id).z < ball.z + 1.5).sort((a, b) => distToRim(posA(w, a.id)) - distToRim(posA(w, b.id)));
  const atk = w.agents.filter((a) => a.side === w.offense && posA(w, a.id).z <= ball.z + 1.8);
  if (ball.z > 15 || back.length === 0 || back.length > 2 || atk.length <= back.length) return out;
  const front = { x: RIM.x, z: RIM.z + 1.1 };
  if (back.length === 1) {
    // One against two or three: between the ball and the nearest other attacker, sinking to the rim.
    const d = back[0];
    const partner = atk.filter((a) => a.id !== H).sort((a, b) => distToRim(posA(w, a.id)) - distToRim(posA(w, b.id)))[0];
    const pp = partner ? posA(w, partner.id) : ball;
    const mid = { x: (ball.x + pp.x) / 2, z: (ball.z + pp.z) / 2 };
    const k = Math.min(1, Math.max(0.25, (distToRim(ball) - 2) / 6));
    out[d.id] = { to: { x: front.x + (mid.x - front.x) * k * 0.55, z: front.z + (mid.z - front.z) * k * 0.45 }, key: 'tr-lone', sprint: false };
    // The ball is at the rim: now he has to take it.
    const L = dist(ball, RIM);
    if (L < 4.2) out[d.id].to = { x: ball.x + ((RIM.x - ball.x) / (L || 1)) * Math.min(1.1, L * 0.5), z: ball.z + ((RIM.z - ball.z) / (L || 1)) * Math.min(1.1, L * 0.5) };
    return out;
  }
  const [low, top] = back;
  if (passTo) {
    // First pass: the bottom man takes it, the top man drops to the rim.
    const stop = Math.min(1.4, dist(passTo, RIM) * 0.4);
    const L = dist(passTo, RIM) || 1;
    out[low.id] = { to: { x: passTo.x + ((RIM.x - passTo.x) / L) * stop, z: passTo.z + ((RIM.z - passTo.z) / L) * stop }, key: 'tr-first-pass', sprint: true };
    out[top.id] = { to: front, key: 'tr-tandem-drop', sprint: true };
    return out;
  }
  // Top stops the ball above the free-throw line; bottom has the rim.
  // He holds the top of the key on the ball's line and gives ground slowly: the ball has to stop or pass.
  const L = dist(ball, RIM) || 1;
  const from = Math.min(6.6, Math.max(4.4, L - 2.0));
  out[top.id] = { to: { x: RIM.x + ((ball.x - RIM.x) / L) * from, z: RIM.z + ((ball.z - RIM.z) / L) * from }, key: 'tr-tandem-top', sprint: false };
  if (L < 5.6) out[top.id].to = { x: ball.x + ((RIM.x - ball.x) / L) * 1.1, z: ball.z + ((RIM.z - ball.z) / L) * 1.1 };
  out[low.id] = { to: front, key: 'tr-tandem-low', sprint: false };
  return out;
}
