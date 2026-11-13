import type { SpotRef, Vec2 } from './types';

/** FIBA half-court geometry in metres. */
export const COURT = {
  halfLength: 14,
  width: 15,
  rim: { x: 0, z: 1.575 } as Vec2,
  rimHeight: 3.05,
  threeRadius: 6.75,
  cornerX: 6.6,
  laneHalfWidth: 2.45,
  freeThrowZ: 5.8,
  circleRadius: 1.8,
  restricted: 1.25,
};

/** Named spots, from the offense's point of view. Authors place players by name. */
export const SPOTS: Record<string, Vec2> = {
  top: { x: 0, z: 8.9 },
  deepTop: { x: 0, z: 10.4 },
  rightSlot: { x: 3.0, z: 8.2 },
  leftSlot: { x: -3.0, z: 8.2 },
  rightWing: { x: 5.4, z: 6.0 },
  leftWing: { x: -5.4, z: 6.0 },
  rightCorner: { x: 6.95, z: 1.0 },
  leftCorner: { x: -6.95, z: 1.0 },
  rightElbow: { x: 2.45, z: 5.8 },
  leftElbow: { x: -2.45, z: 5.8 },
  nail: { x: 0, z: 5.8 },
  highPost: { x: 0, z: 6.4 },
  rightBlock: { x: 2.55, z: 2.6 },
  leftBlock: { x: -2.55, z: 2.6 },
  rightMidPost: { x: 2.7, z: 3.8 },
  leftMidPost: { x: -2.7, z: 3.8 },
  rightDunker: { x: 3.2, z: 0.9 },
  leftDunker: { x: -3.2, z: 0.9 },
  rightShortCorner: { x: 4.5, z: 1.3 },
  leftShortCorner: { x: -4.5, z: 1.3 },
  rim: { x: 0, z: 2.1 },
  rightRim: { x: 0.9, z: 2.0 },
  leftRim: { x: -0.9, z: 2.0 },
  rightGap: { x: 1.6, z: 4.6 },
  leftGap: { x: -1.6, z: 4.6 },
  rightLane: { x: 1.4, z: 3.4 },
  leftLane: { x: -1.4, z: 3.4 },
  rightFloater: { x: 1.2, z: 4.0 },
  leftFloater: { x: -1.2, z: 4.0 },
  rightBaseline: { x: 3.6, z: 2.0 },
  leftBaseline: { x: -3.6, z: 2.0 },
  rightHigh: { x: 1.6, z: 7.3 },
  leftHigh: { x: -1.6, z: 7.3 },
  halfcourt: { x: 0, z: 13.4 },
  rightOutlet: { x: 4.2, z: 12.5 },
  leftOutlet: { x: -4.2, z: 12.5 },
  rightRunLane: { x: 5.2, z: 10.5 },
  leftRunLane: { x: -5.2, z: 10.5 },
  trailer: { x: 0.8, z: 12.6 },
};

export function spot(ref: SpotRef): Vec2 {
  if (typeof ref === 'string') {
    const s = SPOTS[ref];
    if (!s) throw new Error(`Unknown spot "${ref}"`);
    return { ...s };
  }
  return { ...ref };
}

export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/** Point moved `d` metres from `p` toward `target` (never past it). */
export function toward(p: Vec2, target: Vec2, d: number): Vec2 {
  const len = dist(p, target);
  if (len < 1e-6) return { ...p };
  const t = Math.min(1, d / len);
  return lerp(p, target, t);
}

/** Shortest distance from point p to segment a–b, and how far along the segment (0–1) it is. */
export function pointSeg(p: Vec2, a: Vec2, b: Vec2): { d: number; t: number } {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const len2 = vx * vx + vz * vz;
  const t = len2 === 0 ? 0 : clamp(((p.x - a.x) * vx + (p.z - a.z) * vz) / len2);
  const q = { x: a.x + vx * t, z: a.z + vz * t };
  return { d: dist(p, q), t };
}

export function distToRim(p: Vec2) {
  return dist(p, COURT.rim);
}

export function isThree(p: Vec2) {
  if (Math.abs(p.x) >= COURT.cornerX && p.z <= 2.99) return true;
  return distToRim(p) >= COURT.threeRadius;
}

export type Zone = 'rim' | 'paint' | 'mid' | 'three';
export function zoneOf(p: Vec2): Zone {
  const d = distToRim(p);
  if (d <= 1.6) return 'rim';
  if (d <= 3.5 && p.z < 1.6) return 'rim'; // dunker spot finishes
  if (d <= 4.3 && Math.abs(p.x) <= COURT.laneHalfWidth + 0.4) return 'paint';
  if (isThree(p)) return 'three';
  return 'mid';
}

/** Side of the floor relative to the basket, from the offense's view. */
export function sideOf(p: Vec2): 'left' | 'right' | 'middle' {
  if (p.x > 0.8) return 'right';
  if (p.x < -0.8) return 'left';
  return 'middle';
}


/**
 * A realistic shot arc. Layups barely clear the rim; a three peaks around 4.8 m.
 * Returns the release height, the peak, and the real flight time under gravity.
 */
export function shotArc(d: number): { y0: number; apex: number; flight: number } {
  const close = d < 2.4;
  const y0 = close ? 2.75 : 2.45;
  const apex = close ? 3.05 + 0.22 + d * 0.1 : Math.min(5.0, 3.05 + 0.42 + d * 0.2);
  const g = 9.81;
  const flight = Math.sqrt((2 * (apex - y0)) / g) + Math.sqrt((2 * (apex - 3.08)) / g);
  return { y0, apex, flight };
}
