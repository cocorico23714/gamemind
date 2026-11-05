/**
 * Defensive choreography. Defenders who are not given an explicit action are not
 * interpolated in a straight line: they guard. Each one follows his man with a
 * reaction delay, keeps his relationship to the ball and the rim, sinks into help
 * when the ball attacks the paint, and arrives exactly at his resolved decision
 * position. This is what makes setups and consequences read like basketball.
 */
import { COURT, clamp, dist, distToRim, lerp, toward } from './court';
import { samplePlayer, sampleBall } from './play';
import type { Anim, Clip, Key, PlayerDef, Vec2 } from './types';

export interface AnimWindow {
  id: string;
  t0: number;
  t1: number;
  anim: Anim;
}

const smooth = (u: number) => u * u * (3 - 2 * u);

function ballPos(clip: Clip, t: number): { p: Vec2; holder: string | null } {
  const frame = (id: string) => samplePlayer(clip.tracks[id], t).p;
  const b = sampleBall(clip, t, frame);
  return { p: { x: b.x, z: b.z }, holder: b.holder };
}

function animFor(prev: Vec2, next: Vec2, dt: number, ball: Vec2, at: Vec2): Anim {
  const v = dist(prev, next) / dt;
  if (v < 0.35) return 'stance';
  if (v > 3.4) return 'run';
  // Moving roughly across the line to the ball: slide. Toward or away: run.
  const mx = next.x - prev.x;
  const mz = next.z - prev.z;
  const bx = ball.x - at.x;
  const bz = ball.z - at.z;
  const cos = Math.abs(mx * bx + mz * bz) / (Math.hypot(mx, mz) * Math.hypot(bx, bz) + 1e-6);
  return cos < 0.6 ? 'slide' : 'run';
}

/**
 * Replace the tracks of `ids` with guarding behaviour across the whole clip.
 * `endAt` pins the final positions (the decision freeze) when given.
 */
export function trackDefenders(
  clip: Clip,
  players: Record<string, PlayerDef>,
  ids: string[],
  opts: { react: number; helpDepth: number; endAt?: Record<string, Vec2>; windows?: AnimWindow[] },
) {
  const dt = 0.1;
  const T = clip.duration;
  for (const id of ids) {
    const me = players[id];
    const man = me?.guards;
    const tr = clip.tracks[id];
    if (!tr) continue;
    const start = tr[0].p;
    const end = opts.endAt?.[id];
    const manTr = man ? clip.tracks[man] : undefined;
    const keys: Key[] = [];
    let p = { ...start };
    const off0 = manTr ? { x: start.x - manTr[0].p.x, z: start.z - manTr[0].p.z } : { x: 0, z: 0 };
    const manEnd = manTr ? samplePlayer(manTr, T).p : undefined;
    const off1 = end && manEnd ? { x: end.x - manEnd.x, z: end.z - manEnd.z } : off0;
    for (let t = 0; t <= T + 1e-6; t += dt) {
      const ball = ballPos(clip, t);
      let target: Vec2;
      if (manTr) {
        const m = samplePlayer(manTr, Math.max(0, t - opts.react)).p;
        if (ball.holder === man) {
          // On the ball: between him and the rim, an arm's length away.
          target = toward(m, COURT.rim, 0.95);
        } else {
          const u = end ? smooth(clamp(t / Math.max(0.01, T * 0.92))) : 0;
          const off = { x: off0.x + (off1.x - off0.x) * u, z: off0.z + (off1.z - off0.z) * u };
          target = { x: m.x + off.x, z: m.z + off.z };
          if (!end) {
            // Ball attacking the paint: sink toward the ball–rim line.
            const f = clamp((6.4 - distToRim(ball.p)) / 4);
            if (f > 0) target = toward(target, lerp(ball.p, COURT.rim, 0.45), f * opts.helpDepth * 1.9);
          }
        }
      } else {
        target = end ? lerp(start, end, smooth(clamp(t / T))) : start;
      }
      // Blend into the exact decision position at the end of a setup.
      if (end && t > T * 0.85) target = lerp(target, end, smooth(clamp((t - T * 0.85) / (T * 0.15))));
      const maxStep = 6.2 * dt;
      const d = dist(p, target);
      const next = d > maxStep ? toward(p, target, maxStep) : target;
      const anim = keys.length ? animFor(p, next, dt, ball.p, next) : (tr[0].anim as Anim);
      keys.push({ t: Math.min(t, T), p: { ...next }, anim });
      p = next;
    }
    if (end) keys[keys.length - 1] = { t: T, p: { ...end }, anim: 'stance' };
    clip.tracks[id] = keys;
  }
  for (const w of opts.windows ?? []) {
    const tr = clip.tracks[w.id];
    if (!tr) continue;
    for (const k of tr) if (k.t >= w.t0 && k.t <= w.t1) k.anim = w.anim;
  }
}
