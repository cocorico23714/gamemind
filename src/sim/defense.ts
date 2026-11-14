/**
 * Defensive intelligence. Five defenders share one picture of the floor (the team
 * blackboard): who guards whom, who is the low man and the nail, whether a screen
 * is being covered and how, whether the ball is beating its man and who helps,
 * who rotates behind the helper, and who closes out where the ball goes.
 *
 * Every defender reads that picture with a delay (his reaction time, from the level
 * and his IQ), then picks his spot. The system the team plays (man, switch, drop,
 * hedge, blitz, ICE, the zones, half-court pressure, full-court press) changes
 * where those spots are and who does what.
 */
import { retreatJobs } from '@/brain/transition';
import { helpSpots, planHelp, planKick, type HelpPlan } from '@/brain/rotations';
import { directDefense, playOf } from '@/brain/play';
import { clamp, dist, distToRim } from '@/engine/court';
import type { Vec2 } from '@/engine/types';
import {
  RIM,
  add,
  ballA,
  brain,
  callout,
  say,
  dot,
  holder,
  len,
  lerp2,
  norm,
  perp,
  posA,
  setTask,
  sub,
  toward,
  type Agent,
  type DefSystem,
  type Task,
  type Why,
  type World,
} from './core';
import { CHASE, ZONES, zoneSlots, zoneSpot, type ZoneId } from './zones';

/* ---------------- perception with a delay ---------------- */

interface Snap {
  t: number;
  pos: Record<string, Vec2>; // world
  holder: string | null;
  ball: Vec2; // world
}
const HIST = new WeakMap<World, Snap[]>();

export function remember(w: World) {
  let h = HIST.get(w);
  if (!h) HIST.set(w, (h = []));
  const pos: Record<string, Vec2> = {};
  for (const a of w.agents) pos[a.id] = { ...a.p };
  const b = ballA(w);
  h.push({ t: w.t, pos, holder: holder(w), ball: w.attack === 'near' ? b : { x: -b.x, z: 28 - b.z } });
  while (h.length > 40) h.shift();
}

/** Copy what the defenders remember (for snapshots). */
export function copyMemory(from: World, to: World) {
  HIST.set(to, structuredClone(HIST.get(from) ?? []));
}

/** What a defender "sees": the floor as it was `lag` seconds ago, attack frame. */
function seen(w: World, lag: number) {
  const h = HIST.get(w) ?? [];
  let s = h[h.length - 1];
  for (let i = h.length - 1; i >= 0; i--) {
    if (h[i].t <= w.t - lag) {
      s = h[i];
      break;
    }
  }
  const conv = (p: Vec2) => (w.attack === 'near' ? p : { x: -p.x, z: 28 - p.z });
  return {
    pos: (id: string) => (s ? conv(s.pos[id] ?? w.byId[id].p) : posA(w, id)),
    holder: s ? s.holder : holder(w),
    ball: s ? conv(s.ball) : ballA(w),
  };
}

/* ---------------- blackboard ---------------- */

interface DefBoard {
  system: DefSystem;
  man: Record<string, string>; // defender → offensive player
  home: Record<string, string>;
  zone?: Record<string, string>; // defender → zone slot
  /** Zone press: on from the inbound until the ball crosses half court; who plays which line. */
  pressOn?: boolean;
  pressSlots?: Record<string, string>;
  pressTrap?: number;
  /** A trapper who just poked the ball away (the simulator finishes the steal). */
  pressSteal?: string;
  /** Junk defenses: chaser → the scorer he guards man-to-man. */
  chase?: Record<string, string>;
  cover?: { kind: 'drop' | 'hedge' | 'blitz' | 'ice' | 'switch'; S: string; SD: string; OD: string; H: string; t0: number };
  help?: { helper: string; helperMan: string; rotator?: string; t0: number; driver: string; plan?: HelpPlan; before?: Record<string, string> };
  /** After a kick-out: defenders who took a new man (X-out), until when it is worth saying. */
  xout?: Record<string, number>;
  scramble?: number; // time it started
  closer?: { d: string; until: number };
  trap?: { a: string; b: string; t0: number };
  lastHolder?: string | null;
  retreat?: boolean;
  started?: number;
  matchedAt?: number;
}

const board = (w: World): DefBoard => {
  const side = w.offense === 'A' ? 'B' : 'A';
  return w.board[side] as unknown as DefBoard;
};

function initBoard(w: World) {
  const b = board(w);
  const side = w.offense === 'A' ? 'B' : 'A';
  b.system = w.cfg.teams[side].defense;
  if (!b.man) {
    const defs = w.agents.filter((a) => a.side === side);
    const offs = w.agents.filter((a) => a.side === w.offense);
    const home: Record<string, string> = {};
    // Planned matchups (from the roster), otherwise same position.
    for (const d of defs) {
      const g = d.def.guards;
      if (g && offs.some((o) => o.id === g)) home[d.id] = g;
    }
    for (const d of defs) {
      if (home[d.id]) continue;
      const taken = new Set(Object.values(home));
      const same = offs.find((o) => o.def.pos === d.def.pos && !taken.has(o.id)) ?? offs.find((o) => !taken.has(o.id));
      if (same) home[d.id] = same.id;
    }
    b.home = home;
    b.man = b.retreat ? nearestMatch(w, defs, offs) : { ...home };
    b.matchedAt = w.t;
  }
  if (isZone(b.system) && !b.zone) {
    const defs = w.agents.filter((a) => a.side === side);
    b.zone = zoneSlots(b.system as ZoneId, defs.map((d) => ({ id: d.id, pos: d.def.pos, heightCm: d.def.heightCm, perimeterD: d.def.attrs.perimeterD })));
  }
}

const isZone = (s: DefSystem) => s.startsWith('zone');

/** Greedy matching by distance: the scramble rule ("take the closest man, talk"). */
function nearestMatch(w: World, defs: Agent[], offs: Agent[], prefer?: Record<string, string>): Record<string, string> {
  const pairs: { d: string; o: string; c: number }[] = [];
  for (const d of defs)
    for (const o of offs) {
      let c = dist(posA(w, d.id), posA(w, o.id));
      // Being between the man and the rim is worth more than being close behind him.
      const toRim = norm(sub(RIM, posA(w, o.id)));
      if (dot(sub(posA(w, d.id), posA(w, o.id)), toRim) < 0) c += 1.5;
      if (prefer && prefer[d.id] === o.id) c -= 2.5;
      pairs.push({ d: d.id, o: o.id, c });
    }
  pairs.sort((a, b) => a.c - b.c);
  const out: Record<string, string> = {};
  const usedO = new Set<string>();
  for (const p of pairs) {
    if (out[p.d] || usedO.has(p.o)) continue;
    out[p.d] = p.o;
    usedO.add(p.o);
  }
  return out;
}

/* ---------------- think ---------------- */

export function thinkDefense(w: World) {
  initBoard(w);
  const B = board(w);
  const side = w.offense === 'A' ? 'B' : 'A';
  const defs = w.agents.filter((a) => a.side === side);
  const offs = w.agents.filter((a) => a.side === w.offense);
  const H = holder(w);
  const ball = ballA(w);

  // Zone press: set up on the inbound, played until the ball crosses half court.
  if (B.system === 'press221' || B.system === 'press1211') {
    if (w.phase === 'inbound') B.pressOn = true;
    if (B.pressOn && w.phase !== 'inbound' && ((ball.z < 13.4 && !(B.pressTrap !== undefined && w.ball.mode === 'held' && ball.z > 11.5)) || w.ball.mode === 'shot' || w.ball.mode === 'loose')) {
      B.pressOn = false;
      if (ball.z < 13.4) say(w, { en: 'The press is broken: everyone sprints back and finds a man.', fr: 'La presse est cassée : tout le monde se replie et prend un joueur.' }, 'def');
    }
    if (B.pressOn) {
      zonePress(w, B, defs, H, ball);
      return;
    }
  }

  // Transition: retreat, protect the rim, stop the ball, match up.
  const offPhase = w.phase;
  if (B.retreat) {
    // A break being played with numbers is still transition: the defense is not set until three are back.
    const backN = defs.filter((d) => posA(w, d.id).z < ball.z + 0.3).length;
    const settled = offPhase === 'set' || offPhase === 'action' || (offPhase === 'attack' && backN >= 3) || w.t - (B.started ?? w.t) > 7;
    if (settled && ball.z < 12) {
      B.retreat = false;
      // Back to the planned matchups unless the cross-match is much closer.
      const near = nearestMatch(w, defs, offs, B.home);
      B.man = near;
      B.zone = undefined;
      initBoard(w);
      for (const d of defs) if (B.man[d.id] !== B.home[d.id]) callout(w, d.id, { en: 'Got him', fr: 'Je l’ai' }, 'def');
    } else {
      if (!B.matchedAt || w.t - B.matchedAt > 0.5) {
        B.man = nearestMatch(w, defs, offs, B.man);
        B.matchedAt = w.t;
      }
      if (w.ball.mode === 'shot' || w.ball.mode === 'loose') {
        reboundD(w, defs, offs);
        return;
      }
      // Outnumbered at the rim: one alone delays, two play a tandem.
      const jobs = retreatJobs(w, H, ball, w.ball.mode === 'pass' && !w.ball.steal ? w.ball.b : null);
      const outnumbered = Object.keys(jobs).length > 0;
      for (const d of defs) {
        const j = jobs[d.id];
        if (j) {
          const who = w.ball.mode === 'pass' ? w.ball.to : H;
          go(w, d, j.to, 'ball', { key: j.key, vars: { man: who ? short(w, who) : '' } }, j.sprint ? 'sprint' : 'slide', j.key === 'tr-first-pass' || j.key === 'tr-tandem-top' ? 'contest' : undefined);
        } else transitionD(w, d, B, outnumbered);
      }
      return;
    }
  }

  // Full-court press while the ball is in the backcourt.
  const pressing = B.system === 'press' && ball.z > 14 && w.phase !== 'shot' && w.phase !== 'rebound';
  if (B.system === 'press' && !pressing && ball.z < 13) {
    // After the press is broken, play man in the half court.
  }

  // Shot in the air / loose ball: contest, box out, rebound.
  if (w.ball.mode === 'shot' || w.ball.mode === 'loose') {
    reboundD(w, defs, offs);
    return;
  }

  // Ball changed hands: a closeout on the catch, a scramble after a rotation.
  if (w.ball.mode === 'pass' && !w.ball.steal) {
    closeoutOnFlight(w, B, defs, offs);
  }
  if (H && B.lastHolder && H !== B.lastHolder && B.help) {
    // Kick-out after help: everyone takes the nearest man.
    B.scramble = w.t;
    const before = B.help.before ?? { ...B.man };
    B.help = undefined;
    B.man = nearestMatch(w, defs, offs, B.man);
    // The defender who ran at the catch keeps the ball; whoever had it takes his man.
    const cl = B.closer?.d;
    if (cl && B.man[cl] !== H) {
      const other = defs.find((d) => B.man[d.id] === H);
      if (other) B.man[other.id] = B.man[cl];
      B.man[cl] = H;
    }
    // X-out: everyone who ended up on a new man.
    B.xout = {};
    for (const d of defs) if (B.man[d.id] !== before[d.id] && d.id !== cl) B.xout[d.id] = w.t + 2.2;
  }
  if (H) B.lastHolder = H;
  if (B.scramble && w.t - B.scramble > 2.4 && H && distToRim(posA(w, H)) > 6.5) {
    // Ball back out and stable: return to the planned matchups when it's cheap.
    const home = B.home;
    const costHome = defs.reduce((s, d) => s + dist(posA(w, d.id), posA(w, home[d.id])), 0);
    const costNow = defs.reduce((s, d) => s + dist(posA(w, d.id), posA(w, B.man[d.id])), 0);
    if (B.system !== 'switch' && costHome < costNow + 4) B.man = { ...home };
    B.scramble = undefined;
  }

  if (isZone(B.system) && !pressing) {
    zoneD(w, B, defs);
    return;
  }

  const P = playOf(w);
  const conceptOwnsBall = !!P && P.step !== 'flow';
  if (conceptOwnsBall) B.cover = undefined;
  if (H && !conceptOwnsBall) {
    screenCoverage(w, B, defs, H);
    driveHelp(w, B, defs, H);
    if (B.system === 'pressure' || pressing) trapLogic(w, B, defs, H, pressing);
  }
  const roles = weakRoles(w, B, defs, ball);
  for (const d of defs) {
    if (B.closer && B.closer.d === d.id && w.t < B.closer.until) continue;
    if (P?.dIntent[d.id]) continue; // the concept moves him
    manD(w, B, d, H, roles, pressing);
  }
  // The brain: the active concept's defensive answers.
  directDefense(w);
}

/* ---------------- man-to-man spots ---------------- */

function weakRoles(w: World, B: DefBoard, defs: Agent[], ball: Vec2) {
  // Low man: the weak-side defender nearest the baseline. Nail: the one guarding the
  // weak-side slot/top when the ball is on a wing.
  let low: string | null = null;
  let nail: string | null = null;
  if (Math.abs(ball.x) > 2.2) {
    const weak = defs.filter((d) => {
      const m = B.man[d.id];
      return m && Math.sign(posA(w, m).x) !== Math.sign(ball.x) && m !== holder(w);
    });
    weak.sort((a, b) => posA(w, B.man[a.id]).z - posA(w, B.man[b.id]).z);
    low = weak[0]?.id ?? null;
    const tops = weak.filter((d) => d.id !== low).sort((a, b) => Math.abs(posA(w, B.man[a.id]).x) - Math.abs(posA(w, B.man[b.id]).x));
    nail = tops[0]?.id ?? null;
  }
  return { low, nail };
}

function manD(w: World, B: DefBoard, d: Agent, H: string | null, roles: { low: string | null; nail: string | null }, pressing: boolean) {
  const br = brain(w, d);
  const view = seen(w, br.react);
  const man = B.man[d.id];
  if (!man) return;
  const me = posA(w, d.id);
  const sys = B.system;

  const xo = (B.xout?.[d.id] ?? 0) > w.t;

  // Special jobs first.
  if (B.help?.helper === d.id && H) return helpTask(w, d, H, view.pos(H));
  if (B.help?.rotator === d.id) {
    const m = B.help.helperMan;
    const mp = view.pos(m);
    const spot = lerp2(mp, RIM, 0.32);
    return go(w, d, spot, 'ball', { key: 'rotate', vars: { man: short(w, m), helper: short(w, B.help.helper) } }, 'run');
  }
  if (B.help?.plan && H) {
    const plan = B.help.plan;
    const sp = helpSpots(w, plan, B.man, d.id);
    // The stunt is one jab at the ball, then straight back to his man.
    if (sp && sp.key === 'rot-stunt' && w.t - B.help.t0 < 0.7) return go(w, d, sp.to, 'ball', { key: 'rot-stunt', vars: { man: short(w, H), own: short(w, man) } }, 'slide', 'contest');
    if (sp && sp.key === 'rot-split' && plan.splitMen) return go(w, d, sp.to, 'ball', { key: 'rot-split', vars: { a: short(w, plan.splitMen[0]), b: short(w, plan.splitMen[1]) } }, 'run');
  }
  if (B.trap && (B.trap.a === d.id || B.trap.b === d.id) && H) {
    const hp = posA(w, H);
    const side = B.trap.a === d.id ? 1 : -1;
    const spot = add(toward(hp, RIM, 0.75), perp(norm(sub(RIM, hp))), side * 0.6);
    return go(w, d, spot, 'ball', { key: 'trap', vars: { man: short(w, H) } }, 'run', 'contest');
  }
  if (B.cover && H) {
    const c = B.cover;
    if (c.SD === d.id || c.OD === d.id) {
      const done = coverTask(w, B, d, H);
      if (done) return;
    }
  }

  const burst = (w.board[w.offense] as { burst?: { id: string; until: number } }).burst;
  if (man === H && burst && burst.id === H && w.t < burst.until) return; // beaten on the first step
  if (man === H || (H === null && w.ball.mode === 'held')) {
    // On the ball: between him and the rim, an arm's length, shaded by the scouting.
    const hp = view.pos(H ?? man);
    const real = posA(w, H ?? man);
    const toRim = norm(sub(RIM, real));
    const shooter = w.byId[man].def.attrs.three;
    let gap = shooter > 78 ? 0.95 : shooter > 60 ? 1.15 : 1.55;
    if (sys === 'pressure' || pressing) gap = 0.75;
    let spot = add(real, toRim, gap);
    // ICE pushes the ball toward the sideline: sit on the middle side.
    if (sys === 'ice') spot = add(spot, { x: -Math.sign(real.x || 1), z: 0 }, 0.35);
    const vel = w.byId[man].vel;
    const holderMoving = len(vel) > 2.2;
    // Contain: slide to where he is going; if he got past, turn and run.
    const beaten = dot(sub(me, real), toRim) < 0.1 || dist(me, real) > 2.2;
    if (holderMoving) {
      const velA = w.attack === 'near' ? vel : { x: -vel.x, z: -vel.z };
      const ahead = add(hp, velA, 0.35);
      spot = add(ahead, norm(sub(RIM, ahead)), gap * 0.8);
    }
    const why: Why = beaten
      ? { key: 'chase', vars: { man: short(w, man) } }
      : pressing
        ? { key: 'press-ball', vars: { man: short(w, man) } }
        : sys === 'pressure'
          ? { key: 'pressure-ball', vars: { man: short(w, man) } }
          : { key: 'contain', vars: { man: short(w, man), gap: gap.toFixed(1) } };
    return go(w, d, spot, 'ball', xo && !beaten ? { key: 'rot-xout', vars: { man: short(w, man) } } : why, beaten ? 'sprint' : 'slide');
  }

  // Off the ball: ball–you–man. Close to the ball, deny; far from it, help.
  const mp = view.pos(man);
  const bp = view.ball;
  const ballDist = dist(mp, bp);
  const deny = add(add(mp, norm(sub(bp, mp)), 0.95), norm(sub(RIM, mp)), 0.25);
  const help = lerp2(mp, lerp2(bp, RIM, 0.55), 0.6);
  let f = clamp((ballDist - 4.6) / 5) * br.helpDepth;
  if (sys === 'pressure' || pressing) f *= 0.3;
  // Never help off a corner shooter one pass away.
  const cornerShooter = Math.abs(mp.x) > 6 && mp.z < 3 && Math.sign(mp.x) === Math.sign(bp.x);
  if (cornerShooter) f = Math.min(f, 0.15);
  let spot = lerp2(deny, help, f);
  let why: Why = f > 0.5 ? { key: 'help-side', vars: { man: short(w, man) } } : ballDist < 7 ? { key: pressing ? 'press-deny' : 'deny', vars: { man: short(w, man) } } : { key: 'guard', vars: { man: short(w, man) } };
  if (roles.low === d.id && f > 0.35) {
    const lowSpot = { x: -Math.sign(bp.x) * 1.2, z: 1.9 };
    spot = lerp2(spot, lowSpot, 0.55 * br.helpDepth);
    why = { key: 'low-man', vars: { man: short(w, man) } };
  } else if (roles.nail === d.id && f > 0.3 && Math.abs(bp.x) > 3.5) {
    const nailSpot = { x: Math.sign(bp.x) * 0.8, z: 5.9 };
    spot = lerp2(spot, nailSpot, 0.5 * br.helpDepth);
    why = { key: 'nail', vars: { man: short(w, man) } };
  }
  // A drive is on and his man is the strong-side corner shooter: he stays attached.
  if (B.help?.plan?.stay.includes(d.id) && H) {
    spot = deny;
    why = { key: 'rot-stay-home', vars: { man: short(w, man), driver: short(w, H) } };
  } else if (xo) why = { key: 'rot-xout', vars: { man: short(w, man) } };
  // Pressing: pick up full court, nobody behind the ball gets a free catch.
  go(w, d, spot, 'ball', why, dist(me, spot) > 3 ? 'run' : 'slide');
}

function helpTask(w: World, d: Agent, H: string, hp: Vec2) {
  const real = posA(w, H);
  const r = distToRim(real);
  // Meet the drive before the rim: in front of him, on his line.
  const I = r > 2.6 ? toward(real, RIM, Math.min(1.6, r - 1.2)) : toward(RIM, real, 0.9);
  void hp;
  return go(w, d, I, 'ball', { key: 'help', vars: { man: short(w, H) } }, 'sprint');
}

/* ---------------- screens ---------------- */

function screenCoverage(w: World, B: DefBoard, defs: Agent[], H: string) {
  const OD = defs.find((d) => B.man[d.id] === H);
  if (!OD) return;
  const hp = posA(w, H);
  const odp = posA(w, OD.id);
  if (B.cover) {
    const c = B.cover;
    const sp = posA(w, c.S);
    const past = dot(sub(hp, sp), norm(sub(sp, RIM))) < -1.0 && dist(hp, sp) > 2.6;
    if (c.H !== H || w.t - c.t0 > 3.0 || past) B.cover = undefined;
    return;
  }
  for (const o of w.agents) {
    if (o.side !== w.offense || o.id === H) continue;
    const sp = posA(w, o.id);
    const set = len(o.vel) < 1.0 && dist(sp, odp) < 1.3 && dist(sp, hp) < 3.4 && distToRim(sp) > 4.5;
    const coming = B.system === 'ice' && dist(sp, odp) < 3.2 && dist(sp, hp) < 4.5 && len(o.vel) > 1 && distToRim(sp) > 5;
    if (!set && !coming) continue;
    const SD = defs.find((d) => B.man[d.id] === o.id);
    if (!SD) continue;
    const big = o.def.pos === 'C' || o.def.pos === 'PF';
    let kind: NonNullable<DefBoard['cover']>['kind'];
    switch (B.system) {
      case 'drop':
      case 'hedge':
      case 'blitz':
      case 'ice':
      case 'switch':
        kind = B.system;
        break;
      case 'pressure':
        kind = 'blitz';
        break;
      default:
        kind = big ? 'drop' : 'switch';
    }
    if (coming && kind !== 'ice') continue;
    B.cover = { kind, S: o.id, SD: SD.id, OD: OD.id, H, t0: w.t };
    const tag = { drop: { en: 'Drop', fr: 'Drop' }, hedge: { en: 'Show!', fr: 'Montre !' }, blitz: { en: 'Trap!', fr: 'Prise à deux !' }, ice: { en: 'Ice!', fr: 'Ice !' }, switch: { en: 'Switch!', fr: 'Change !' } }[kind];
    callout(w, SD.id, tag, 'def');
    if (kind === 'switch') {
      B.man[OD.id] = o.id;
      B.man[SD.id] = H;
      const w1 = { key: 'switch', vars: { man: short(w, H) } };
      const w2 = { key: 'switch', vars: { man: short(w, o.id) } };
      w.reasons[SD.id].push({ t: w.t, why: w1, task: 'guard' });
      w.reasons[OD.id].push({ t: w.t, why: w2, task: 'guard' });
      SD.why = w1;
      OD.why = w2;
    }
    return;
  }
}

/** Returns true when the coverage owns this defender's movement. */
function coverTask(w: World, B: DefBoard, d: Agent, H: string): boolean {
  const c = B.cover!;
  const hp = posA(w, H);
  const sp = posA(w, c.S);
  const el = w.t - c.t0;
  const away = norm(sub(sp, RIM));
  const sideV = norm(sub(hp, sp));
  if (c.kind === 'switch') return false; // the matchups were swapped; regular rules apply
  if (d.id === c.OD) {
    if (c.kind === 'ice') {
      // Sit on the screen side: the ball goes to the sideline, away from the screen.
      const spot = add(toward(hp, RIM, 0.9), norm(sub(sp, hp)), 0.55);
      go(w, d, spot, 'ball', { key: 'ice', vars: { man: short(w, H) } }, 'slide');
      return true;
    }
    if (c.kind === 'blitz' && el > 0.25) {
      const spot = add(toward(hp, RIM, 0.8), perp(away), -0.55);
      go(w, d, spot, 'ball', { key: 'trap', vars: { man: short(w, H) } }, 'run', 'contest');
      return true;
    }
    // Over the top: fight through, chase at his hip (the steering takes him around the screener).
    const hip = add(hp, away, 0.5);
    go(w, d, hip, 'ball', { key: 'over-screen', vars: { man: short(w, H), screener: short(w, c.S) } }, 'run');
    return true;
  }
  if (d.id === c.SD) {
    switch (c.kind) {
      case 'drop': {
        let spot = lerp2(hp, RIM, 0.46);
        if (distToRim(spot) > 5.2) spot = toward(RIM, spot, 5.2);
        if (distToRim(spot) < 2.4) spot = toward(RIM, spot, 2.4);
        go(w, d, spot, 'ball', { key: 'drop', vars: { man: short(w, H), screener: short(w, c.S) } }, 'slide');
        return true;
      }
      case 'hedge': {
        if (el < 0.9) {
          const spot = add(add(hp, sideV, -0.2), norm(sub(hp, RIM)), -1.0);
          go(w, d, add(toward(hp, sp, -0.1), norm(sub(sp, hp)), 0.4), 'ball', { key: 'hedge', vars: { man: short(w, H) } }, 'run');
          void spot;
        } else {
          go(w, d, toward(sp, RIM, 0.8), 'ball', { key: 'recover-roller', vars: { man: short(w, c.S) } }, 'sprint');
        }
        return true;
      }
      case 'blitz': {
        const spot = add(toward(hp, RIM, 0.8), perp(away), 0.6);
        go(w, d, spot, 'ball', { key: 'trap', vars: { man: short(w, H) } }, 'run', 'contest');
        return true;
      }
      case 'ice': {
        const sideline = { x: Math.sign(hp.x || 1), z: 0 };
        const spot = add(lerp2(hp, RIM, 0.5), sideline, 0.9);
        go(w, d, spot, 'ball', { key: 'ice-big', vars: { man: short(w, H) } }, 'slide');
        return true;
      }
    }
  }
  return false;
}

/* ---------------- help and rotations ---------------- */

function driveHelp(w: World, B: DefBoard, defs: Agent[], H: string) {
  const hp = posA(w, H);
  const ha = w.byId[H];
  const vel = w.attack === 'near' ? ha.vel : { x: -ha.vel.x, z: -ha.vel.z };
  const toRim = norm(sub(RIM, hp));
  const r = distToRim(hp);
  const driving = len(vel) > 2.0 && dot(vel, toRim) > 1.0 && r < 8.5;
  const OD = defs.find((d) => B.man[d.id] === H);
  const odp = OD ? posA(w, OD.id) : null;
  // Beaten: the ball is level with or past his defender on the way to the rim.
  const beaten = !odp || dot(sub(odp, hp), toRim) < 0.45 || dist(odp, hp) > 1.7;
  const inPaint = r < 4.6;
  if (B.help) {
    // Drive over (picked up, stopped, or ball gone): helper goes back.
    if (B.help.driver !== H || w.t - B.help.t0 > 2.6 || (!driving && r > 5.5)) {
      B.help = undefined;
    }
    return;
  }
  if (!(driving && ((beaten && r < 7.2) || inPaint))) return;
  const team = w.offense === 'A' ? 'B' : 'A';
  const teamBrain = brain(w, defs[0]);
  // The help has to read it: worse teams sometimes don't come at all.
  if (w.rand() > teamBrain.disc) {
    B.help = { helper: '', helperMan: '', t0: w.t, driver: H };
    return;
  }
  const baseline = Math.abs(hp.x) > 2 && Math.abs(vel.x) < Math.abs(vel.z) * 1.4 && Math.abs(hp.x + vel.x * 0.5) > Math.abs(hp.x) - 0.5;
  // The brain works out the roles: helper, stunt, stay home, sink, split.
  const plan = planHelp(w, B.man, H, baseline ? 'baseline' : 'middle', teamBrain.rotations);
  if (!plan) return;
  B.help = { helper: plan.helper, helperMan: plan.helperMan, rotator: plan.sink, t0: w.t, driver: H, plan, before: { ...B.man } };
  callout(w, plan.helper, { en: 'Help!', fr: 'Aide !' }, 'def');
  if (plan.sink) callout(w, plan.sink, { en: 'Rotate', fr: 'Rotation' }, 'def');
  void team;
}

/* ---------------- closeouts, contests, rebounds ---------------- */

function closeoutOnFlight(w: World, B: DefBoard, defs: Agent[], offs: Agent[]) {
  if (w.ball.mode !== 'pass') return;
  const to = w.ball.to;
  const catchAt = w.ball.b;
  let d = defs.find((x) => B.man[x.id] === to);
  if (isZone(B.system) && B.zone) {
    // The zone slot whose area the catch is in takes it.
    for (const x of defs) {
      const slot = B.zone[x.id];
      if (slot && slot !== CHASE && zoneSpot(B.system as ZoneId, slot, catchAt).guard) d = x;
      // A chaser always takes his own man.
      if (slot === CHASE && B.chase?.[x.id] === to) {
        d = x;
        break;
      }
    }
  }
  // After help on a drive, the rotation plan says who runs at the catch.
  let rotation: 'recover' | 'first' | 'second' = 'recover';
  if (!isZone(B.system) && B.help?.plan) {
    const k = planKick(w, B.help.plan, B.help.before ?? B.man, to, catchAt);
    const cd = k && defs.find((x) => x.id === k.closer);
    if (k && cd) {
      d = cd;
      rotation = k.rotation;
    }
  }
  if (!d) return;
  const shooter = w.byId[to].def.attrs.three;
  const stop = shooter > 78 ? 0.9 : shooter > 60 ? 1.1 : 1.6;
  const spot = toward(catchAt, RIM, stop);
  B.cover = undefined;
  const helper = B.help?.helper ? short(w, B.help.helper) : '';
  go(w, d, spot, catchAt, { key: rotation === 'first' ? 'rot-closeout' : rotation === 'second' ? 'rot-second' : 'closeout', vars: { man: short(w, to), shooter: shooter > 78 ? 'yes' : 'no', helper } }, dist(posA(w, d.id), spot) > 2.2 ? 'sprint' : 'slide');
  // He owns the closeout until just after the catch.
  B.closer = { d: d.id, until: w.ball.t1 + 0.35 };
  if (!isZone(B.system)) B.man[d.id] = to;
  void offs;
}

function reboundD(w: World, defs: Agent[], offs: Agent[]) {
  const b = w.ball;
  const shooter = b.mode === 'shot' ? b.shooter : null;
  const land = b.mode === 'loose' ? b.land : null;
  const tLand = b.mode === 'loose' ? b.landT : b.mode === 'shot' ? b.t1 + 0.8 : w.t;
  // Box out the nearest man, then go get it.
  const pairs = nearestMatch(w, defs, offs);
  for (const d of defs) {
    const me = posA(w, d.id);
    if (shooter && d.act?.anim !== 'contest') {
      const sp = posA(w, shooter);
      if (dist(me, sp) < 2.2 && b.mode === 'shot' && w.t < b.t0 + 0.05) {
        d.act = { anim: 'contest', until: w.t + 0.65 };
        go(w, d, toward(sp, me, 0.75), sp, { key: 'contest', vars: { man: short(w, shooter) } }, 'run');
        continue;
      }
    }
    if (land && tLand - w.t < 0.45) {
      go(w, d, land, land, { key: 'rebound' }, 'sprint');
      continue;
    }
    const o = pairs[d.id];
    if (!o) continue;
    const op = posA(w, o);
    if (dist(op, RIM) < 6.5) {
      const spot = toward(op, RIM, 0.7);
      go(w, d, spot, 'rim', { key: 'box', vars: { man: short(w, o) } }, 'run', 'box');
    } else go(w, d, lerp2(op, RIM, 0.5), 'ball', { key: 'rebound-area' }, 'run');
  }
}

/* ---------------- zone ---------------- */

function zoneD(w: World, B: DefBoard, defs: Agent[]) {
  const zone = B.system as ZoneId;
  const br = brain(w, defs[0]);
  const view = seen(w, br.react * 0.8);
  // Zones move on the flight of the ball.
  const ballAt = w.ball.mode === 'pass' ? w.ball.b : view.ball;
  const H = holder(w);
  const hp = H ? posA(w, H) : ballAt;
  const driving = H && len(w.byId[H].vel) > 2.2 && distToRim(hp) < 6.5;
  for (const d of defs) {
    if (B.closer && B.closer.d === d.id && w.t < B.closer.until) continue;
    const slot = B.zone?.[d.id];
    if (!slot) continue;
    if (slot === CHASE) {
      // Box-and-one, diamond-and-one, triangle-and-two: he follows one scorer everywhere.
      if (!B.chase) {
        const scorers = w.agents.filter((o) => o.side === w.offense).sort((a, b) => b.def.attrs.three * 0.6 + b.def.attrs.mid * 0.4 - (a.def.attrs.three * 0.6 + a.def.attrs.mid * 0.4));
        const chasers = defs.filter((x) => B.zone?.[x.id] === CHASE);
        B.chase = Object.fromEntries(chasers.map((x, i) => [x.id, scorers[i].id]));
      }
      const target = B.chase[d.id];
      const tp = posA(w, target);
      if (H === target) go(w, d, toward(tp, RIM, 0.9), 'ball', { key: 'junk-chase-ball', vars: { man: short(w, target), zone: ZONES[zone].name.en, zonefr: ZONES[zone].name.fr } }, 'slide');
      else go(w, d, toward(tp, ballAt, 0.75), tp, { key: 'junk-deny', vars: { man: short(w, target), zone: ZONES[zone].name.en, zonefr: ZONES[zone].name.fr } }, dist(posA(w, d.id), tp) > 2 ? 'sprint' : 'run');
      continue;
    }
    const z = zoneSpot(zone, slot, ballAt);
    let spot = z.at;
    let why: Why = { key: 'zone-shift', vars: { zone: ZONES[zone].name.en, zonefr: ZONES[zone].name.fr, slot } };
    if (z.guard && H) {
      spot = toward(hp, RIM, 1.0);
      why = { key: 'zone-ball', vars: { zone: ZONES[zone].name.en, zonefr: ZONES[zone].name.fr, man: short(w, H) } };
    } else {
      // Match up inside the zone: lean toward the offensive player in my area.
      let near: Vec2 | null = null;
      let nd = 2.4;
      for (const o of w.agents) {
        if (o.side !== w.offense || o.id === H) continue;
        const op = posA(w, o.id);
        const dd = dist(op, z.at);
        if (dd < nd) {
          nd = dd;
          near = op;
        }
      }
      if (near) spot = lerp2(spot, near, 0.3);
      if (driving && dist(posA(w, d.id), hp) < 3.6) {
        spot = lerp2(spot, toward(hp, RIM, 1.0), 0.6);
        why = { key: 'zone-help', vars: { man: short(w, H!) } };
      }
    }
    go(w, d, spot, 'ball', why, dist(posA(w, d.id), spot) > 2.5 ? 'run' : 'slide');
  }
}

/* ---------------- pressure and press ---------------- */

function trapLogic(w: World, B: DefBoard, defs: Agent[], H: string, pressing: boolean) {
  const hp = posA(w, H);
  if (B.trap) {
    if (B.trap.a !== defs.find((d) => B.man[d.id] === H)?.id || w.t - B.trap.t0 > 3 || holder(w) !== H) B.trap = undefined;
    return;
  }
  const nearSideline = Math.abs(hp.x) > 5.4;
  const inCorner = hp.z < 3.4 && Math.abs(hp.x) > 4.8;
  const backcourt = pressing && hp.z > 15;
  if (!((nearSideline && (backcourt || hp.z < 9)) || inCorner)) return;
  const OD = defs.find((d) => B.man[d.id] === H);
  if (!OD) return;
  let second: Agent | null = null;
  let sd = 4.8;
  for (const d of defs) {
    if (d.id === OD.id) continue;
    const dd = dist(posA(w, d.id), hp);
    if (dd < sd) {
      sd = dd;
      second = d;
    }
  }
  if (!second) return;
  B.trap = { a: OD.id, b: second.id, t0: w.t };
  callout(w, second.id, { en: 'Trap!', fr: 'Prise à deux !' }, 'def');
  // The trapper's man is left: the others zone up behind the trap.
  const freeMan = B.man[second.id];
  const others = defs.filter((d) => d.id !== OD.id && d.id !== second!.id);
  const offs = w.agents.filter((o) => o.side === w.offense && o.id !== H);
  const m = nearestMatch(w, others, offs);
  for (const d of others) if (m[d.id]) B.man[d.id] = m[d.id];
  void freeMan;
}

/* ---------------- zone presses ---------------- */

/**
 * 2-2-1 and 1-2-1-1 zone presses. Shape first: lines of defenders between the ball and
 * the basket, the ball steered toward a sideline. Then the trap: the ball-side front man
 * and the next man close on the dribbler near the sideline, while the others rotate to
 * the nearest passes and the last man protects the rim.
 */
function zonePress(w: World, B: DefBoard, defs: Agent[], H: string | null, ball: Vec2) {
  const diamond = B.system === 'press1211';
  const name = diamond ? { en: '1-2-1-1 press', fr: 'presse 1-2-1-1' } : { en: '2-2-1 press', fr: 'presse 2-2-1' };
  if (!B.pressSlots) {
    const order = [...defs].sort((a, b) => a.def.heightCm - b.def.heightCm);
    const slots = diamond ? ['P', 'W1', 'W2', 'I', 'S'] : ['F1', 'F2', 'M1', 'M2', 'S'];
    B.pressSlots = Object.fromEntries(order.map((d, i) => [d.id, slots[i]]));
    say(w, { en: `Blue sets its ${name.en}.`, fr: `Les Bleus installent leur ${name.fr}.` }, 'def');
  }
  const by = (slot: string) => defs.find((d) => B.pressSlots![d.id] === slot)!;
  const bs = Math.sign(ball.x) || 1;
  const hp = H ? posA(w, H) : ball;
  const vars = { press: name.en, pressfr: name.fr, man: H ? short(w, H) : '' };
  const G = (d: Agent, to: Vec2, key: string, gait: Task['gait'] = 'run') => go(w, d, to, 'ball', { key, vars }, gait);
  // The safety never lets anyone behind him: he sits between the deepest attacker and the rim.
  const deep = w.agents.filter((o) => o.side === w.offense).map((o) => posA(w, o.id)).sort((p, q) => p.z - q.z)[0];
  const safety = (fallback: Vec2): Vec2 => (deep && deep.z < fallback.z + 1.5 ? toward(deep, RIM, Math.min(1.6, dist(deep, RIM) * 0.6)) : fallback);
  // Trap: the dribbler is near a sideline (or, in the diamond, caught in the corner off the inbound).
  const dribbling = !!H && w.ball.mode === 'held';
  const nearSide = Math.abs(hp.x) > 4.6;
  // 2-2-1: trap on the sideline, or when the dribbler reaches the second line near half court.
  const wantTrap = dribbling && (diamond ? nearSide || hp.z > 25.2 : (nearSide && hp.z < 23.5) || hp.z < 17.4);
  if (wantTrap && B.pressTrap === undefined) {
    B.pressTrap = w.t;
    callout(w, (diamond ? by('P') : by('M1')).id, { en: 'Trap!', fr: 'Prise à deux !' }, 'def');
  }
  if (!dribbling) B.pressTrap = undefined;
  const trapping = B.pressTrap !== undefined;
  // Held in the trap too long: the ball gets poked away.
  if (trapping && H && w.t - B.pressTrap! > 0.5) {
    const near = defs.filter((d) => dist(posA(w, d.id), hp) < 1.6).sort((a, b) => b.def.attrs.perimeterD - a.def.attrs.perimeterD);
    if (near.length >= 2 && w.rand() < (diamond ? 0.005 : 0.007) * (1.4 - w.byId[H].def.attrs.handle / 100)) {
      B.pressSteal = near[0].id;
    }
  }
  if (diamond) {
    const [P, W1, W2, I, S] = [by('P'), by('W1'), by('W2'), by('I'), by('S')];
    const wBall = posA(w, W1.id).x * bs > posA(w, W2.id).x * bs ? W1 : W2;
    const wWeak = wBall === W1 ? W2 : W1;
    if (trapping) {
      G(P, { x: hp.x - bs * 0.75, z: hp.z - 0.35 }, 'zp-trap', 'sprint');
      G(wBall, { x: hp.x + bs * 0.1, z: hp.z - 1.0 }, 'zp-trap', 'sprint');
      G(wWeak, { x: -bs * 0.4, z: hp.z - 2.6 }, 'zp-intercept');
      G(I, { x: bs * 5.4, z: Math.max(14, hp.z - 5.5) }, 'zp-intercept');
      G(S, safety({ x: bs * 0.8, z: 7 }), 'zp-safety');
    } else {
      G(P, toward(hp, { x: -bs * 1.0, z: hp.z - 6 }, 1.5), 'zp-steer', 'slide');
      G(wBall, { x: bs * 4.6, z: clamp(ball.z - 3.2, 15, 24.5) }, 'zp-front');
      G(wWeak, { x: -bs * 3.2, z: clamp(ball.z - 3.2, 15, 24.5) }, 'zp-front');
      G(I, { x: bs * 1.4, z: clamp(ball.z - 8, 13.6, 17) }, 'zp-middle');
      G(S, safety({ x: bs * 0.5, z: 7.5 }), 'zp-safety');
    }
    return;
  }
  const [F1, F2, M1, M2, S] = [by('F1'), by('F2'), by('M1'), by('M2'), by('S')];
  const fBall = posA(w, F1.id).x * bs > posA(w, F2.id).x * bs ? F1 : F2;
  const fWeak = fBall === F1 ? F2 : F1;
  const mBall = posA(w, M1.id).x * bs > posA(w, M2.id).x * bs ? M1 : M2;
  const mWeak = mBall === M1 ? M2 : M1;
  const zf = clamp(ball.z - 3.0, 15.5, 24);
  const zm = clamp(ball.z - 8, 13.4, 18);
  if (trapping) {
    G(fBall, { x: hp.x - bs * 0.75, z: hp.z + 0.1 }, 'zp-trap', 'sprint');
    G(mBall, { x: hp.x + bs * 0.05, z: hp.z - 1.0 }, 'zp-trap', 'sprint');
    G(fWeak, { x: -bs * 0.2, z: hp.z - 1.8 }, 'zp-intercept');
    G(mWeak, { x: bs * 3.4, z: Math.max(13, hp.z - 6) }, 'zp-intercept');
    G(S, safety({ x: bs * 1.2, z: 6.5 }), 'zp-safety');
  } else {
    // Steer: the ball-side front man shades the middle so the dribbler goes to the sideline.
    G(fBall, H ? { x: hp.x - bs * 1.0, z: hp.z - 1.7 } : { x: bs * 2.4, z: zf }, H ? 'zp-steer' : 'zp-front', 'slide');
    G(fWeak, { x: -bs * 1.6, z: zf }, 'zp-front');
    G(mBall, { x: bs * 5.5, z: zm }, 'zp-middle');
    G(mWeak, { x: -bs * 0.9, z: zm }, 'zp-middle');
    G(S, safety({ x: bs * 0.6, z: Math.max(4, zm - 7.5) }), 'zp-safety');
  }
}

/* ---------------- transition defense ---------------- */

function transitionD(w: World, d: Agent, B: DefBoard, chasing = false) {
  const ball = ballA(w);
  const H = holder(w);
  const me = posA(w, d.id);
  const side = w.offense === 'A' ? 'B' : 'A';
  const defs = w.agents.filter((a) => a.side === side);
  // First one back protects the rim.
  const deepest = [...defs].sort((a, b) => posA(w, a.id).z - posA(w, b.id).z)[0];
  const stopper = H ? [...defs].sort((a, b) => dist(posA(w, a.id), posA(w, H)) - dist(posA(w, b.id), posA(w, H)))[0] : null;
  if (!chasing && H && stopper?.id === d.id && dist(me, posA(w, H)) < 6) {
    const hp = posA(w, H);
    const spot = toward(hp, RIM, 1.6);
    return go(w, d, spot, 'ball', { key: 'stop-ball', vars: { man: short(w, H) } }, 'run');
  }
  if (!chasing && deepest.id === d.id && ball.z > 5) {
    return go(w, d, { x: ball.x * 0.15, z: 2.4 }, 'ball', { key: 'protect-rim' }, 'sprint');
  }
  const man = B.man[d.id];
  const behindBall = me.z > ball.z - 1;
  if (man) {
    const mp = posA(w, man);
    const spot = lerp2(mp, RIM, 0.22);
    return go(w, d, spot, 'ball', behindBall ? { key: 'sprint-back' } : { key: 'match-up', vars: { man: short(w, man) } }, behindBall ? 'sprint' : 'run');
  }
  go(w, d, { x: me.x * 0.5, z: 4 }, 'ball', { key: 'sprint-back' }, 'sprint');
}

/* ---------------- helpers ---------------- */

const short = (w: World, id: string) => `#${w.byId[id].def.number} ${w.byId[id].def.name.split(' ').slice(-1)[0]}`;

function go(w: World, d: Agent, to: Vec2, face: Task['face'], why: Why, gait: Task['gait'], pose?: Task['pose']) {
  const t: Task = { kind: why.key, to: { x: clamp(to.x, -7.3, 7.3), z: clamp(to.z, 0.2, 27.8) }, gait, face, pose };
  setTask(w, d, t, why);
}

export { isZone };
