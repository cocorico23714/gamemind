/**
 * Spacing. Real players do not walk through each other: they see a body coming and
 * bend their path around it, and a set screener or a post player holds his ground
 * while others go around him. This pass finds every place where two bodies would
 * overlap and turns the fix into a smooth, early detour for the player who should
 * give way. The result is stored as a small offset track on the clip.
 */
import { samplePlayer } from './play';
import type { Anim, Clip, Vec2 } from './types';

const DT = 1 / 15;
/** Two bodies touching, shoulder to shoulder. */
export const CONTACT = 0.6;

function holdWeight(anim: Anim, speed: number, isHolder: boolean): number {
  let w = 1;
  if (anim === 'screen') w = 8;
  else if (anim === 'post' || anim === 'box') w = 3.5;
  else if (anim === 'shoot' || anim === 'pass' || anim === 'catch') w = 3;
  if (isHolder) w *= 2.2;
  // The one standing still keeps his spot; the one moving goes around.
  if (speed < 0.6) w *= 2;
  return w;
}

export interface SpacingOpts {
  /** Players whose final position must stay exact (the decision freeze). */
  pinEnd?: boolean;
  /** Pairs allowed to touch closer, e.g. a screener and the defender he screens. */
  contact?: [string, string][];
  holderAt?: (t: number) => string | null;
}

export function applySpacing(clip: Clip, opts: SpacingOpts = {}) {
  const ids = Object.keys(clip.tracks);
  const n = Math.max(2, Math.ceil(clip.duration / DT) + 1);
  const P: Vec2[][] = ids.map(() => []);
  const W: number[][] = ids.map(() => []);
  for (let k = 0; k < n; k++) {
    const t = Math.min(clip.duration, k * DT);
    const holder = opts.holderAt?.(t) ?? null;
    ids.forEach((id, i) => {
      const f = samplePlayer(clip.tracks[id], t);
      P[i][k] = f.p;
      W[i][k] = holdWeight(f.anim, f.speed, holder === id);
    });
  }
  const close = new Set((opts.contact ?? []).flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const ox: number[][] = ids.map(() => new Array(n).fill(0));
  const oz: number[][] = ids.map(() => new Array(n).fill(0));
  const blur = (arr: number[], r: number) => {
    const out = arr.slice();
    for (let k = 0; k < n; k++) {
      let s = 0;
      let w = 0;
      for (let j = -r; j <= r; j++) {
        const q = k + j;
        if (q < 0 || q >= n) continue;
        const g = Math.exp(-(j * j) / (r * r * 0.5));
        s += arr[q] * g;
        w += g;
      }
      out[k] = s / w;
    }
    return out;
  };
  for (let iter = 0; iter < 8; iter++) {
    for (let k = 0; k < n; k++)
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          const min = close.has(`${ids[i]}|${ids[j]}`) ? 0.52 : CONTACT;
          const ax = P[i][k].x + ox[i][k];
          const az = P[i][k].z + oz[i][k];
          const bx = P[j][k].x + ox[j][k];
          const bz = P[j][k].z + oz[j][k];
          let dx = bx - ax;
          let dz = bz - az;
          let d = Math.hypot(dx, dz);
          if (d >= min) continue;
          if (d < 1e-3) {
            dx = i % 2 ? 1 : -1;
            dz = 0;
            d = 1;
          }
          const pen = (min - d) * 1.08;
          const wa = W[i][k];
          const wb = W[j][k];
          const ka = wb / (wa + wb);
          const kb = wa / (wa + wb);
          ox[i][k] -= (dx / d) * pen * ka;
          oz[i][k] -= (dz / d) * pen * ka;
          ox[j][k] += (dx / d) * pen * kb;
          oz[j][k] += (dz / d) * pen * kb;
        }
    // Spread each correction over the half-second around it: the player starts bending
    // his path before contact instead of being shoved at the last frame.
    const r = iter < 5 ? 5 : 2;
    for (let i = 0; i < ids.length; i++) {
      ox[i] = blur(ox[i], r);
      oz[i] = blur(oz[i], r);
    }
  }
  // Start and (for a setup) finish exactly where the play says.
  const taper = (k: number) => {
    const t = k * DT;
    const a = Math.min(1, t / 0.35);
    const b = opts.pinEnd ? Math.min(1, Math.max(0, (clip.duration - DT * 1.5 - t) / 0.45)) : 1;
    const e = (u: number) => u * u * (3 - 2 * u);
    return e(a) * e(b);
  };
  const off: Record<string, number[]> = {};
  let any = false;
  ids.forEach((id, i) => {
    const arr: number[] = [];
    let used = false;
    for (let k = 0; k < n; k++) {
      const w = taper(k);
      const x = ox[i][k] * w;
      const z = oz[i][k] * w;
      if (Math.abs(x) > 0.01 || Math.abs(z) > 0.01) used = true;
      arr.push(x, z);
    }
    if (used) {
      off[id] = arr;
      any = true;
    }
  });
  if (any) clip.adjust = { dt: DT, off };
}

/** Offset (and its velocity) for one player at time t. */
export function adjustAt(clip: Clip, id: string, t: number): { x: number; z: number; vx: number; vz: number } {
  const a = clip.adjust;
  const arr = a?.off[id];
  if (!a || !arr) return { x: 0, z: 0, vx: 0, vz: 0 };
  const n = arr.length / 2;
  const f = Math.max(0, Math.min(n - 1.0001, t / a.dt));
  const k = Math.floor(f);
  const u = f - k;
  // Smooth (Hermite-free) cubic blend between samples keeps the detour curved.
  const s = u * u * (3 - 2 * u);
  const x0 = arr[2 * k];
  const z0 = arr[2 * k + 1];
  const x1 = arr[2 * k + 2] ?? x0;
  const z1 = arr[2 * k + 3] ?? z0;
  return { x: x0 + (x1 - x0) * s, z: z0 + (z1 - z0) * s, vx: (x1 - x0) / a.dt, vz: (z1 - z0) / a.dt };
}

/** A player's frame including his spacing detour. Use this everywhere a clip is played. */
export function sampleAt(clip: Clip, id: string, t: number) {
  const f = samplePlayer(clip.tracks[id], t);
  const o = adjustAt(clip, id, t);
  if (o.x === 0 && o.z === 0 && o.vx === 0 && o.vz === 0) return f;
  const vx0 = Number.isNaN(f.heading) ? 0 : Math.sin(f.heading) * f.speed;
  const vz0 = Number.isNaN(f.heading) ? 0 : Math.cos(f.heading) * f.speed;
  const vx = vx0 + o.vx;
  const vz = vz0 + o.vz;
  const speed = Math.hypot(vx, vz);
  return { ...f, p: { x: f.p.x + o.x, z: f.p.z + o.z }, speed, heading: speed > 0.05 ? Math.atan2(vx, vz) : f.heading };
}

/** Who has the ball at time t (null while it is in the air). */
export function holderAt(clip: Clip, t: number): string | null {
  const seg = clip.ball.find((s) => t >= s.t0 && t < s.t1);
  return seg?.type === 'hold' ? seg.holder ?? null : null;
}
