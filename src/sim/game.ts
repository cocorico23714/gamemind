/**
 * Game flow: passes, catches, steals, shots, makes and misses, caroms, rebounds,
 * possession changes, inbounds and the shot clock. Every ball event is also written
 * to the recorder as a ball segment, so the 3D view draws exactly what happened.
 */
import { clamp, dist, distToRim, isThree, shotArc } from '@/engine/court';
import type { Anim, Bi } from '@/engine/types';
import {
  DT,
  RIM,
  add,
  ballSeg,
  brain,
  callout,
  holder,
  len,
  norm,
  other,
  posA,
  say,
  segDist,
  setTask,
  sub,
  toW,
  toward,
  type Agent,
  type Recorder,
  type Side,
  type World,
} from './core';

export const PASS_SPEED = { chest: 9.5, bounce: 7.6, skip: 11, lob: 7.2, pocket: 6.8, kick: 10.5, dump: 7.4 } as const;

const nameOf = (w: World, id: string) => w.byId[id].def.name.split(' ').slice(-1)[0];

/* ---------------- shooting model ---------------- */

export type ShotKind = 'rim' | 'floater' | 'mid' | 'three';

export function shotKind(p: { x: number; z: number }): ShotKind {
  const r = distToRim(p);
  if (r < 1.7) return 'rim';
  if (r < 4.3) return 'floater';
  return isThree(p) ? 'three' : 'mid';
}

/** Probability this player makes this shot from here, with this much space. */
export function makeProb(w: World, a: Agent, at: { x: number; z: number }, space: number, pullup: boolean, protector = 0, closest?: string | null): number {
  const k = shotKind(at);
  const A = a.def.attrs;
  let p: number;
  if (k === 'rim') p = 0.45 + A.finishing * 0.0028;
  else if (k === 'floater') p = 0.33 + (A.mid * 0.6 + A.finishing * 0.4) * 0.0019;
  else if (k === 'mid') p = 0.29 + A.mid * 0.0021;
  else p = 0.17 + A.three * 0.0027 + (Math.abs(at.x) > 6.3 && at.z < 3 ? 0.025 : 0);
  if (k === 'three' && distToRim(at) > 8.2) p -= (distToRim(at) - 8.2) * 0.06;
  // A hand in the face matters.
  // A hand in the face matters, and a body at the rim matters more.
  const c = k === 'rim' ? (space < 0.8 ? 0.6 : space < 1.4 ? 0.78 : space < 2.3 ? 0.94 : 1.05) : space < 0.8 ? 0.7 : space < 1.4 ? 0.86 : space < 2.3 ? 0.96 : 1.05;
  p *= c;
  if (pullup && k !== 'rim') p *= 0.92;
  if (protector > 0 && (k === 'rim' || k === 'floater')) p *= 1 - protector * 0.36;
  // Size: a big finishing over a small defender (or a guard challenging a big at the rim).
  if (closest && (k === 'rim' || k === 'floater') && space < 2.0) {
    const diff = a.def.heightCm - w.byId[closest].def.heightCm;
    p *= 1 + clamp(diff / 60, -0.12, 0.3);
  }
  // Execution: low-level teams miss more of the same looks.
  const lvl = w.cfg.teams[a.side].level;
  p *= { rookie: 0.9, semipro: 0.94, pro: 0.97, allstar: 1, superstar: 1.02, hof: 1.03 }[lvl];
  return clamp(p, 0.04, 0.82);
}

export const shotPts = (at: { x: number; z: number }) => (shotKind(at) === 'three' ? 3 : 2);

/** Space between a shooter and his closest defender, and how much a rim protector is in the way. */
export function spaceAt(w: World, id: string): { space: number; protector: number; closest: string | null } {
  const me = posA(w, id);
  let space = 9;
  let closest: string | null = null;
  let protector = 0;
  for (const d of w.agents) {
    if (d.side === w.byId[id].side) continue;
    const p = posA(w, d.id);
    const dd = dist(p, me);
    // A defender behind the shooter barely bothers the shot.
    const toRim = norm(sub(RIM, me));
    const inFront = (p.x - me.x) * toRim.x + (p.z - me.z) * toRim.z > -0.3;
    const eff = inFront ? dd : dd + 1.2;
    if (eff < space) {
      space = eff;
      closest = d.id;
    }
    if (distToRim(p) < 2.4 && dd < 2.6) protector = Math.max(protector, (d.def.attrs.rimProtect / 100) * (1 - dd / 2.6));
  }
  return { space, protector, closest };
}

/* ---------------- passing ---------------- */

export function passRisk(w: World, from: string, to: string, kind: keyof typeof PASS_SPEED = 'chest'): { risk: number; thief: string | null } {
  const a = posA(w, from);
  const b = posA(w, to);
  let risk = 0;
  let thief: string | null = null;
  for (const d of w.agents) {
    if (d.side === w.offense) continue;
    const p = posA(w, d.id);
    const { d: off, u } = segDist(p, a, b);
    if (u < 0.12 || u > 0.94) continue;
    const reach = 0.5 + (d.def.attrs.perimeterD / 100) * 0.45 + brain(w, d).helpDepth * 0.2;
    if (off > reach) continue;
    const r = (1 - off / reach) * (kind === 'lob' ? 0.35 : kind === 'bounce' ? 0.75 : 1) * 0.6;
    if (r > risk) {
      risk = r;
      thief = d.id;
    }
  }
  const length = dist(a, b);
  if (length > 9) risk += (length - 9) * 0.03;
  // Passing out of a trap: two defenders on the ball make every pass harder.
  let onBall = 0;
  for (const d of w.agents) if (d.side !== w.offense && dist(posA(w, d.id), a) < 2.2) onBall++;
  if (onBall >= 2) {
    risk += 0.05;
    // Nobody in the lane: the nearest interceptor still gets a hand on a rushed pass.
    if (!thief) {
      let bd = 3;
      for (const d of w.agents) {
        if (d.side === w.offense) continue;
        const { d: off, u } = segDist(posA(w, d.id), a, b);
        if (u > 0.25 && off < bd) {
          bd = off;
          thief = d.id;
        }
      }
    }
  }
  return { risk: clamp(risk), thief };
}

export function startPass(w: World, r: Recorder, from: string, to: string, kind: keyof typeof PASS_SPEED) {
  const a = posA(w, from);
  const rec = w.byId[to];
  // Lead the receiver: throw to where he will be.
  const leadT = Math.min(0.5, dist(a, posA(w, to)) / PASS_SPEED[kind]);
  const recVelA = w.attack === 'near' ? rec.vel : { x: -rec.vel.x, z: -rec.vel.z };
  const b = add(posA(w, to), recVelA, leadT * 0.8);
  const flight = Math.max(0.25, dist(a, b) / PASS_SPEED[kind] + (kind === 'lob' ? 0.35 : 0));
  const { risk, thief } = passRisk(w, from, to, kind);
  let steal: string | undefined;
  if (thief && w.rand() < risk * 0.55) steal = thief;
  w.ball = { mode: 'pass', from, to, t0: w.t, t1: w.t + flight * (steal ? 0.55 : 1), a, b, kind, steal };
  w.byId[from].act = { anim: 'pass', until: w.t + 0.32 };
  ballSeg(r, { t0: w.t - r.t0, t1: w.t - r.t0 + flight, type: 'pass', from, to: steal ?? to, pass: kind });
  w.board[w.offense].lastPassT = w.t;
  w.board[w.offense].lastPasser = from;
}

/* ---------------- shots ---------------- */

export type Finish = 'layup' | 'reverse' | 'euro' | 'dunk' | 'alleyoop' | 'floater' | 'stepback' | 'putback' | 'dropstep' | 'hook' | 'upunder' | 'faceup';

const FINISH: Record<Finish, { anim: Anim; release: number; en: string; fr: string }> = {
  layup: { anim: 'layup', release: 0.34, en: 'lays it up', fr: 'monte au lay-up' },
  reverse: { anim: 'reverse', release: 0.42, en: 'goes under the rim for a reverse layup', fr: 'passe sous le cercle pour un lay-up renversé' },
  euro: { anim: 'euro', release: 0.52, en: 'euro-steps around the helper', fr: 'contourne l’aide en euro step' },
  dunk: { anim: 'dunk', release: 0.4, en: 'rises for the dunk', fr: 's’élève pour le dunk' },
  alleyoop: { anim: 'alleyoop', release: 0.16, en: 'catches the lob in the air: alley-oop', fr: 'attrape le lob en l’air : alley-oop' },
  floater: { anim: 'floater', release: 0.3, en: 'floats it over the big', fr: 'tente le floater par-dessus l’intérieur' },
  putback: { anim: 'layup', release: 0.24, en: 'puts the rebound back up', fr: 'remet le rebond au panier' },
  dropstep: { anim: 'dropstep', release: 0.58, en: 'drop-steps to the baseline and finishes', fr: 'part en drop step ligne de fond et finit' },
  hook: { anim: 'hook', release: 0.46, en: 'turns into a jump hook', fr: 'se retourne pour un bras roulé' },
  upunder: { anim: 'upunder', release: 0.86, en: 'fakes, then steps under for the finish', fr: 'feinte, puis passe dessous pour finir' },
  faceup: { anim: 'shoot', release: 0.5, en: 'faces up and shoots', fr: 'se tourne face au cercle et tire' },
  stepback: { anim: 'stepback', release: 0.56, en: 'steps back for the jumper', fr: 'recule d’un appui pour tirer' },
};

export function startShot(w: World, r: Recorder, id: string, pullup: boolean, finish?: Finish, p0?: number) {
  const a = w.byId[id];
  const here = posA(w, id);
  const { space, protector, closest } = spaceAt(w, id);
  let k = shotKind(here);
  const F = finish ? FINISH[finish] : null;
  const release = F ? F.release : k === 'rim' ? 0.28 : 0.42;
  // Where the ball leaves the hand: he keeps moving during a finish, hops back on a step-back.
  const velA = w.attack === 'near' ? a.vel : { x: -a.vel.x, z: -a.vel.z };
  let at = here;
  if (finish === 'stepback') at = toward(here, RIM, -0.85);
  else if (finish === 'dunk' || finish === 'alleyoop') at = toward(RIM, here, Math.min(0.55, distToRim(here)));
  else if (finish === 'reverse') at = { x: RIM.x - Math.sign(here.x - RIM.x || 1) * 0.55, z: RIM.z - 0.15 };
  else if (finish === 'dropstep') at = { x: RIM.x + Math.sign(here.x - RIM.x || 1) * 0.75, z: RIM.z + 0.05 };
  else if (finish === 'upunder') at = toward(RIM, here, Math.min(0.95, distToRim(here)));
  else if (finish === 'hook') at = { x: here.x * 0.6, z: here.z + 0.25 };
  else if (finish === 'faceup') at = here;
  else if (finish === 'layup' || finish === 'euro' || finish === 'putback') at = toward(RIM, here, Math.min(1.05, distToRim(here)));
  void velA;
  // The move changes the look he gets.
  // Finishes are judged where the ball is released, not where the move started.
  const judged = finish && finish !== 'floater' ? at : here;
  let p = makeProb(w, a, judged, space + (finish === 'euro' ? 0.6 : finish === 'stepback' ? 0.8 : finish === 'floater' ? 0.9 : finish === 'reverse' || finish === 'putback' ? 0.3 : 0), pullup || finish === 'stepback', finish === 'reverse' || finish === 'floater' ? protector * 0.5 : protector, closest);
  if (finish === 'dunk') p = Math.max(p, 0.9 - protector * 0.25);
  if (finish === 'alleyoop') p = 0.86 - protector * 0.2;
  // A move whose odds the play has already worked out (post moves).
  if (p0 !== undefined) p = clamp(p0, 0.04, 0.9);
  const pts = shotPts(judged);
  const slam = finish === 'dunk' || finish === 'alleyoop';
  const flight = slam ? 0.16 : shotArc(distToRim(at)).flight;
  k = shotKind(judged);
  let blocked: string | undefined;
  if (closest && (k === 'rim' || k === 'floater') && space < 1.0 && finish !== 'alleyoop') {
    const d = w.byId[closest];
    if (w.rand() < (0.1 * (d.def.attrs.rimProtect / 100) * brain(w, d).contest + 0.02) * (finish === 'euro' || finish === 'reverse' || finish === 'hook' ? 0.5 : finish === 'upunder' ? 0.25 : 1)) blocked = closest;
  }
  const made = !blocked && w.rand() < p;
  w.ball = { mode: 'shot', shooter: id, t0: w.t + release, t1: w.t + release + flight, from: at, made, pts, blocked, rim: RIM };
  a.act = { anim: F ? F.anim : 'shoot', until: w.t + Math.max(0.75, release + 0.4) };
  ballSeg(r, { t0: w.t - r.t0, t1: w.t + release - r.t0, type: 'hold', holder: id });
  ballSeg(r, { t0: w.t + release - r.t0, t1: w.t + release + flight - r.t0, type: 'shot', from: id, made, rim: toW(w, RIM), at: finish ? toW(w, at) : undefined, flat: slam || undefined });
  if (finish) {
    // Carry him through the move: to the rim on a finish, back on a step-back.
    setTask(w, a, { kind: `finish-${finish}`, to: at, gait: finish === 'stepback' ? 'run' : 'sprint', face: 'rim' }, { key: `finish-${finish}`, vars: { pct: Math.round(p * 100) } });
    a.nextThink = w.t + release + 0.3;
  }
  w.phase = 'shot';
  const label: Record<ShotKind, Bi> = {
    rim: { en: 'at the rim', fr: 'près du cercle' },
    floater: { en: 'floater', fr: 'floater' },
    mid: { en: 'mid-range', fr: 'mi-distance' },
    three: { en: 'three', fr: 'à trois points' },
  };
  const open = { en: space > 2.3 ? 'open' : space > 1.2 ? 'some space' : 'contested', fr: space > 2.3 ? 'seul' : space > 1.2 ? 'un peu d’espace' : 'contesté' };
  if (F) say(w, { en: `${nameOf(w, id)} ${F.en} (${Math.round(p * 100)}%, ${open.en})`, fr: `${nameOf(w, id)} ${F.fr} (${Math.round(p * 100)} %, ${open.fr})` }, 'off');
  else say(w, { en: `${nameOf(w, id)} shoots: ${label[k].en} (${Math.round(p * 100)}%, ${open.en})`, fr: `${nameOf(w, id)} tire : ${label[k].fr} (${Math.round(p * 100)} %, ${open.fr})` }, 'off');
  w.board[w.offense].shotBy = id;
}

/* ---------------- possession changes ---------------- */

/** A defender takes the ball off the dribbler: turnover. */
export function strip(w: World, r: Recorder, thief: string, text: Bi) {
  callout(w, thief, { en: 'Strip!', fr: 'Volé !' }, 'def');
  say(w, text, 'def');
  w.ball = { mode: 'held', holder: thief, dribbling: true, since: w.t };
  ballSeg(r, { t0: w.t - r.t0, t1: w.t - r.t0 + 60, type: 'hold', holder: thief });
  w.byId[thief].act = { anim: 'catch', until: w.t + 0.3 };
  w.result = { kind: 'turnover', by: w.offense, pts: 0 };
  changePossession(w, other(w.offense), 'steal');
}

export function changePossession(w: World, to: Side, how: 'rebound' | 'steal' | 'made' | 'violation') {
  w.offense = to;
  w.attack = to === 'A' ? 'near' : 'far';
  w.shotClock = 24;
  w.phase = how === 'made' ? 'inbound' : 'advance';
  w.possessionStart = w.t;
  w.board[to] = { transition: how !== 'made', started: w.t };
  w.board[other(to)] = { retreat: true, started: w.t };
  for (const a of w.agents) {
    a.nextThink = w.t + 0.05;
    a.slot = undefined;
  }
}

/* ---------------- per-tick ball update ---------------- */

export function stepBall(w: World, r: Recorder) {
  const b = w.ball;
  const rt = (t: number) => t - r.t0;
  if (b.mode === 'pass' && w.t >= b.t1) {
    const catcher = b.steal ?? b.to;
    w.ball = { mode: 'held', holder: catcher, dribbling: false, since: w.t };
    w.byId[catcher].act = { anim: 'catch', until: w.t + 0.3 };
    ballSeg(r, { t0: rt(w.t), t1: rt(w.t) + 60, type: 'hold', holder: catcher });
    // A lob caught at the rim with nobody on top of him: finish it in the air.
    if (!b.steal && b.kind === 'lob' && dist(b.a, b.b) < 10 && distToRim(posA(w, catcher)) < 2.4 && spaceAt(w, catcher).space > 0.7 && (w.byId[catcher].def.heightCm >= 198 || w.byId[catcher].def.attrs.finishing >= 84)) {
      callout(w, catcher, { en: 'Alley-oop!', fr: 'Alley-oop !' }, 'off');
      startShot(w, r, catcher, false, 'alleyoop');
      return;
    }
    // The dish on a break: caught in stride at the rim, he goes straight up.
    const ob = w.board[w.offense] as { breakDish?: string };
    if (!b.steal && ob.breakDish === catcher && distToRim(posA(w, catcher)) < 3.4) {
      ob.breakDish = undefined;
      const c = w.byId[catcher];
      startShot(w, r, catcher, false, (c.def.heightCm >= 198 || c.def.attrs.finishing >= 86) && spaceAt(w, catcher).space > 1.4 ? 'dunk' : 'layup');
      return;
    }
    ob.breakDish = undefined;
    if (b.steal) {
      callout(w, catcher, { en: 'Steal!', fr: 'Interception !' }, 'def');
      say(w, { en: `${nameOf(w, catcher)} jumps the passing lane: steal.`, fr: `${nameOf(w, catcher)} coupe la ligne de passe : interception.` }, 'def');
      w.result = { kind: 'turnover', by: w.offense, pts: 0 };
      changePossession(w, other(w.offense), 'steal');
    }
    return;
  }
  if (b.mode === 'shot' && w.t >= b.t1) {
    if (b.made) {
      w.score[w.offense] += b.pts;
      callout(w, b.shooter, { en: b.pts === 3 ? '+3' : '+2', fr: b.pts === 3 ? '+3' : '+2' }, 'off');
      say(w, { en: `Good! ${w.cfg.teams.A.name.en} ${w.score.A} – ${w.score.B} ${w.cfg.teams.B.name.en}`, fr: `Panier ! ${w.cfg.teams.A.name.fr} ${w.score.A} – ${w.score.B} ${w.cfg.teams.B.name.fr}` }, 'off');
      // Through the net, onto the floor under the basket.
      const rimW = toW(w, RIM);
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const y = Math.max(0.12, 3.0 - 3.4 * u * u - 0.3 * u + (u > 0.75 ? Math.abs(Math.sin((u - 0.75) * 12)) * 0.25 : 0));
        pts.push({ t: rt(w.t) + u * 0.9, x: rimW.x, y, z: rimW.z + (w.attack === 'near' ? 0.3 : -0.3) * u });
      }
      ballSeg(r, { t0: rt(w.t), t1: rt(w.t) + 60, type: 'free', pts });
      w.result = { kind: 'made', by: w.offense, pts: b.pts };
      w.ball = { mode: 'dead', until: w.t + 0.9, next: 'inbound' };
      w.board[w.offense].madeAt = w.t;
      return;
    }
    // A miss caroms: long off threes, short off layups, mostly to the far side.
    const from = b.from;
    const away = norm({ x: -from.x + (w.rand() - 0.5) * 6, z: 1.6 + w.rand() * 2.2 });
    const r0 = b.pts === 3 ? 2.4 + w.rand() * 2.6 : 1.2 + w.rand() * 2.2;
    const land = { x: clamp(RIM.x + away.x * r0, -6.8, 6.8), z: clamp(RIM.z + Math.abs(away.z) * r0 * 0.8 + 0.3, 0.4, 8) };
    const landT = w.t + 0.55 + r0 * 0.12;
    w.ball = { mode: 'loose', t0: w.t, land, landT, bounces: 0 };
    w.phase = 'rebound';
    if (b.blocked) {
      callout(w, b.blocked, { en: 'Blocked!', fr: 'Contré !' }, 'def');
      say(w, { en: `${nameOf(w, b.blocked)} blocks it.`, fr: `${nameOf(w, b.blocked)} contre le tir.` }, 'def');
    }
    const rimW = toW(w, RIM);
    const lw = toW(w, land);
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const y = 3.15 + (b.blocked ? 0.5 : 1.3) * Math.sin(Math.PI * u) * (1 - u * 0.5) - 2.2 * u * u;
      pts.push({ t: rt(w.t) + u * (landT - w.t), x: rimW.x + (lw.x - rimW.x) * u, y: Math.max(0.12, y), z: rimW.z + (lw.z - rimW.z) * u });
    }
    ballSeg(r, { t0: rt(w.t), t1: rt(w.t) + 60, type: 'free', pts });
    return;
  }
  if (b.mode === 'loose' && w.t >= b.landT) {
    // Who gets it: position, size, effort, and whether he was boxed out.
    let best: Agent | null = null;
    let bestScore = -Infinity;
    for (const a of w.agents) {
      const p = posA(w, a.id);
      const d = dist(p, b.land);
      if (d > 3.0) continue;
      const height = (a.def.heightCm - 185) / 35;
      let s = (1 - d / 3.0) * 1.4 + height * 0.55 + (a.def.attrs.interiorD / 100) * 0.2 + w.rand() * 0.55;
      if (a.side !== w.offense) s += 0.35; // defenders start inside
      // Boxed out: an opponent between him and the ball, touching him.
      for (const o of w.agents) {
        if (o.side === a.side) continue;
        const op = posA(w, o.id);
        if (dist(op, p) < 0.95 && dist(op, b.land) < d - 0.2) s -= 0.55;
      }
      if (s > bestScore) {
        bestScore = s;
        best = a;
      }
    }
    if (!best) {
      // Nobody there: it bounces on toward the nearest player.
      let near: Agent = w.agents[0];
      let nd = Infinity;
      for (const a of w.agents) {
        const d = dist(posA(w, a.id), b.land);
        if (d < nd) {
          nd = d;
          near = a;
        }
      }
      const next = { x: b.land.x + (posA(w, near.id).x - b.land.x) * 0.5, z: b.land.z + (posA(w, near.id).z - b.land.z) * 0.5 };
      const lw0 = toW(w, b.land);
      const lw1 = toW(w, next);
      const T = 0.55;
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        pts.push({ t: rt(w.t) + u * T, x: lw0.x + (lw1.x - lw0.x) * u, y: 0.12 + Math.sin(Math.PI * u) * 0.8, z: lw0.z + (lw1.z - lw0.z) * u });
      }
      ballSeg(r, { t0: rt(w.t), t1: rt(w.t) + 60, type: 'free', pts });
      w.ball = { mode: 'loose', t0: w.t, land: next, landT: w.t + T, bounces: b.bounces + 1 };
      return;
    }
    w.ball = { mode: 'held', holder: best.id, dribbling: false, since: w.t };
    best.act = { anim: 'rebound', until: w.t + 0.45 };
    ballSeg(r, { t0: rt(w.t), t1: rt(w.t) + 60, type: 'hold', holder: best.id });
    if (best.side === w.offense) {
      callout(w, best.id, { en: 'Offensive board', fr: 'Rebond offensif' }, 'off');
      say(w, { en: `${nameOf(w, best.id)} grabs the offensive rebound.`, fr: `${nameOf(w, best.id)} prend le rebond offensif.` }, 'off');
      w.shotClock = Math.max(w.shotClock, 14);
      w.phase = 'attack';
      w.board[w.offense].oreb = w.t;
    } else {
      callout(w, best.id, { en: 'Rebound', fr: 'Rebond' }, 'def');
      say(w, { en: `${nameOf(w, best.id)} secures the defensive rebound.`, fr: `${nameOf(w, best.id)} sécurise le rebond défensif.` }, 'def');
      w.result = { kind: 'miss-def', by: w.offense, pts: 0 };
      changePossession(w, other(w.offense), 'rebound');
    }
    return;
  }
  if (b.mode === 'dead' && w.t >= b.until && b.next === 'inbound') {
    // After a make, the other team takes it out.
    changePossession(w, other(w.offense), 'made');
    w.ball = { mode: 'dead', until: Infinity, next: 'end' };
    return;
  }
  // The shot clock runs while the ball is live in the offense's hands or in the air between them.
  if (b.mode === 'held' || b.mode === 'pass') w.shotClock -= DT;
}

/** Ball picked up from the floor after a make, by the inbounder. */
export function pickUp(w: World, r: Recorder, id: string) {
  w.ball = { mode: 'held', holder: id, dribbling: false, since: w.t };
  w.byId[id].act = { anim: 'catch', until: w.t + 0.3 };
  ballSeg(r, { t0: w.t - r.t0, t1: w.t - r.t0 + 60, type: 'hold', holder: id });
}

export function startDribble(w: World) {
  if (w.ball.mode === 'held') w.ball.dribbling = true;
}

export const speedOf = (a: Agent) => len(a.vel);
export const isHolder = (w: World, id: string) => holder(w) === id;
export { nameOf };
