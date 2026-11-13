import { COURT, dist, isThree, pointSeg, spot, shotArc } from './court';
import { DEFENSE, OFFENSE } from './difficulty';
import { passRisk } from './evaluate';
import type { Frozen } from './resolve';
import type { Anim, BallSeg, Clip, OptionEval, Vec2 } from './types';
import type { Outcome } from './timeline';

/**
 * Sample what actually happens. The decision has already been graded; this only
 * decides make or miss, so the same good decision can produce a miss.
 */
export function sampleOutcome(oe: OptionEval, rand: () => number): Outcome {
  return { ...pick(oe, rand), option: oe.optionId };
}

function pick(oe: OptionEval, rand: () => number): Outcome {
  if (oe.cont) return { resp: oe.responses[0], made: false, turnover: false, advanced: true, stopped: false };
  if (oe.next && oe.pAdvance !== undefined) {
    if (rand() < oe.pAdvance) return { resp: oe.responses[0], made: false, turnover: false, advanced: true, stopped: false };
    if (oe.tov > 0 && !oe.optionId.startsWith('__drive') && oe.responses.length && oe.pAdvance === 1 - oe.tov)
      return { resp: { ...oe.responses[0], via: undefined }, made: false, turnover: true, advanced: false, stopped: false };
    return { resp: { key: 'resp.stopped', vars: {}, actor: '', pts: 0, p: 0, tov: 0 }, made: false, turnover: false, advanced: false, stopped: true };
  }
  const val = (r: { pts: number; p: number; tov: number }) => r.pts * r.p * (1 - r.tov);
  const sorted = [...oe.responses].sort((a, b) => val(b) - val(a));
  const resp = rand() < oe.find ? sorted[0] : oe.responses[Math.floor(rand() * oe.responses.length)];
  const turnover = rand() < resp.tov;
  const made = !turnover && rand() < resp.p;
  return { resp, made, turnover, advanced: false, stopped: false };
}

/* ---------------- clip sampling for the renderer ---------------- */

export interface PlayerFrame {
  p: Vec2;
  anim: Anim;
  /** 0–1 progress through the current key segment (used for one-shot animations). */
  phase: number;
  /** Seconds since this animation began. */
  since: number;
  speed: number;
  heading: number;
}

type K = { t: number; p: Vec2; anim: Anim };

/**
 * Velocity a player carries through key i. Zero where he starts, stops or reverses,
 * so every move accelerates and decelerates like a body; otherwise the average of the
 * two segments, capped so the path never overshoots its waypoints.
 */
function tangent(keys: K[], i: number): Vec2 {
  if (i <= 0 || i >= keys.length - 1) return { x: 0, z: 0 };
  const a = keys[i - 1];
  const b = keys[i];
  const c = keys[i + 1];
  const din = { x: b.p.x - a.p.x, z: b.p.z - a.p.z };
  const dout = { x: c.p.x - b.p.x, z: c.p.z - b.p.z };
  const lin = Math.hypot(din.x, din.z);
  const lout = Math.hypot(dout.x, dout.z);
  if (lin < 0.04 || lout < 0.04) return { x: 0, z: 0 };
  const tin = Math.max(1e-3, b.t - a.t);
  const tout = Math.max(1e-3, c.t - b.t);
  const cos = (din.x * dout.x + din.z * dout.z) / (lin * lout);
  if (cos < -0.1) return { x: 0, z: 0 }; // a real change of direction: plant and push off
  const m = { x: (c.p.x - a.p.x) / (tin + tout), z: (c.p.z - a.p.z) / (tin + tout) };
  const cap = Math.min(lin / tin, lout / tout) * (0.55 + 0.45 * Math.max(0, cos));
  const lm = Math.hypot(m.x, m.z);
  return lm > cap ? { x: (m.x / lm) * cap, z: (m.z / lm) * cap } : m;
}

export function samplePlayer(keys: K[], t: number): PlayerFrame {
  if (t <= keys[0].t) return { p: keys[0].p, anim: keys[0].anim, phase: 0, since: 0, speed: 0, heading: NaN };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t < b.t) {
      const T = Math.max(1e-6, b.t - a.t);
      const u = (t - a.t) / T;
      // Cubic Hermite: positions and velocities are continuous across keys.
      const m0 = tangent(keys, i);
      const m1 = tangent(keys, i + 1);
      const u2 = u * u;
      const u3 = u2 * u;
      const h00 = 2 * u3 - 3 * u2 + 1;
      const h10 = u3 - 2 * u2 + u;
      const h01 = -2 * u3 + 3 * u2;
      const h11 = u3 - u2;
      const p = {
        x: h00 * a.p.x + h10 * T * m0.x + h01 * b.p.x + h11 * T * m1.x,
        z: h00 * a.p.z + h10 * T * m0.z + h01 * b.p.z + h11 * T * m1.z,
      };
      const d00 = 6 * u2 - 6 * u;
      const d10 = 3 * u2 - 4 * u + 1;
      const d01 = -6 * u2 + 6 * u;
      const d11 = 3 * u2 - 2 * u;
      const vx = (d00 * a.p.x + d01 * b.p.x) / T + d10 * m0.x + d11 * m1.x;
      const vz = (d00 * a.p.z + d01 * b.p.z) / T + d10 * m0.z + d11 * m1.z;
      const speed = Math.hypot(vx, vz);
      const d = dist(a.p, b.p);
      let start = a.t;
      for (let j = i; j > 0 && keys[j - 1].anim === a.anim; j--) start = keys[j - 1].t;
      const heading = speed > 0.05 ? Math.atan2(vx, vz) : d > 0.05 ? Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z) : NaN;
      return { p, anim: a.anim, phase: u, since: t - start, speed, heading };
    }
  }
  const l = keys[keys.length - 1];
  return { p: l.p, anim: l.anim, phase: 1, since: 0, speed: 0, heading: NaN };
}

export interface BallFrame {
  x: number;
  y: number;
  z: number;
  holder: string | null;
  seg: BallSeg | null;
}

/** Ball position in 3D (y up). Held balls are placed by the renderer at the holder's hand. */
export function sampleBall(clip: Clip, t: number, playerPos: (id: string) => Vec2): BallFrame {
  const seg = clip.ball.find((s) => t >= s.t0 && t < s.t1) ?? clip.ball[clip.ball.length - 1] ?? null;
  if (!seg) return { x: 0, y: 1, z: 6, holder: null, seg: null };
  if (seg.type === 'hold') {
    const p = playerPos(seg.holder!);
    return { x: p.x, y: 1, z: p.z, holder: seg.holder!, seg };
  }
  const u = Math.min(1, Math.max(0, (t - seg.t0) / Math.max(1e-6, seg.t1 - seg.t0)));
  if (seg.type === 'pass') {
    const a = playerPos(seg.from!);
    const b = playerPos(seg.to!);
    const arc = seg.pass === 'lob' ? 2.2 : seg.pass === 'skip' ? 1.1 : seg.pass === 'bounce' || seg.pass === 'pocket' ? -0.95 : 0.25;
    let y: number;
    if (arc < 0) y = u < 0.55 ? 1.25 - (1.25 - 0.12) * (u / 0.55) : 0.12 + (1.1 - 0.12) * ((u - 0.55) / 0.45);
    else y = 1.3 + Math.sin(Math.PI * u) * arc;
    return { x: a.x + (b.x - a.x) * u, y, z: a.z + (b.z - a.z) * u, holder: null, seg };
  }
  if (seg.type === 'free') {
    const pts = seg.pts ?? [];
    if (!pts.length) return { x: 0, y: 0.12, z: 6, holder: null, seg };
    if (t <= pts[0].t) return { ...pts[0], holder: null, seg };
    for (let i = 0; i < pts.length - 1; i++) {
      if (t >= pts[i].t && t <= pts[i + 1].t) {
        const k = (t - pts[i].t) / Math.max(1e-6, pts[i + 1].t - pts[i].t);
        return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k, z: pts[i].z + (pts[i + 1].z - pts[i].z) * k, holder: null, seg };
      }
    }
    const l = pts[pts.length - 1];
    return { x: l.x, y: l.y, z: l.z, holder: null, seg };
  }
  // shot
  const from = seg.at ?? playerPos(seg.from!);
  const rim = seg.rim ?? COURT.rim;
  const d = dist(from, rim);
  if (seg.flat) {
    // Dunk: carried above the rim, then thrown down through it.
    const e = u * u;
    return { x: from.x + (rim.x - from.x) * u, y: 3.38 - 0.3 * e, z: from.z + (rim.z - from.z) * u, holder: null, seg };
  }
  // True projectile: up at release speed, down under gravity, whatever the clip's timing.
  const arc = shotArc(d);
  const tt = u * arc.flight;
  const v0 = Math.sqrt(2 * 9.81 * (arc.apex - arc.y0));
  const yy = Math.max(3.08 * (u >= 1 ? 1 : 0), arc.y0 + v0 * tt - 0.5 * 9.81 * tt * tt);
  if (u < 1 || t < seg.t1) return { x: from.x + (rim.x - from.x) * u, y: yy, z: from.z + (rim.z - from.z) * u, holder: null, seg };
  return { x: rim.x, y: 3.1, z: rim.z, holder: null, seg };
}

/** After the shot lands: falls through the net, or caroms off the rim. */
export function afterShot(seg: BallSeg, t: number): { x: number; y: number; z: number } {
  const dt = t - seg.t1;
  const rim = seg.rim ?? COURT.rim;
  if (seg.made) {
    const y = Math.max(0.12, 3.0 - 4.9 * dt * dt - 0.6 * dt);
    const bounce = y <= 0.12 ? Math.abs(Math.sin(dt * 6)) * 0.6 * Math.exp(-dt * 2) : 0;
    return { x: rim.x, y: y + bounce, z: rim.z + 0.05 };
  }
  const dir = (seg.from?.length ?? 1) % 2 === 0 ? 1 : -1;
  const x = rim.x + dir * dt * 2.2;
  const z = rim.z + dt * 1.6;
  const y = Math.max(0.12, 3.2 + 2.6 * dt - 4.9 * dt * dt);
  return { x, y, z };
}

/* ---------------- tactical overlays ---------------- */

export interface Lane {
  to: string;
  risk: number;
}

export interface Analysis {
  lanes: Lane[];
  drives: { side: 'left' | 'right'; to: Vec2; open: number }[];
  helpZones: { id: string; at: Vec2; r: number }[];
  open: string[];
  mismatches: { o: string; d: string; cm: number }[];
  assignments: { o: string; d: string }[];
}

export function analyze(f: Frozen): Analysis {
  const D = DEFENSE[f.def];
  const O = OFFENSE[f.off];
  const ids = Object.keys(f.pos);
  const defenders = ids.filter((i) => f.players[i]?.team === 'D');
  const offense = ids.filter((i) => f.players[i]?.team === 'O');
  const c = { ...f, D, O, defenders, offense, depth: 0 };
  const lanes = offense
    .filter((i) => i !== f.ball)
    .map((to) => ({ to, risk: passRisk(c as never, f.ball, to, 'chest').tov }));
  const bp = f.pos[f.ball];
  const drives = (['left', 'right'] as const).map((side) => {
    const to = f.dp.driveTargets?.[side] ? spot(f.dp.driveTargets[side]!) : { x: bp.x + (side === 'left' ? -2.2 : 2.2), z: Math.max(2.2, bp.z - 3.2) };
    let open = 3;
    for (const d of defenders) {
      if (d === f.guardOf[f.ball]) continue;
      open = Math.min(open, pointSeg(f.pos[d], bp, to).d);
    }
    return { side, to, open };
  });
  const helpZones = defenders
    .filter((d) => d !== f.guardOf[f.ball] && (f.dp.defense[d]?.role ?? 'help') !== 'stay')
    .map((d) => ({ id: d, at: f.pos[d], r: 0.9 + 1.6 * (1 - D.react) * (f.players[d].attrs.speed / 100) }));
  const open = offense.filter((o) => {
    if (o === f.ball) return false;
    let n = Infinity;
    for (const d of defenders) n = Math.min(n, dist(f.pos[d], f.pos[o]));
    const shooter = isThree(f.pos[o]) ? (f.players[o].model?.catchShoot3 ?? 0.2 + 0.2 * (f.players[o].attrs.three / 100)) >= 0.34 : true;
    return n >= 2.6 && shooter;
  });
  const assignments = offense.filter((o) => f.guardOf[o]).map((o) => ({ o, d: f.guardOf[o] }));
  const mismatches = assignments
    .map(({ o, d }) => ({ o, d, cm: f.players[o].heightCm - f.players[d].heightCm }))
    .filter((m) => Math.abs(m.cm) >= 12 || f.players[m.d].attrs.perimeterD + 25 < f.players[m.o].attrs.handle);
  return { lanes, drives, helpZones, open, mismatches, assignments };
}
