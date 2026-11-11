/**
 * Builds the GameMind basketball player: one continuous skinned body (Mixamo bone names),
 * jersey, shorts, shoes, eyes and hair styles, with ambient occlusion baked into vertex colours.
 *
 *   npx vite-node scripts/character/build.ts      → public/models/athlete.glb
 *
 * The body is sculpted as a signed distance field (muscle volumes blended smoothly),
 * meshed with surface nets, simplified with meshoptimizer, then skinned by bone proximity.
 * Reference height 1.98 m; the app scales each player to his real height.
 */
import { Document, NodeIO, type Node as GNode } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt, quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { writeFileSync, mkdirSync } from 'node:fs';
import { add, ell, gradient, len, lerp, mul, norm, project, roundCone, sdEll, smax, smin, sub, surfaceNets, dot, type Ell, type Mesh, type V3 } from './sdf';

/* ---------------- skeleton (rest pose: arms 32° out, legs 3° out) ---------------- */

const AR = (32 * Math.PI) / 180;
const LR = (3 * Math.PI) / 180;
type J = { name: string; parent: string | null; p: V3 };
const joints: J[] = [];
const J = (name: string, parent: string | null, p: V3) => joints.push({ name, parent, p });
J('Hips', null, [0, 1.02, 0]);
J('Spine', 'Hips', [0, 1.1, -0.005]);
J('Spine1', 'Spine', [0, 1.22, -0.012]);
J('Spine2', 'Spine1', [0, 1.34, -0.014]);
J('Neck', 'Spine2', [0, 1.575, -0.02]);
J('Head', 'Neck', [0, 1.665, -0.005]);
J('HeadTop_End', 'Head', [0, 1.98, 0]);
for (const [s, L] of [[-1, 'Left'], [1, 'Right']] as const) {
  // Mixamo's "Left" is the character's left: −x when he faces +z… here the player faces +z, his left is +x.
  const sx = L === 'Left' ? 1 : -1;
  void s;
  const arm: V3 = [sx * 0.205, 1.505, -0.018];
  const dir: V3 = [sx * Math.sin(AR), -Math.cos(AR), 0];
  const elbow = add(arm, mul(dir, 0.335));
  const wrist = add(elbow, mul(dir, 0.275));
  const tip = add(wrist, mul(dir, 0.19));
  J(`${L}Shoulder`, 'Spine2', [sx * 0.04, 1.515, -0.012]);
  J(`${L}Arm`, `${L}Shoulder`, arm);
  J(`${L}ForeArm`, `${L}Arm`, elbow);
  J(`${L}Hand`, `${L}ForeArm`, wrist);
  J(`${L}HandEnd`, `${L}Hand`, tip);
  const hip: V3 = [sx * 0.095, 0.975, 0];
  const ld: V3 = [sx * Math.sin(LR), -Math.cos(LR), 0];
  const knee = add(hip, mul(ld, 0.46));
  const ankle = add(knee, mul(ld, 0.43));
  J(`${L}UpLeg`, 'Hips', hip);
  J(`${L}Leg`, `${L}UpLeg`, knee);
  J(`${L}Foot`, `${L}Leg`, ankle);
  J(`${L}ToeBase`, `${L}Foot`, [ankle[0], 0.03, 0.12]);
  J(`${L}ToeEnd`, `${L}ToeBase`, [ankle[0], 0.025, 0.2]);
}
const JP = Object.fromEntries(joints.map((j) => [j.name, j.p])) as Record<string, V3>;
const parentOf = Object.fromEntries(joints.map((j) => [j.name, j.parent])) as Record<string, string | null>;
const childrenOf: Record<string, string[]> = {};
for (const j of joints) if (j.parent) (childrenOf[j.parent] ??= []).push(j.name);
// Deforming bones (ends are only markers).
const DEFORM = joints.map((j) => j.name).filter((n) => !n.endsWith('End'));
const segOf = (b: string): [V3, V3] => {
  const ch = childrenOf[b]?.[0];
  return [JP[b], ch ? JP[ch] : JP[b]];
};

/* ---------------- the sculpt ---------------- */

type Prim = { bone: string; d: (p: V3) => number };
const E = (bone: string, e: Ell): Prim => ({ bone, d: (p) => sdEll(p, e) });
const C = (bone: string, a: V3, b: V3, r1: number, r2: number): Prim => ({ bone, d: (p) => roundCone(p, a, b, r1, r2) });

const torso: Prim[] = [
  E('Hips', ell([0, 0.985, -0.005], [0.162, 0.11, 0.112])),
  E('Hips', ell([0.068, 0.955, -0.055], [0.088, 0.1, 0.078])),
  E('Hips', ell([-0.068, 0.955, -0.055], [0.088, 0.1, 0.078])),
  E('Spine', ell([0, 1.12, 0.0], [0.15, 0.12, 0.106])),
  E('Spine', ell([0, 1.1, 0.055], [0.1, 0.1, 0.05])), // abdomen
  E('Spine1', ell([0, 1.265, -0.005], [0.172, 0.13, 0.114])),
  E('Spine2', ell([0, 1.395, -0.01], [0.2, 0.128, 0.118])),
  E('Spine2', ell([0.075, 1.41, 0.052], [0.092, 0.066, 0.056])), // pecs
  E('Spine2', ell([-0.075, 1.41, 0.052], [0.092, 0.066, 0.056])),
  E('Spine2', ell([0.13, 1.355, -0.04], [0.085, 0.13, 0.07])), // lats
  E('Spine2', ell([-0.13, 1.355, -0.04], [0.085, 0.13, 0.07])),
  E('Spine2', ell([0, 1.49, -0.035], [0.175, 0.072, 0.09])), // upper back
  C('Spine2', [0.035, 1.57, -0.035], [0.17, 1.52, -0.025], 0.056, 0.046), // traps
  C('Spine2', [-0.035, 1.57, -0.035], [-0.17, 1.52, -0.025], 0.056, 0.046),
  C('Neck', [0, 1.5, -0.015], [0, 1.69, -0.005], 0.066, 0.056),
];
const head: Prim[] = [
  E('Head', ell([0, 1.803, -0.012], [0.079, 0.092, 0.094])), // cranium
  E('Head', ell([0, 1.74, 0.03], [0.07, 0.066, 0.072])), // face mass
  E('Head', ell([0.04, 1.7, 0.035], [0.03, 0.03, 0.042])), // jaw
  E('Head', ell([-0.04, 1.7, 0.035], [0.03, 0.03, 0.042])),
  E('Head', ell([0, 1.678, 0.064], [0.032, 0.026, 0.028])), // chin
  E('Head', ell([0.045, 1.765, 0.058], [0.026, 0.019, 0.022])), // cheekbones
  E('Head', ell([-0.045, 1.765, 0.058], [0.026, 0.019, 0.022])),
  E('Head', ell([0, 1.803, 0.072], [0.064, 0.014, 0.022])), // brow
  C('Head', [0, 1.79, 0.091], [0, 1.745, 0.107], 0.009, 0.0135), // nose
  E('Head', ell([0, 1.742, 0.1], [0.02, 0.012, 0.013])), // nostrils
  E('Head', ell([0, 1.707, 0.09], [0.026, 0.0115, 0.013])), // lips
  E('Head', ell([0.032, 1.787, 0.079], [0.018, 0.0075, 0.012])), // upper eyelids
  E('Head', ell([-0.032, 1.787, 0.079], [0.018, 0.0075, 0.012])),
  E('Head', ell([0.079, 1.772, -0.008], [0.013, 0.031, 0.021])), // ears
  E('Head', ell([-0.079, 1.772, -0.008], [0.013, 0.031, 0.021])),
];
const sockets = (p: V3) => Math.min(roundCone(p, [0.032, 1.778, 0.095], [0.032, 1.778, 0.06], 0.015, 0.015), roundCone(p, [-0.032, 1.778, 0.095], [-0.032, 1.778, 0.06], 0.015, 0.015));

function armPrims(L: 'Left' | 'Right'): Prim[] {
  const sx = L === 'Left' ? 1 : -1;
  const A = JP[`${L}Arm`], El = JP[`${L}ForeArm`], W = JP[`${L}Hand`], T = JP[`${L}HandEnd`];
  const dir = norm(sub(El, A));
  const fdir = norm(sub(W, El));
  const fwd: V3 = [0, 0, 1];
  const out: V3 = [sx, 0, 0];
  return [
    E(`${L}Arm`, ell(add(add(A, mul(out, 0.014)), [0, -0.035, 0]), [0.068, 0.088, 0.07], dir)), // deltoid
    C(`${L}Arm`, A, El, 0.057, 0.042),
    E(`${L}Arm`, ell(add(lerp(A, El, 0.5), mul(fwd, 0.016)), [0.045, 0.09, 0.046], dir)), // biceps
    E(`${L}Arm`, ell(add(lerp(A, El, 0.42), mul(fwd, -0.02)), [0.048, 0.1, 0.048], dir)), // triceps
    C(`${L}ForeArm`, El, W, 0.045, 0.028),
    E(`${L}ForeArm`, ell(add(lerp(El, W, 0.28), mul(fwd, 0.006)), [0.05, 0.09, 0.043], fdir)), // forearm muscles
    E(`${L}Hand`, ell(add(W, mul(fdir, 0.052)), [0.044, 0.055, 0.019], fdir)), // palm
    E(`${L}Hand`, ell(add(W, mul(fdir, 0.135)), [0.04, 0.058, 0.014], fdir)), // fingers
    C(`${L}Hand`, add(add(W, mul(fdir, 0.03)), mul(fwd, 0.02)), add(add(add(W, mul(fdir, 0.085)), mul(fwd, 0.04)), mul(out, -0.012)), 0.014, 0.0105), // thumb
    void T,
  ].filter(Boolean) as Prim[];
}
function legPrims(L: 'Left' | 'Right'): Prim[] {
  const sx = L === 'Left' ? 1 : -1;
  const H = JP[`${L}UpLeg`], K = JP[`${L}Leg`], A = JP[`${L}Foot`];
  const tdir = norm(sub(K, H));
  const sdir = norm(sub(A, K));
  const fwd: V3 = [0, 0, 1];
  const inner: V3 = [-sx, 0, 0];
  return [
    C(`${L}UpLeg`, add(H, [0, 0.02, 0]), K, 0.097, 0.056),
    E(`${L}UpLeg`, ell(add(lerp(H, K, 0.42), mul(fwd, 0.028)), [0.074, 0.175, 0.062], tdir)), // quads
    E(`${L}UpLeg`, ell(add(lerp(H, K, 0.4), mul(fwd, -0.03)), [0.062, 0.16, 0.055], tdir)), // hamstrings
    E(`${L}UpLeg`, ell(add(lerp(H, K, 0.3), mul(inner, 0.03)), [0.05, 0.13, 0.05], tdir)), // adductors
    E(`${L}Leg`, ell(add(K, mul(fwd, 0.012)), [0.05, 0.05, 0.05])), // knee
    C(`${L}Leg`, K, A, 0.049, 0.032),
    E(`${L}Leg`, ell(add(lerp(K, A, 0.3), mul(fwd, -0.032)), [0.055, 0.115, 0.05], sdir)), // calf
    C(`${L}Foot`, [A[0], 0.05, -0.045], [A[0], 0.035, 0.17], 0.038, 0.03), // foot
  ];
}

const arms = { Left: armPrims('Left'), Right: armPrims('Right') };
const legs = { Left: legPrims('Left'), Right: legPrims('Right') };
const ALL: Prim[] = [...torso, ...head, ...arms.Left, ...arms.Right, ...legs.Left, ...legs.Right];

const group = (ps: Prim[], k: number) => (p: V3) => {
  let d = ps[0].d(p);
  for (let i = 1; i < ps.length; i++) d = smin(d, ps[i].d(p), k);
  return d;
};
const fTorso = group(torso, 0.045);
const fHeadRaw = group(head, 0.022);
const fHead = (p: V3) => smax(fHeadRaw(p), -sockets(p), 0.012);
const fArmL = group(arms.Left, 0.028);
const fArmR = group(arms.Right, 0.028);
const fLegL = group(legs.Left, 0.035);
const fLegR = group(legs.Right, 0.035);
function body(p: V3) {
  let d = smin(fTorso(p), fHead(p), 0.03);
  d = smin(d, fArmL(p), 0.018);
  d = smin(d, fArmR(p), 0.018);
  const legsD = Math.min(fLegL(p), fLegR(p)); // never web the legs together
  return smin(d, legsD, 0.04);
}
/** Which bone owns a point: the nearest primitive. */
function owner(p: V3): string {
  let best = Infinity;
  let b = 'Hips';
  for (const pr of ALL) {
    const d = pr.d(p);
    if (d < best) {
      best = d;
      b = pr.bone;
    }
  }
  return b;
}

/* ---------------- clothes ---------------- */

const segDist = (p: V3, a: V3, b: V3) => {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab)));
  return len(sub(p, add(a, mul(ab, t))));
};
function jersey(p: V3) {
  // Loose at the belly, close at the chest, falling straight to the hips.
  const loose = 0.011 + Math.max(0, 1.26 - p[1]) * 0.05;
  let d = body(p) - loose;
  d = smax(d, 0.9 - p[1], 0.006); // hem
  // arm holes and neckline
  for (const L of ['Left', 'Right'] as const) {
    const A = JP[`${L}Arm`];
    const El = JP[`${L}ForeArm`];
    const sx = L === 'Left' ? 1 : -1;
    const hole = segDist(p, add(A, [sx * -0.01, 0.03, 0]), El) - 0.082;
    d = smax(d, -hole, 0.008);
  }
  const neck = Math.min(segDist(p, [0, 1.5, 0.0], [0, 1.85, 0.0]) - 0.07, segDist(p, [0, 1.525, 0.11], [0, 1.6, 0.04]) - 0.03);
  d = smax(d, -neck, 0.008);
  // Vest shape: no sleeves.
  return smax(d, Math.abs(p[0]) - 0.26, 0.006);
}
function shorts(p: V3) {
  // Wide basketball shorts down to just above the knee; each leg its own tube.
  const flare = (y: number) => 0.022 + Math.max(0, 0.95 - y) * 0.05;
  let d = Math.min(fTorso(p), fLegL(p), fLegR(p)) - flare(p[1]);
  d = smax(d, p[1] - 1.06, 0.006);
  d = smax(d, 0.57 - p[1], 0.006);
  // The crotch: the two legs separate below the seat.
  const crotch = Math.max(Math.abs(p[0]) - (0.006 + Math.max(0, 0.86 - p[1]) * 0.14), p[1] - 0.86);
  return smax(d, -crotch, 0.01);
}
function shoe(p: V3) {
  let d = Infinity;
  for (const L of ['Left', 'Right'] as const) {
    const A = JP[`${L}Foot`];
    const s = smin(roundCone(p, [A[0], 0.06, -0.06], [A[0], 0.045, 0.19], 0.055, 0.045), roundCone(p, [A[0], 0.07, -0.03], [A[0], 0.14, -0.02], 0.05, 0.045), 0.03);
    d = Math.min(d, s);
  }
  return Math.max(d, -p[1]); // flat on the floor
}
function hair(style: string) {
  const cranium = (p: V3) => sdEll(p, ell([0, 1.805, -0.012], [0.078, 0.096, 0.094]));
  return (p: V3): number => {
    if (style === 'short') {
      const d = cranium(p) - 0.007;
      return Math.max(d, Math.max(1.77 - p[1] - Math.max(0, -p[2]) * 0.6, p[2] - 0.055 + Math.max(0, p[1] - 1.86) * 0.0));
    }
    if (style === 'fade') {
      const d = cranium(p) - 0.009;
      return Math.max(d, Math.max(1.84 - p[1], p[2] - 0.06));
    }
    if (style === 'afro') {
      const d = sdEll(p, ell([0, 1.845, -0.02], [0.112, 0.105, 0.118]));
      return Math.max(d, Math.max(1.75 - p[1] - Math.max(0, -p[2]) * 0.5, smin(p[2] - 0.045, 1.83 - p[1], -0.02)));
    }
    // locs: a short cap and hanging strands at the back and sides
    const cap = Math.max(cranium(p) - 0.01, 1.775 - p[1]);
    let strands = Infinity;
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * 0.32 + (i / 11) * Math.PI * 1.36;
      const x = Math.sin(a) * 0.084;
      const z = Math.cos(a) * 0.088 - 0.012;
      if (z > 0.04) continue;
      strands = Math.min(strands, roundCone(p, [x, 1.82, z], [x * 1.12, 1.66, z * 1.1 - 0.01], 0.011, 0.008));
    }
    return Math.min(cap, strands);
  };
}

/* ---------------- meshing pipeline ---------------- */

function simplify(m: Mesh, ratio: number, err = 0.0012): Mesh {
  const target = Math.floor((m.idx.length * ratio) / 3) * 3;
  const [idx] = MeshoptSimplifier.simplify(m.idx, m.pos, 3, target, err, ['LockBorder']);
  // compact vertices
  const map = new Int32Array(m.pos.length / 3).fill(-1);
  const pos: number[] = [];
  const out = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i];
    if (map[v] < 0) {
      map[v] = pos.length / 3;
      pos.push(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
    }
    out[i] = map[v];
  }
  return { pos: new Float32Array(pos), idx: out };
}

/** Everything that can shade a point, for ambient occlusion. */
const scene = (p: V3) => Math.min(body(p), jersey(p), shorts(p), shoe(p));

interface Part {
  name: string;
  m: Mesh;
  nrm: Float32Array;
  col: Float32Array;
  uv?: Float32Array;
  joints: Uint16Array;
  weights: Float32Array;
  material: string;
}

function build(name: string, f: (p: V3) => number, lo: V3, hi: V3, h: number, ratio: number, material: string, skin: (p: V3) => [string, number][], uv?: (p: V3) => [number, number]): Part {
  const t0 = Date.now();
  let m = surfaceNets(f, lo, hi, h);
  project(f, m, 2);
  const tris0 = m.idx.length / 3;
  m = simplify(m, ratio);
  const n = m.pos.length / 3;
  const nrm = new Float32Array(n * 3);
  const col = new Float32Array(n * 4);
  const joints16 = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  const uvs = uv ? new Float32Array(n * 2) : undefined;
  for (let i = 0; i < n; i++) {
    const p: V3 = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
    const g = gradient(f, p);
    nrm.set(g, i * 3);
    // Ambient occlusion from the distance field: how much the surroundings close in.
    let occ = 0;
    let wsum = 0;
    for (let s = 1; s <= 5; s++) {
      const dd = 0.012 * s * s * 0.5 + 0.006;
      const q = add(p, mul(g, dd));
      occ += (dd - Math.max(0, scene(q))) / dd / s;
      wsum += 1 / s;
    }
    const ao = Math.max(0.32, Math.min(1, 1 - (occ / wsum) * 0.9));
    col.set([ao, ao, ao, 1], i * 4);
    const ws = skin(p);
    for (let k = 0; k < 4; k++) {
      joints16[i * 4 + k] = ws[k] ? DEFORM.indexOf(ws[k][0]) : 0;
      weights[i * 4 + k] = ws[k] ? ws[k][1] : 0;
    }
    if (uvs && uv) uvs.set(uv(p), i * 2);
  }
  console.log(`${name.padEnd(10)} ${tris0.toString().padStart(7)} → ${(m.idx.length / 3).toString().padStart(6)} tris, ${n} verts, ${Date.now() - t0} ms`);
  return { name, m, nrm, col, uv: uvs, joints: joints16, weights, material };
}

/** Skin weights: the owner bone, blended with its parent and children by distance. */
function skinFrom(ownerAt: (p: V3) => string) {
  return (p: V3): [string, number][] => {
    const b = ownerAt(p);
    const cands = new Set<string>([b]);
    const par = parentOf[b];
    if (par) cands.add(par);
    for (const c of childrenOf[b] ?? []) if (DEFORM.includes(c)) cands.add(c);
    // The spine is one flexible chain.
    if (b.startsWith('Spine') || b === 'Hips') for (const s of ['Hips', 'Spine', 'Spine1', 'Spine2']) cands.add(s);
    if (b === 'Head') cands.delete('HeadTop_End');
    const ws: [string, number][] = [];
    for (const c of cands) {
      if (!DEFORM.includes(c)) continue;
      const [a, e] = segOf(c);
      const d = len(sub(a, e)) < 1e-6 ? len(sub(p, a)) : segDist(p, a, e);
      ws.push([c, 1 / (Math.pow(d + 0.01, 5))]);
    }
    // Rigid parts.
    if (b === 'Head' && p[1] > 1.69) return [['Head', 1]];
    if (b.endsWith('Hand')) {
      const L = b.startsWith('Left') ? 'Left' : 'Right';
      const t = dot(sub(p, JP[`${L}Hand`]), norm(sub(JP[`${L}HandEnd`], JP[`${L}Hand`])));
      if (t > 0.02) return [[b, 1]];
    }
    ws.sort((x, y) => y[1] - x[1]);
    const top = ws.slice(0, 3);
    const s = top.reduce((a, x) => a + x[1], 0);
    return top.map(([n, w]) => [n, w / s] as [string, number]).filter(([, w]) => w > 0.02);
  };
}
const skinBody = skinFrom(owner);
const ownerLeg = (p: V3) => {
  const L = fLegL(p) < fLegR(p) ? 'Left' : 'Right';
  if (p[1] > 0.99) return 'Hips';
  return Math.abs(p[1] - JP[`${L}Leg`][1]) < 0.04 ? `${L}Leg` : `${L}UpLeg`;
};
const ownerFoot = (p: V3) => (p[0] > 0 ? 'LeftFoot' : 'RightFoot');

const cylUV = (p: V3): [number, number] => [Math.atan2(p[0], p[2]) / (2 * Math.PI) + 0.5, (p[1] - 0.88) / 0.72];

/* ---------------- run ---------------- */

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const t0 = Date.now();
const H = 0.0055;
const parts: Part[] = [];
parts.push(build('body', body, [-0.73, -0.01, -0.2], [0.73, 2.0, 0.21], H, 0.07, 'skin', skinBody));
parts.push(build('jersey', jersey, [-0.26, 0.85, -0.18], [0.26, 1.62, 0.2], H, 0.08, 'jersey', skinBody, cylUV));
parts.push(build('shorts', shorts, [-0.3, 0.5, -0.2], [0.3, 1.08, 0.2], H, 0.08, 'shorts', skinFrom(ownerLeg), cylUV));
parts.push(build('shoes', shoe, [-0.25, -0.01, -0.14], [0.25, 0.22, 0.27], H * 0.8, 0.1, 'shoe', skinFrom(ownerFoot)));
for (const st of ['short', 'fade', 'afro', 'locs']) parts.push(build(`hair-${st}`, hair(st), [-0.15, 1.6, -0.16], [0.15, 1.98, 0.15], H * 0.8, 0.12, 'hair', () => [['Head', 1]]));
// Eyes: small spheres in the sockets.
const eyes = (p: V3) => Math.min(len(sub(p, [0.032, 1.778, 0.074])) - 0.012, len(sub(p, [-0.032, 1.778, 0.074])) - 0.012);
const iris = (p: V3) => Math.min(len(sub(p, [0.032, 1.778, 0.0835])) - 0.0058, len(sub(p, [-0.032, 1.778, 0.0835])) - 0.0058);
parts.push(build('eyes', eyes, [-0.06, 1.75, 0.05], [0.06, 1.81, 0.1], 0.0018, 0.3, 'eye', () => [['Head', 1]]));
parts.push(build('iris', iris, [-0.05, 1.765, 0.07], [0.05, 1.79, 0.095], 0.0012, 0.4, 'iris', () => [['Head', 1]]));
console.log(`built in ${Date.now() - t0} ms`);

/* ---------------- glTF ---------------- */

const doc = new Document();
const buf = doc.createBuffer();
const scn = doc.createScene('athlete');
const nodes: Record<string, GNode> = {};
for (const j of joints) {
  const par = j.parent ? JP[j.parent] : ([0, 0, 0] as V3);
  const n = doc.createNode(j.name).setTranslation(sub(j.p, par) as [number, number, number]);
  nodes[j.name] = n;
  if (j.parent) nodes[j.parent].addChild(n);
}
const rootNode = doc.createNode('Armature');
rootNode.addChild(nodes.Hips);
scn.addChild(rootNode);
const ibm = new Float32Array(DEFORM.length * 16);
DEFORM.forEach((b, i) => {
  const p = JP[b];
  ibm.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -p[0], -p[1], -p[2], 1], i * 16);
});
const skin = doc
  .createSkin('skin')
  .setSkeleton(nodes.Hips)
  .setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));
for (const b of DEFORM) skin.addJoint(nodes[b]);

const mats: Record<string, ReturnType<typeof doc.createMaterial>> = {};
const mat = (n: string) => (mats[n] ??= doc.createMaterial(n).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.6).setMetallicFactor(0));
for (const pt of parts) {
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pt.m.pos).setBuffer(buf))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(pt.nrm).setBuffer(buf))
    .setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(pt.col).setBuffer(buf))
    .setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(pt.joints).setBuffer(buf))
    .setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(pt.weights).setBuffer(buf))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(pt.m.idx).setBuffer(buf))
    .setMaterial(mat(pt.material));
  if (pt.uv) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(pt.uv).setBuffer(buf));
  const mesh = doc.createMesh(pt.name).addPrimitive(prim);
  const node = doc.createNode(pt.name).setMesh(mesh).setSkin(skin);
  scn.addChild(node);
}

await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, quantizeWeight: 8 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const glb = await io.writeBinary(doc);
mkdirSync('public/models', { recursive: true });
writeFileSync('public/models/athlete.glb', glb);
console.log(`public/models/athlete.glb ${(glb.byteLength / 1024).toFixed(0)} KB`);
