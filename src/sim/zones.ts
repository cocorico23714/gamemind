/**
 * Zone defenses as data. For each zone, every defender has a spot for each key ball
 * location (right side; the left side is the mirror). Between key locations the shape
 * slides smoothly. One defender at each key location is responsible for the ball.
 * Adding a zone means adding a table here, nothing else.
 */
import type { Vec2 } from '@/engine/types';

export type ZoneId = 'zone23' | 'zone32' | 'zone131' | 'zone122' | 'zone212' | 'zone113' | 'zoneBox1' | 'zoneDiamond1' | 'zoneTri2';

interface ZoneTable {
  name: { en: string; fr: string };
  /** Slots in order: the first ones are the top of the zone, the last ones the back line. */
  slots: string[];
  /** Junk defenses: how many defenders leave the zone to guard a scorer man-to-man. */
  chasers?: number;
  /** Mirror partner of each slot when the ball goes to the other side. */
  mirror: Record<string, string>;
  /** Key ball spot → (slot → position), plus which slot takes the ball. */
  spots: Record<string, { ball: Vec2; ballGuard: string; at: Record<string, [number, number]> }>;
}

const P = (x: number, z: number): Vec2 => ({ x, z });

export const ZONES: Record<ZoneId, ZoneTable> = {
  zone23: {
    name: { en: '2-3 zone', fr: 'zone 2-3' },
    slots: ['RG', 'LG', 'RF', 'LF', 'C'],
    mirror: { RG: 'LG', LG: 'RG', RF: 'LF', LF: 'RF', C: 'C' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'RG', at: { RG: [0.5, 7.6], LG: [-2.2, 6.6], RF: [3.4, 3.0], LF: [-3.4, 3.0], C: [0, 2.8] } },
      slot: { ball: P(3, 8.2), ballGuard: 'RG', at: { RG: [2.5, 7.3], LG: [-0.8, 6.2], RF: [4.2, 3.4], LF: [-2.6, 2.6], C: [0.8, 2.6] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RG', at: { RG: [4.4, 5.5], LG: [0.6, 5.6], RF: [4.7, 2.4], LF: [-1.6, 2.3], C: [1.5, 2.4] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RF', at: { RF: [6.0, 1.6], RG: [4.0, 4.4], LG: [0.6, 5.2], C: [2.6, 1.6], LF: [-1.0, 2.0] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'C', at: { C: [2.3, 1.6], RF: [3.6, 2.6], RG: [2.6, 4.4], LG: [0.0, 5.0], LF: [-1.0, 2.2] } },
      high: { ball: P(0, 6), ballGuard: 'C', at: { C: [0, 4.8], RG: [1.3, 6.8], LG: [-1.3, 6.8], RF: [2.4, 3.0], LF: [-2.4, 3.0] } },
    },
  },
  zone32: {
    name: { en: '3-2 zone', fr: 'zone 3-2' },
    slots: ['P', 'RW', 'LW', 'RB', 'LB'],
    mirror: { P: 'P', RW: 'LW', LW: 'RW', RB: 'LB', LB: 'RB' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'P', at: { P: [0, 7.7], RW: [3.6, 6.4], LW: [-3.6, 6.4], RB: [2.0, 2.6], LB: [-2.0, 2.6] } },
      slot: { ball: P(3, 8.2), ballGuard: 'P', at: { P: [2.3, 7.3], RW: [3.9, 5.8], LW: [-1.6, 6.2], RB: [2.4, 2.6], LB: [-1.4, 2.3] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RW', at: { RW: [4.6, 5.4], P: [1.6, 6.6], LW: [-1.0, 5.4], RB: [3.6, 2.4], LB: [0.0, 2.4] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RB', at: { RB: [6.0, 1.6], RW: [4.6, 4.4], P: [1.0, 5.6], LB: [1.6, 1.8], LW: [-1.6, 4.0] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'RB', at: { RB: [2.4, 1.6], LB: [1.0, 2.0], RW: [3.4, 4.0], P: [0.8, 5.4], LW: [-1.6, 4.4] } },
      high: { ball: P(0, 6), ballGuard: 'P', at: { P: [0, 5.1], RW: [2.6, 5.6], LW: [-2.6, 5.6], RB: [1.6, 2.8], LB: [-1.6, 2.8] } },
    },
  },
  zone131: {
    name: { en: '1-3-1 zone', fr: 'zone 1-3-1' },
    slots: ['T', 'RW', 'LW', 'M', 'B'],
    mirror: { T: 'T', RW: 'LW', LW: 'RW', M: 'M', B: 'B' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'T', at: { T: [0, 7.9], RW: [3.8, 6.2], LW: [-3.8, 6.2], M: [0, 5.4], B: [0, 2.2] } },
      slot: { ball: P(3, 8.2), ballGuard: 'T', at: { T: [2.3, 7.4], RW: [4.2, 5.6], LW: [-2.4, 6.0], M: [0.8, 5.0], B: [0.8, 2.2] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RW', at: { RW: [4.6, 5.5], T: [2.2, 7.2], M: [1.6, 4.6], LW: [-1.4, 5.0], B: [2.4, 2.0] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'B', at: { B: [6.0, 1.6], RW: [5.0, 3.4], M: [1.8, 3.0], T: [1.2, 6.2], LW: [-1.0, 3.6] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'B', at: { B: [2.4, 1.6], M: [1.6, 3.2], RW: [3.6, 4.0], T: [0.6, 6.0], LW: [-1.4, 3.6] } },
      high: { ball: P(0, 6), ballGuard: 'M', at: { M: [0, 5.0], T: [0, 7.2], RW: [2.6, 5.6], LW: [-2.6, 5.6], B: [0, 2.4] } },
    },
  },
  zone122: {
    name: { en: '1-2-2 zone', fr: 'zone 1-2-2' },
    slots: ['T', 'RU', 'LU', 'RD', 'LD'],
    mirror: { T: 'T', RU: 'LU', LU: 'RU', RD: 'LD', LD: 'RD' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'T', at: { T: [0, 7.8], RU: [2.6, 6.6], LU: [-2.6, 6.6], RD: [2.6, 2.8], LD: [-2.6, 2.8] } },
      slot: { ball: P(3, 8.2), ballGuard: 'T', at: { T: [2.4, 7.4], RU: [3.4, 6.0], LU: [-1.4, 6.4], RD: [3.0, 2.6], LD: [-1.6, 2.6] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RU', at: { RU: [4.6, 5.5], T: [1.6, 7.4], LU: [-0.6, 6.0], RD: [3.8, 2.4], LD: [0.0, 2.4] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RD', at: { RD: [6.0, 1.6], RU: [4.4, 4.4], T: [1.0, 6.4], LD: [1.6, 1.8], LU: [-1.4, 4.2] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'RD', at: { RD: [2.4, 1.6], LD: [1.0, 2.0], RU: [3.2, 4.2], T: [0.8, 6.4], LU: [-1.2, 4.4] } },
      high: { ball: P(0, 6), ballGuard: 'T', at: { T: [0, 5.2], RU: [2.4, 6.0], LU: [-2.4, 6.0], RD: [1.6, 2.8], LD: [-1.6, 2.8] } },
    },
  },
  zone212: {
    name: { en: '2-1-2 zone', fr: 'zone 2-1-2' },
    slots: ['RG', 'LG', 'RB', 'LB', 'M'],
    mirror: { RG: 'LG', LG: 'RG', RB: 'LB', LB: 'RB', M: 'M' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'RG', at: { RG: [0.6, 7.5], LG: [-2.0, 6.8], M: [0, 4.6], RB: [2.6, 2.6], LB: [-2.6, 2.6] } },
      slot: { ball: P(3, 8.2), ballGuard: 'RG', at: { RG: [2.5, 7.3], LG: [-0.6, 6.4], M: [0.8, 4.6], RB: [3.2, 2.8], LB: [-2.0, 2.4] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RG', at: { RG: [4.4, 5.5], LG: [0.8, 5.8], M: [2.0, 4.2], RB: [4.2, 2.4], LB: [-1.0, 2.2] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RB', at: { RB: [6.0, 1.6], RG: [4.2, 4.4], M: [2.6, 2.4], LG: [0.8, 5.2], LB: [-0.6, 2.0] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'RB', at: { RB: [2.4, 1.6], M: [1.6, 3.2], RG: [3.0, 4.4], LG: [0, 5.2], LB: [-0.8, 2.0] } },
      high: { ball: P(0, 6), ballGuard: 'M', at: { M: [0, 5.0], RG: [1.4, 6.9], LG: [-1.4, 6.9], RB: [2.2, 2.8], LB: [-2.2, 2.8] } },
    },
  },
  zone113: {
    name: { en: '1-1-3 zone', fr: 'zone 1-1-3' },
    slots: ['T', 'H', 'RB', 'LB', 'C'],
    mirror: { T: 'T', H: 'H', RB: 'LB', LB: 'RB', C: 'C' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'T', at: { T: [0, 7.8], H: [0, 5.6], RB: [3.2, 2.8], C: [0, 2.4], LB: [-3.2, 2.8] } },
      slot: { ball: P(3, 8.2), ballGuard: 'T', at: { T: [2.4, 7.4], H: [0.9, 5.5], RB: [3.8, 3.0], C: [0.8, 2.4], LB: [-2.4, 2.6] } },
      wing: { ball: P(5.4, 6), ballGuard: 'T', at: { T: [4.5, 5.6], H: [1.8, 5.0], RB: [4.6, 2.6], C: [1.6, 2.2], LB: [-1.2, 2.2] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RB', at: { RB: [6.0, 1.6], T: [4.4, 4.6], H: [2.0, 4.2], C: [2.6, 1.6], LB: [-0.6, 2.0] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'C', at: { C: [2.3, 1.6], RB: [3.6, 2.4], H: [1.6, 4.0], T: [2.8, 5.4], LB: [-0.8, 2.2] } },
      high: { ball: P(0, 6), ballGuard: 'H', at: { H: [0, 5.0], T: [0, 7.2], RB: [2.4, 2.8], C: [0, 2.6], LB: [-2.4, 2.8] } },
    },
  },
  zoneBox1: {
    name: { en: 'Box-and-one', fr: 'Box-and-one' },
    chasers: 1,
    slots: ['RU', 'LU', 'RD', 'LD'],
    mirror: { RU: 'LU', LU: 'RU', RD: 'LD', LD: 'RD' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'RU', at: { RU: [1.0, 6.6], LU: [-1.6, 6.2], RD: [2.2, 2.6], LD: [-2.2, 2.6] } },
      slot: { ball: P(3, 8.2), ballGuard: 'RU', at: { RU: [2.6, 6.8], LU: [-0.6, 6.0], RD: [2.8, 2.6], LD: [-1.6, 2.4] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RU', at: { RU: [4.4, 5.5], LU: [0.6, 5.4], RD: [3.6, 2.4], LD: [-0.4, 2.2] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RD', at: { RD: [6.0, 1.6], RU: [4.0, 4.2], LD: [1.6, 1.8], LU: [0.4, 4.8] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'RD', at: { RD: [2.4, 1.6], LD: [0.8, 2.0], RU: [2.8, 4.2], LU: [0, 4.8] } },
      high: { ball: P(0, 6), ballGuard: 'RU', at: { RU: [0.4, 5.2], LU: [-1.2, 5.6], RD: [1.8, 2.8], LD: [-1.8, 2.8] } },
    },
  },
  zoneDiamond1: {
    name: { en: 'Diamond-and-one', fr: 'Diamond-and-one' },
    chasers: 1,
    slots: ['T', 'RW', 'LW', 'B'],
    mirror: { T: 'T', RW: 'LW', LW: 'RW', B: 'B' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'T', at: { T: [0, 7.4], RW: [3.0, 5.0], LW: [-3.0, 5.0], B: [0, 2.4] } },
      slot: { ball: P(3, 8.2), ballGuard: 'T', at: { T: [2.3, 7.2], RW: [3.6, 4.8], LW: [-2.0, 4.8], B: [0.8, 2.4] } },
      wing: { ball: P(5.4, 6), ballGuard: 'RW', at: { RW: [4.6, 5.4], T: [1.8, 6.6], LW: [-0.8, 4.2], B: [2.4, 2.2] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'B', at: { B: [6.0, 1.6], RW: [4.6, 3.6], T: [1.4, 5.6], LW: [0.2, 2.6] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'B', at: { B: [2.4, 1.6], RW: [3.4, 3.8], T: [0.8, 5.6], LW: [-0.6, 2.6] } },
      high: { ball: P(0, 6), ballGuard: 'T', at: { T: [0, 5.2], RW: [2.4, 4.6], LW: [-2.4, 4.6], B: [0, 2.4] } },
    },
  },
  zoneTri2: {
    name: { en: 'Triangle-and-two', fr: 'Triangle-and-two' },
    chasers: 2,
    slots: ['T', 'RD', 'LD'],
    mirror: { T: 'T', RD: 'LD', LD: 'RD' },
    spots: {
      top: { ball: P(0, 8.6), ballGuard: 'T', at: { T: [0, 6.4], RD: [2.2, 2.8], LD: [-2.2, 2.8] } },
      slot: { ball: P(3, 8.2), ballGuard: 'T', at: { T: [1.8, 6.4], RD: [2.8, 2.8], LD: [-1.6, 2.6] } },
      wing: { ball: P(5.4, 6), ballGuard: 'T', at: { T: [3.6, 5.2], RD: [3.4, 2.6], LD: [-0.4, 2.4] } },
      corner: { ball: P(6.8, 1.2), ballGuard: 'RD', at: { RD: [5.8, 1.7], T: [2.6, 4.2], LD: [0.8, 2.0] } },
      post: { ball: P(2.2, 2.2), ballGuard: 'RD', at: { RD: [2.4, 1.6], LD: [0.6, 2.0], T: [1.6, 4.4] } },
      high: { ball: P(0, 6), ballGuard: 'T', at: { T: [0, 5.2], RD: [1.8, 2.8], LD: [-1.8, 2.8] } },
    },
  },
};

/** The slot name of a defender who leaves the zone to chase a scorer. */
export const CHASE = 'CHASE';

/** Which zone slot each player takes: guards up top, bigs at the back. */
export function zoneSlots(zone: ZoneId, ids: { id: string; pos: string; heightCm: number; perimeterD?: number }[]): Record<string, string> {
  const z = ZONES[zone];
  const out: Record<string, string> = {};
  // Junk defenses: the best perimeter defenders chase; the others form the zone.
  const chasers = [...ids].sort((a, b) => (b.perimeterD ?? 0) - (a.perimeterD ?? 0)).slice(0, z.chasers ?? 0);
  for (const c of chasers) out[c.id] = CHASE;
  const order = ids.filter((p) => !out[p.id]).sort((a, b) => a.heightCm - b.heightCm);
  // Smallest players take the first slots (top of the zone), tallest the back.
  const known = zone === 'zone23' ? ['RG', 'LG', 'RF', 'LF', 'C'] : zone === 'zone32' ? ['P', 'RW', 'LW', 'RB', 'LB'] : zone === 'zone131' ? ['T', 'RW', 'LW', 'B', 'M'] : ['T', 'RU', 'LU', 'RD', 'LD'];
  const preferred = zone === 'zone23' || zone === 'zone32' || zone === 'zone131' || zone === 'zone122' ? known : z.slots;
  order.forEach((p, i) => (out[p.id] = preferred[i] ?? z.slots[i]));
  return out;
}

/** Where a zone slot stands for this ball position, and whether it guards the ball. */
export function zoneSpot(zone: ZoneId, slot: string, ball: Vec2): { at: Vec2; guard: boolean } {
  const z = ZONES[zone];
  const left = ball.x < 0;
  const b = left ? { x: -ball.x, z: ball.z } : ball;
  const s = left ? z.mirror[slot] : slot;
  let wx = 0;
  let wz = 0;
  let wsum = 0;
  let nearest = '';
  let nd = Infinity;
  for (const [key, sp] of Object.entries(z.spots)) {
    const d = Math.hypot(b.x - sp.ball.x, b.z - sp.ball.z);
    if (d < nd) {
      nd = d;
      nearest = key;
    }
    const wt = 1 / (d * d + 0.6);
    const at = sp.at[s];
    wx += at[0] * wt;
    wz += at[1] * wt;
    wsum += wt;
  }
  const at = { x: wx / wsum, z: wz / wsum };
  const guard = z.spots[nearest].ballGuard === s;
  return { at: left ? { x: -at.x, z: at.z } : at, guard };
}
