/**
 * Body contact. Players are solid: every frame overlapping bodies are pushed apart,
 * weighted by who is set (a screener or a post player holds his ground, a chasing
 * defender gives way). Any real push is recorded as a contact so the body that
 * absorbed it visibly reacts: a lean, a stagger, hands up.
 */
import type { PlayerFrame } from '@/engine/play';

export const BODY_RADIUS = 0.3;
const MIN = BODY_RADIUS * 2;

export interface Contact {
  t: number;
  /** Direction of the push received, world space. */
  dx: number;
  dz: number;
  strength: number;
}

export const contacts: Record<string, Contact> = {};
const offsets: Record<string, { x: number; z: number }> = {};

function weight(f: PlayerFrame, hasBall: boolean): number {
  if (f.anim === 'screen') return 7;
  if (f.anim === 'post' || f.anim === 'box') return 3.5;
  if (hasBall) return 3;
  if (f.anim === 'shoot' || f.anim === 'contest') return 2.5;
  return 1;
}

/** Resolve overlaps in place. `now` is the playback time, `dt` the frame step. */
export function resolveBodies(frames: Record<string, PlayerFrame>, holder: string | null, now: number, dt: number) {
  const ids = Object.keys(frames);
  // Start from the authored position plus a decaying correction from earlier frames.
  const pos: Record<string, { x: number; z: number }> = {};
  for (const id of ids) {
    const o = offsets[id] ?? { x: 0, z: 0 };
    const decay = Math.exp(-dt * 2.5);
    o.x *= decay;
    o.z *= decay;
    offsets[id] = o;
    pos[id] = { x: frames[id].p.x + o.x, z: frames[id].p.z + o.z };
  }
  for (let iter = 0; iter < 4; iter++) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i];
        const b = ids[j];
        const pa = pos[a];
        const pb = pos[b];
        let dx = pb.x - pa.x;
        let dz = pb.z - pa.z;
        let d = Math.hypot(dx, dz);
        if (d >= MIN) continue;
        if (d < 1e-4) {
          dx = 0.01;
          dz = 0;
          d = 0.01;
        }
        const pen = MIN - d;
        const nx = dx / d;
        const nz = dz / d;
        const wa = weight(frames[a], holder === a);
        const wb = weight(frames[b], holder === b);
        const ka = wb / (wa + wb);
        const kb = wa / (wa + wb);
        pa.x -= nx * pen * ka;
        pa.z -= nz * pen * ka;
        pb.x += nx * pen * kb;
        pb.z += nz * pen * kb;
        if (iter === 0 && pen > 0.05) {
          const s = Math.min(1, pen * 5);
          if (pen * ka > 0.02) contacts[a] = { t: now, dx: -nx, dz: -nz, strength: Math.max(s * ka, contacts[a]?.t === now ? contacts[a].strength : 0) };
          if (pen * kb > 0.02) contacts[b] = { t: now, dx: nx, dz: nz, strength: Math.max(s * kb, contacts[b]?.t === now ? contacts[b].strength : 0) };
        }
      }
    }
  }
  for (const id of ids) {
    offsets[id] = { x: pos[id].x - frames[id].p.x, z: pos[id].z - frames[id].p.z };
    frames[id] = { ...frames[id], p: pos[id] };
  }
}

export function resetBodies() {
  for (const k of Object.keys(offsets)) delete offsets[k];
  for (const k of Object.keys(contacts)) delete contacts[k];
}
