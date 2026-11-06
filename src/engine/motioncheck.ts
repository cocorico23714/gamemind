/**
 * Motion audit. Plays a clip at 30 frames a second and flags anything a real
 * player could not do: impossible speed, instant changes of velocity, standing
 * inside another body, leaving the floor, running in place or gliding in a stance.
 * Used by tests and by scripts/motion-report.ts.
 */
import { sampleAt } from './spacing';
import type { Clip } from './types';

export interface Audit {
  maxSpeed: number;
  /** Velocity changes over 1.2 m/s within one frame (the eye reads them as jerks). */
  jerks: number;
  /** Pairs of bodies overlapping (< 0.5 m apart) for more than 0.2 s. */
  overlaps: { a: string; b: string; t: number; d: number }[];
  outOfBounds: { id: string; t: number }[];
  /** Running/jogging animation while not moving, or a standing animation while travelling fast. */
  footMismatch: number;
  issues: string[];
}

const MOVING = new Set(['run', 'jog', 'dribble', 'closeout', 'slide']);
const STILL = new Set(['idle', 'stance', 'screen', 'post', 'box', 'catch', 'pass', 'shoot', 'contest']);

export function auditClip(clip: Clip): Audit {
  const ids = Object.keys(clip.tracks);
  const dt = 1 / 30;
  const prevV: Record<string, { x: number; z: number }> = {};
  const prevP: Record<string, { x: number; z: number }> = {};
  const overlapRun: Record<string, number> = {};
  const runInPlace: Record<string, number> = {};
  const a: Audit = { maxSpeed: 0, jerks: 0, overlaps: [], outOfBounds: [], footMismatch: 0, issues: [] };
  const reported = new Set<string>();
  for (let t = 0; t <= clip.duration + 1e-6; t += dt) {
    const pos: Record<string, { x: number; z: number }> = {};
    for (const id of ids) {
      const f = sampleAt(clip, id, t);
      pos[id] = f.p;
      if (prevP[id]) {
        const v = { x: (f.p.x - prevP[id].x) / dt, z: (f.p.z - prevP[id].z) / dt };
        const sp = Math.hypot(v.x, v.z);
        a.maxSpeed = Math.max(a.maxSpeed, sp);
        if (prevV[id] && Math.hypot(v.x - prevV[id].x, v.z - prevV[id].z) > 1.2) a.jerks++;
        prevV[id] = v;
        if (MOVING.has(f.anim) && f.anim !== 'slide' && f.anim !== 'dribble' && sp < 0.15) {
          runInPlace[id] = (runInPlace[id] ?? 0) + dt;
          if (runInPlace[id] > 0.35) a.footMismatch++;
        } else runInPlace[id] = 0;
        if (STILL.has(f.anim) && sp > 2.2) a.footMismatch++;
      }
      prevP[id] = f.p;
      if (Math.abs(f.p.x) > 7.55 || f.p.z < -0.25 || f.p.z > 14.2) {
        const k = `oob:${id}`;
        if (!reported.has(k)) {
          reported.add(k);
          a.outOfBounds.push({ id, t });
        }
      }
    }
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const k = `${ids[i]}|${ids[j]}`;
        const d = Math.hypot(pos[ids[i]].x - pos[ids[j]].x, pos[ids[i]].z - pos[ids[j]].z);
        if (d < 0.5) {
          overlapRun[k] = (overlapRun[k] ?? 0) + dt;
          if (overlapRun[k] > 0.2 && !reported.has(k)) {
            reported.add(k);
            a.overlaps.push({ a: ids[i], b: ids[j], t, d });
          }
        } else overlapRun[k] = 0;
      }
  }
  if (a.maxSpeed > 8.2) a.issues.push(`speed ${a.maxSpeed.toFixed(1)} m/s`);
  if (a.overlaps.length) a.issues.push(`${a.overlaps.length} overlaps`);
  if (a.outOfBounds.length) a.issues.push(`${a.outOfBounds.length} off the floor`);
  return a;
}
