/**
 * Signed distance primitives and meshing (surface nets) for the character generator.
 * Units: metres. y up, z forward (the player faces +z).
 */
export type V3 = [number, number, number];

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function smin(a: number, b: number, k: number) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export function smax(a: number, b: number, k: number) {
  return -smin(-a, -b, k);
}

/** Round cone between a (radius r1) and b (radius r2). Inigo Quilez's exact formula. */
export function roundCone(p: V3, a: V3, b: V3, r1: number, r2: number) {
  const ba = sub(b, a);
  const l2 = dot(ba, ba);
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pa = sub(p, a);
  const y = dot(pa, ba);
  const z = y - l2;
  const q = sub(mul(pa, l2), mul(ba, y));
  const x2 = dot(q, q);
  const y2 = y * y * l2;
  const z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}

/** An ellipsoid whose y axis points along `axis` (radii: rx across, ry along, rz depth). */
export interface Ell {
  c: V3;
  u: V3;
  v: V3;
  w: V3;
  r: V3;
}
export function ell(c: V3, r: V3, axis: V3 = [0, 1, 0], fwd: V3 = [0, 0, 1]): Ell {
  const v = norm(axis);
  let u = cross(v, fwd);
  if (len(u) < 1e-6) u = [1, 0, 0];
  u = norm(u);
  const w = norm(cross(u, v));
  return { c, u, v, w, r };
}
export function sdEll(p: V3, e: Ell) {
  const d = sub(p, e.c);
  const q: V3 = [dot(d, e.u) / e.r[0], dot(d, e.v) / e.r[1], dot(d, e.w) / e.r[2]];
  const k0 = len(q);
  const q2: V3 = [q[0] / e.r[0], q[1] / e.r[1], q[2] / e.r[2]];
  const k1 = len(q2);
  if (k1 < 1e-9) return -Math.min(...e.r);
  return (k0 * (k0 - 1)) / k1;
}

/* ---------------- surface nets ---------------- */

export interface Mesh {
  pos: Float32Array;
  idx: Uint32Array;
}

/** Mesh the zero level of f inside [lo, hi] with cell size h. */
export function surfaceNets(f: (p: V3) => number, lo: V3, hi: V3, h: number): Mesh {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1;
  const ny = Math.ceil((hi[1] - lo[1]) / h) + 1;
  const nz = Math.ceil((hi[2] - lo[2]) / h) + 1;
  const vals = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) vals[id(i, j, k)] = f([lo[0] + i * h, lo[1] + j * h, lo[2] + k * h]);
  const cellV = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cid = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const pos: number[] = [];
  const corners: [number, number, number][] = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];
  const edges: [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [a, b, d] = corners[c];
          cv[c] = vals[id(i + a, j + b, k + d)];
          if (cv[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, n = 0;
        for (const [a, b] of edges) {
          const va = cv[a];
          const vb = cv[b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          const ca = corners[a];
          const cb = corners[b];
          sx += ca[0] + (cb[0] - ca[0]) * t;
          sy += ca[1] + (cb[1] - ca[1]) * t;
          sz += ca[2] + (cb[2] - ca[2]) * t;
          n++;
        }
        cellV[cid(i, j, k)] = pos.length / 3;
        pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
      }
  const idx: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        // x edges
        const a = vals[id(i, j, k)] < 0;
        const b = vals[id(i + 1, j, k)] < 0;
        if (a !== b) quad(cellV[cid(i, j - 1, k - 1)], cellV[cid(i, j, k - 1)], cellV[cid(i, j, k)], cellV[cid(i, j - 1, k)], b);
      }
  for (let k = 1; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = vals[id(i, j, k)] < 0;
        const b = vals[id(i, j + 1, k)] < 0;
        if (a !== b) quad(cellV[cid(i - 1, j, k - 1)], cellV[cid(i - 1, j, k)], cellV[cid(i, j, k)], cellV[cid(i, j, k - 1)], b);
      }
  for (let k = 0; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const a = vals[id(i, j, k)] < 0;
        const b = vals[id(i, j, k + 1)] < 0;
        if (a !== b) quad(cellV[cid(i - 1, j - 1, k)], cellV[cid(i, j - 1, k)], cellV[cid(i, j, k)], cellV[cid(i - 1, j, k)], b);
      }
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

export function gradient(f: (p: V3) => number, p: V3, e = 0.0008): V3 {
  return norm([
    f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]),
    f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]),
    f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e]),
  ]);
}

/** Pull vertices onto the true surface (surface nets places them near it). */
export function project(f: (p: V3) => number, m: Mesh, iters = 2) {
  for (let i = 0; i < m.pos.length; i += 3) {
    let p: V3 = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
    for (let it = 0; it < iters; it++) {
      const d = f(p);
      const g = gradient(f, p);
      p = sub(p, mul(g, d));
    }
    m.pos[i] = p[0];
    m.pos[i + 1] = p[1];
    m.pos[i + 2] = p[2];
  }
}
