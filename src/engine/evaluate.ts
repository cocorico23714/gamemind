/**
 * Deterministic decision evaluation.
 *
 * Every option is converted into the ways the possession can continue (responses),
 * each with a probability of scoring and of turning the ball over, computed from:
 * court coordinates, distances to defenders, passing lanes, help timing, player
 * attributes, scouted tendencies and the two difficulty levels.
 *
 * Expected points (EV) assumes the offense finds its best answer with probability
 * `find` (offensive IQ) and otherwise picks any reasonable answer. Grades compare an
 * option with the best option available at the same moment, so they judge the
 * decision with the information available — never the make or miss.
 */
import { COURT, clamp, dist, distToRim, isThree, pointSeg, spot, toward, zoneOf } from './court';
import { DEFENSE, LEVEL_NAMES, OFFENSE } from './difficulty';
import { freeze, type Frozen } from './resolve';
import { MODEL } from './model';
import type {
  DecisionEval,
  Grade,
  Level,
  OptionAction,
  OptionEval,
  PassType,
  PlayerDef,
  Reason,
  Response,
  Scenario,
  Shot,
  Side,
  Vec2,
} from './types';

const pct = (p: number) => Math.round(p * 100);
const m1 = (d: number) => Math.round(d * 10) / 10;

/* ---------------- shooting model ---------------- */

export function shotPct(pl: PlayerDef, shot: Shot): number {
  const a = pl.attrs;
  const mdl = pl.model ?? {};
  switch (shot) {
    case 'rim':
      return mdl.rollFinish ?? 0.46 + 0.3 * (a.finishing / 100);
    case 'floater':
      return 0.3 + 0.18 * (a.finishing / 100);
    case 'mid':
      return 0.3 + 0.18 * (a.mid / 100);
    case 'three':
      return mdl.catchShoot3 ?? 0.2 + 0.2 * (a.three / 100);
    case 'pullup3':
      return mdl.pullup3 ?? 0.17 + 0.18 * (a.three / 100);
    case 'pullup2':
      return mdl.pullup2 ?? 0.28 + 0.17 * (a.mid / 100);
  }
}

/** Multiplier on make probability from the space a shooter has when the ball leaves his hands. */
export function contest(open: number, quality = 1): number {
  const raw = clamp(MODEL.contestBase + (open - 0.5) * MODEL.contestSlope, MODEL.contestBase, MODEL.contestMax);
  if (raw >= 1) return raw;
  return 1 - (1 - raw) * quality;
}

function shotForSpot(p: Vec2, catchAndShoot: boolean): Shot {
  const z = zoneOf(p);
  if (z === 'rim') return 'rim';
  if (z === 'paint') return 'floater';
  if (z === 'three') return catchAndShoot ? 'three' : 'pullup3';
  return catchAndShoot ? 'mid' : 'pullup2';
}

const pointsFor = (s: Shot) => (s === 'three' || s === 'pullup3' ? 3 : 2);

/* ---------------- context helpers ---------------- */

interface Ctx extends Frozen {
  D: (typeof DEFENSE)[Level];
  O: (typeof OFFENSE)[Level];
  defenders: string[];
  offense: string[];
  depth: number;
  /** The player the user controls at this decision. */
  me: string;
}

function ctxOf(f: Frozen, depth = 0): Ctx {
  const ids = Object.keys(f.pos);
  return {
    ...f,
    D: DEFENSE[f.def],
    O: OFFENSE[f.off],
    defenders: ids.filter((id) => f.players[id]?.team === 'D'),
    offense: ids.filter((id) => f.players[id]?.team === 'O'),
    depth,
    me: f.dp.actor ?? f.scenario.user,
  };
}

function nearestDef(c: Ctx, p: Vec2, exclude: string[] = []): { id: string; d: number } {
  let best = { id: '', d: Infinity };
  for (const id of c.defenders) {
    if (exclude.includes(id)) continue;
    const d = dist(c.pos[id], p);
    if (d < best.d) best = { id, d };
  }
  return best;
}

const name = (c: Ctx, id: string) => c.players[id]?.name ?? id;

/** Expected points of a set of responses for an offense with a given IQ. */
function evOf(rs: Response[], find: number): { ev: number; tov: number; best: Response } {
  const val = (r: Response) => r.pts * r.p * (1 - r.tov);
  const sorted = [...rs].sort((a, b) => val(b) - val(a));
  const best = sorted[0];
  const mean = rs.reduce((s, r) => s + val(r), 0) / rs.length;
  const tovMean = rs.reduce((s, r) => s + r.tov, 0) / rs.length;
  return { ev: find * val(best) + (1 - find) * mean, tov: find * best.tov + (1 - find) * tovMean, best };
}

/* ---------------- passing model ---------------- */

const PASS_SPEED: Record<PassType, number> = { chest: 13, kick: 14, skip: 13.5, bounce: 9.5, lob: 8, pocket: 10, dump: 10 };

export function passRisk(c: Ctx, from: string, to: string, type: PassType) {
  const a = c.pos[from];
  const b = c.pos[to];
  const L = dist(a, b);
  const flight = L / PASS_SPEED[type] + (type === 'lob' ? 0.35 : 0);
  let survive = 1;
  let worst = { id: '', margin: Infinity };
  for (const id of c.defenders) {
    const { d, t } = pointSeg(c.pos[id], a, b);
    if (t < 0.1 || t > 0.97) continue;
    let reach = 0.35 + 0.5 * c.D.anticipation;
    if (type === 'bounce' || type === 'pocket' || type === 'dump') reach -= 0.15;
    if (type === 'lob') reach -= 0.3;
    if (type === 'skip') reach += 0.15 * t;
    const margin = d - reach;
    const risk = margin < 0 ? MODEL.laneRiskIn : margin < 0.5 ? MODEL.laneRiskNear : margin < 1 ? MODEL.laneRiskClose : 0.005;
    survive *= 1 - risk;
    if (margin < worst.margin) worst = { id, margin };
  }
  const passer = c.players[from];
  const skill = 1.25 - 0.55 * (passer.attrs.passing / 100);
  const tov = clamp((1 - survive) * skill + 0.015, 0, 0.6);
  return { tov, flight, L, worst };
}

/** Openness of a receiver after the ball travels, given defender reaction and closing speed. */
function openAfter(c: Ctx, receiver: string, at: Vec2, travel: number, helperLeft = false): { open: number; def: string } {
  const near = nearestDef(c, at);
  const close = MODEL.closeSpeed * Math.max(0, travel + 0.15 - c.D.react);
  let open = Math.max(0.25, near.d - close);
  if (helperLeft) open += c.O.relocate;
  return { open, def: near.id };
}

/* ---------------- offense options ---------------- */

function evalShoot(c: Ctx, shot: Shot): { rs: Response[]; reasons: Reason[] } {
  const h = c.players[c.ball];
  const from = c.pos[c.ball];
  const at = shot === 'rim' ? toward(from, COURT.rim, Math.max(0, distToRim(from) - 0.9)) : from;
  const near = nearestDef(c, at, shot === 'rim' ? [] : []);
  const open = Math.max(0.25, near.d - 0.25 * (1 - c.D.react));
  const p = shotPct(h, shot) * contest(open, c.D.contest);
  const reasons: Reason[] = [
    { key: 'r.shotpct', vars: { name: h.name, pct: pct(shotPct(h, shot)), shot }, sign: shotPct(h, shot) >= (pointsFor(shot) === 3 ? 0.36 : 0.47) ? 1 : -1 },
    { key: 'r.open', vars: { name: h.name, m: m1(open), def: name(c, near.id) }, sign: open >= 1.8 ? 1 : -1 },
  ];
  return {
    rs: [{ key: 'resp.shot', vars: { name: h.name, shot }, actor: c.ball, pts: pointsFor(shot), p, tov: 0, at, shot }],
    reasons,
  };
}

function receiverValue(c: Ctx, to: string, then: 'shoot' | 'finish' | 'attack' | 'post', travel: number, helperLeft: boolean) {
  const r = c.players[to];
  const at = then === 'finish' ? toward(c.pos[to], COURT.rim, Math.max(0, distToRim(c.pos[to]) - 1.0)) : c.pos[to];
  let { open, def } = openAfter(c, to, at, travel, helperLeft);
  let wall = 1;
  if (then === 'finish') {
    // A defender standing between the catch and the rim contests the finish; a rim protector there walls it off.
    for (const id of c.defenders) {
      const seg = pointSeg(c.pos[id], c.pos[to], at);
      if (seg.t > 0.05 && seg.d + 0.2 < open) {
        open = seg.d + 0.2;
        def = id;
        if (seg.d < 1) wall = Math.min(wall, 1 - 0.45 * (c.players[id].attrs.rimProtect / 100));
      }
    }
  }
  if (then === 'post') {
    const ppp = r.model?.postPPP ?? 0.75 + 0.3 * (r.attrs.finishing / 100);
    const guard = c.guardOf[to] ? c.players[c.guardOf[to]] : undefined;
    const size = guard ? Math.max(0, r.heightCm - guard.heightCm) * 0.0025 : 0;
    return { shot: 'floater' as Shot, pts: 2, p: clamp(ppp / 2 + size), open, def, at };
  }
  if (then === 'attack') {
    // Attacking a closeout: value grows with the space and the receiver's handle.
    const p = clamp(0.3 + 0.1 * (r.attrs.handle / 100) + 0.03 * Math.min(open, 2.5));
    return { shot: 'floater' as Shot, pts: 2, p, open, def, at };
  }
  const shot = then === 'finish' ? 'rim' : shotForSpot(at, true);
  const p = shotPct(r, shot) * contest(open, c.D.contest) * wall;
  return { shot, pts: pointsFor(shot), p, open, def, at };
}

function evalPass(c: Ctx, a: Extract<OptionAction, { kind: 'pass' }>) {
  const pr = passRisk(c, c.ball, a.to, a.pass);
  if (a.next && c.depth < 2 && c.scenario.decisions[a.next]) {
    const nextEval = evaluateDecision(c.scenario, a.next, c.off, c.def, c.depth + 1);
    const bestOpt = [...nextEval.options].sort((x, y) => y.ev - x.ev)[0];
    const r = c.players[a.to];
    const reasons: Reason[] = [];
    if (pr.worst.id) reasons.push({ key: 'r.lane', vars: { def: name(c, pr.worst.id), m: m1(Math.max(0, pr.worst.margin + 0.35 + 0.5 * c.D.anticipation)) }, sign: pr.worst.margin > 0.5 ? 1 : -1 });
    reasons.push({ key: 'r.advance', vars: { ev: (nextEval.bestEv * 0.97).toFixed(2), name: r.name }, sign: nextEval.bestEv >= 1.05 ? 1 : 0 });
    return { rs: bestOpt.responses, reasons, ev: (1 - pr.tov) * nextEval.bestEv * 0.97, tov: pr.tov, next: a.next, pAdvance: 1 - pr.tov };
  }
  const rv = receiverValue(c, a.to, a.then, pr.flight, false);
  const r = c.players[a.to];
  const reasons: Reason[] = [];
  if (pr.worst.id) reasons.push({ key: 'r.lane', vars: { def: name(c, pr.worst.id), m: m1(Math.max(0, pr.worst.margin + 0.35 + 0.5 * c.D.anticipation)) }, sign: pr.worst.margin > 0.5 ? 1 : -1 });
  reasons.push({ key: 'r.open', vars: { name: r.name, m: m1(rv.open), def: name(c, rv.def) }, sign: rv.open >= 1.8 ? 1 : -1 });
  reasons.push({ key: 'r.shotpct', vars: { name: r.name, pct: pct(shotPct(r, rv.shot)), shot: rv.shot }, sign: rv.p >= (rv.pts === 3 ? 0.35 : 0.5) ? 1 : -1 });
  if (pr.tov > 0.12) reasons.push({ key: 'r.tov', vars: { pct: pct(pr.tov) }, sign: -1 });
  const rs: Response[] = [
    { key: 'resp.pass', vars: { name: r.name, shot: rv.shot }, actor: a.to, via: c.ball, pts: rv.pts, p: rv.p, tov: pr.tov, at: rv.at, shot: rv.shot },
  ];
  return { rs, reasons };
}

function stopFor(def: PlayerDef, side: Side) {
  return def.model?.stopDrive?.[side] ?? def.attrs.perimeterD / 100;
}

function driveNumbers(h: PlayerDef, side: Side) {
  const d = h.model?.drive?.[side];
  return {
    fg: d?.fg ?? 0.42 + 0.22 * (h.attrs.finishing / 100),
    tov: d?.tov ?? 0.1 - 0.05 * (h.attrs.handle / 100),
    pullup: d?.pullup ?? shotPct(h, 'pullup2'),
  };
}

/** Help arriving at a drive target: who comes, how much it hurts the finish, who it leaves open. */
function helpAt(c: Ctx, handler: string, target: Vec2, exclude: string[]) {
  const travel = dist(c.pos[handler], target) / MODEL.driveSpeed;
  let best: { id: string; gap: number } = { id: '', gap: Infinity };
  for (const id of c.defenders) {
    if (exclude.includes(id)) continue;
    const reach = MODEL.helpSpeed * Math.max(0, travel - c.D.react);
    const gap = dist(c.pos[id], target) - reach;
    if (gap < best.gap) best = { id, gap };
  }
  if (!best.id) return { h: 0, helper: '', leaves: '' };
  const hp = c.players[best.id];
  const protect = 0.45 + 0.55 * (Math.max(hp.attrs.rimProtect, hp.attrs.interiorD * 0.8) / 100);
  const h = clamp((MODEL.helpRadius - best.gap) / MODEL.helpRadius) * protect;
  return { h, helper: best.id, leaves: hp.guards ?? '' };
}

/** Responses available once a ball handler gets to `target` going `side`. */
function attackResponses(c: Ctx, handler: string, side: Side, target: Vec2, stopMul: number, onBall: string) {
  const hp = c.players[handler];
  const dn = driveNumbers(hp, side);
  const help = helpAt(c, handler, target, [onBall]);
  const fg = clamp(dn.fg * (1 - MODEL.helpFinishCut * help.h) * stopMul);
  const rs: Response[] = [
    { key: 'resp.drive', vars: { name: hp.name, side }, actor: handler, pts: 2, p: fg, tov: dn.tov, at: target, shot: 'rim' },
    { key: 'resp.pullup', vars: { name: hp.name, side }, actor: handler, pts: 2, p: dn.pullup * 0.95 * (1 - 0.3 * help.h), tov: dn.tov * 0.6, at: toward(target, c.pos[handler], 1.6), shot: 'pullup2' },
  ];
  if (help.h > 0.15 && help.leaves && c.pos[help.leaves]) {
    const man = c.players[help.leaves];
    const manPos = c.pos[help.leaves];
    const shot = shotForSpot(manPos, true);
    const passTime = dist(target, manPos) / 13;
    // Physical openness: the helper has moved toward the drive; everyone else is where they stand.
    const helperNow = toward(c.pos[help.helper], target, dist(c.pos[help.helper], target) * 0.7);
    let nearest = Infinity;
    for (const id of c.defenders) {
      if (id === onBall) continue;
      const p = id === help.helper ? helperNow : c.pos[id];
      nearest = Math.min(nearest, dist(p, manPos));
    }
    let open = nearest - MODEL.closeSpeed * Math.max(0, passTime + 0.15 - c.D.react) * 0.6 + c.O.relocate;
    open = Math.max(0.4, open);
    const kickTov = 0.04 + 0.08 * (1 - hp.attrs.passing / 100);
    rs.push({ key: 'resp.kick', vars: { name: man.name, from: hp.name, shot }, actor: help.leaves, via: handler, pts: pointsFor(shot), p: shotPct(man, shot) * contest(open, c.D.contest), tov: kickTov, at: manPos, shot });
  }
  for (const r of rs) {
    r.drive = target;
    if (help.h > 0.15) r.helper = help.helper;
  }
  return { rs, help, dn };
}

function evalDrive(c: Ctx, a: Extract<OptionAction, { kind: 'drive' }>) {
  const handler = c.ball;
  const hp = c.players[handler];
  const onBall = c.guardOf[handler];
  const ob = c.players[onBall];
  const target = spot(a.to);
  const stop = stopFor(ob, a.side);
  let crowd = 0;
  for (const id of c.defenders) {
    if (id === onBall) continue;
    if (pointSeg(c.pos[id], c.pos[handler], target).d < 1.3) crowd++;
  }
  const screenBonus = a.screen === 'use' ? 0.12 * c.O.screen : 0;
  const pBeat = clamp(MODEL.beatBase + (hp.attrs.handle / 100 - stop) * MODEL.beatSlope - crowd * 0.1 + screenBonus + (c.O.spacing - 0.8) * 0.25, 0.08, 0.9);
  const reasons: Reason[] = [
    { key: 'r.stop', vars: { def: ob.name, side: a.side, pct: pct(stop) }, sign: stop < 0.55 ? 1 : -1 },
    { key: 'r.beat', vars: { pct: pct(pBeat) }, sign: pBeat >= 0.55 ? 1 : -1 },
  ];
  if (crowd > 0) reasons.push({ key: 'r.crowd', vars: { n: crowd }, sign: -1 });

  let advEv: number;
  let advTov = 0;
  let rs: Response[];
  if (a.next && c.depth < 2 && c.scenario.decisions[a.next]) {
    const nextEval = evaluateDecision(c.scenario, a.next, c.off, c.def, c.depth + 1);
    advEv = nextEval.bestEv * 0.97;
    const bestOpt = [...nextEval.options].sort((x, y) => y.ev - x.ev)[0];
    rs = bestOpt.responses;
    reasons.push({ key: 'r.advance', vars: { ev: advEv.toFixed(2) }, sign: advEv >= 1.05 ? 1 : 0 });
  } else {
    const ar = attackResponses(c, handler, a.side, target, 1, onBall);
    rs = ar.rs;
    const e = evOf(ar.rs, c.O.find);
    advEv = e.ev;
    advTov = e.tov;
    if (ar.help.helper) reasons.push({ key: 'r.help', vars: { name: name(c, ar.help.helper), pct: pct(ar.help.h) }, sign: ar.help.h > 0.4 ? -1 : 1 });
  }
  const dn = driveNumbers(hp, a.side);
  const failEv = 0.72;
  const ev = pBeat * advEv + (1 - pBeat) * failEv * (1 - dn.tov);
  const tov = pBeat * advTov + (1 - pBeat) * dn.tov;
  return { ev, tov, reasons, rs, pAdvance: pBeat, next: a.next };
}

function evalReset(c: Ctx) {
  const shot = c.scenario.clock.shot;
  const [r24, r14, r10, r6] = MODEL.reset;
  const ev = shot <= 6 ? r6 : shot <= 10 ? r10 : shot <= 14 ? r14 : r24;
  const reasons: Reason[] = [{ key: 'r.clock', vars: { s: shot }, sign: shot > 10 ? 0 : -1 }];
  return { ev, tov: 0.02, reasons, rs: [{ key: 'resp.reset', vars: {}, actor: c.ball, pts: 2, p: ev / 2, tov: 0.02 } as Response] };
}

/* ---------------- defense options ---------------- */

function evalForce(c: Ctx, side: Side | 'straight') {
  const handler = c.ball;
  const hp = c.players[handler];
  const onBall = c.guardOf[handler];
  const ob = c.players[onBall];
  const targets = c.dp.driveTargets ?? {};
  const sideValue = (s: Side, cutOff: boolean) => {
    const t = targets[s] ? spot(targets[s]!) : { x: s === 'left' ? -1.5 : 1.5, z: 3 };
    const stop = stopFor(ob, s);
    const mul = (1.12 - 0.3 * stop) * (cutOff ? 0.72 : 1) * (side === 'straight' ? 1.05 : 1);
    const ar = attackResponses(c, handler, s, t, mul, onBall);
    return { ...evOf(ar.rs, c.O.find), ar };
  };
  const L = sideValue('left', side === 'right');
  const R = sideValue('right', side === 'left');
  let ev: number;
  let tov: number;
  let rs: Response[];
  const reasons: Reason[] = [];
  const dnL = driveNumbers(hp, 'left');
  const dnR = driveNumbers(hp, 'right');
  if (side === 'straight') {
    const better = L.ev >= R.ev ? L : R;
    const worse = L.ev >= R.ev ? R : L;
    ev = c.O.find * better.ev + (1 - c.O.find) * (better.ev + worse.ev) / 2;
    tov = (L.tov + R.tov) / 2;
    rs = better.ar.rs;
    reasons.push({ key: 'r.straight', vars: { name: hp.name }, sign: -1 });
  } else {
    const main = side === 'left' ? L : R;
    const other = side === 'left' ? R : L;
    ev = 0.8 * main.ev + 0.2 * other.ev;
    tov = 0.8 * main.tov + 0.2 * other.tov;
    rs = main.ar.rs;
    const dn = side === 'left' ? dnL : dnR;
    reasons.push({ key: 'r.split', vars: { name: hp.name, side, fg: pct(dn.fg), tov: pct(dn.tov) }, sign: dn.fg < 0.45 ? 1 : -1 });
    if (main.ar.help.helper) {
      reasons.push({ key: 'r.help', vars: { name: name(c, main.ar.help.helper), pct: pct(main.ar.help.h) }, sign: main.ar.help.h > 0.4 ? 1 : -1 });
      const kick = main.ar.rs.find((r) => r.key === 'resp.kick');
      if (kick) reasons.push({ key: 'r.kick', vars: { name: name(c, kick.actor), pct: pct(kick.p) }, sign: kick.p * kick.pts > 1.05 ? -1 : 1 });
    } else reasons.push({ key: 'r.nohelp', vars: { side }, sign: -1 });
  }
  return { ev, tov, reasons, rs };
}

function pnr(c: Ctx) {
  const H = c.ball;
  const hp = c.players[H];
  const S = c.offense.find((id) => id !== H && (c.players[id].pos === 'C' || c.players[id].pos === 'PF') && dist(c.pos[id], c.pos[H]) < 3.4) ?? c.offense.find((id) => id !== H)!;
  const sp = c.players[S];
  const hd = c.players[c.guardOf[H]];
  const sd = c.players[c.guardOf[S]];
  const weak = c.offense
    .filter((id) => id !== H && id !== S)
    .map((id) => ({ id, cs: shotPct(c.players[id], 'three') }))
    .sort((a, b) => b.cs - a.cs)[0];
  return { H, hp, S, sp, hd, sd, weak };
}

function evalCoverage(c: Ctx, cov: 'drop' | 'hedge' | 'switch' | 'blitz' | 'ice') {
  const { H, hp, S, sp, hd, sd, weak } = pnr(c);
  const q = c.D.contest;
  const roll = shotPct(sp, 'rim');
  const pop = shotPct(sp, 'three');
  const rs: Response[] = [];
  const reasons: Reason[] = [];
  const rim = spot('rim');
  const sizeGap = sp.heightCm - hd.heightCm;
  switch (cov) {
    case 'drop':
      rs.push({ key: 'resp.pullup3', vars: { name: hp.name }, actor: H, pts: 3, p: shotPct(hp, 'pullup3') * contest(1.7, q), tov: 0.03, at: c.pos[H], shot: 'pullup3' });
      rs.push({ key: 'resp.pullup', vars: { name: hp.name, side: 'middle' }, actor: H, pts: 2, p: shotPct(hp, 'pullup2') * 0.97, tov: 0.03, at: spot('nail'), shot: 'pullup2' });
      rs.push({ key: 'resp.roll', vars: { name: sp.name }, actor: S, via: H, pts: 2, p: roll * 0.6, tov: 0.07, at: rim, shot: 'rim' });
      if (pop > 0.32) rs.push({ key: 'resp.pop', vars: { name: sp.name }, actor: S, via: H, pts: 3, p: pop * contest(2.6, q), tov: 0.04, at: c.pos[S], shot: 'three' });
      reasons.push({ key: 'r.pullup3', vars: { name: hp.name, pct: pct(shotPct(hp, 'pullup3')) }, sign: shotPct(hp, 'pullup3') > 0.36 ? -1 : 1 });
      break;
    case 'hedge': {
      const rec = sd.attrs.speed / 100;
      rs.push({ key: 'resp.shortroll', vars: { name: sp.name }, actor: S, via: H, pts: 2, p: 0.4 + 0.22 * (sp.attrs.passing / 100) + 0.1 * (1 - rec), tov: 0.08, at: spot('nail'), shot: 'floater' });
      rs.push({ key: 'resp.turn', vars: { name: hp.name }, actor: H, pts: 2, p: driveNumbers(hp, 'right').fg * (1.1 - 0.5 * rec), tov: 0.06, at: rim, shot: 'rim' });
      rs.push({ key: 'resp.reset', vars: {}, actor: H, pts: 2, p: 0.43, tov: 0.05 + 0.06 * (1 - hp.attrs.handle / 100) });
      reasons.push({ key: 'r.recover', vars: { name: sd.name, pct: pct(rec) }, sign: rec > 0.65 ? 1 : -1 });
      break;
    }
    case 'switch':
      rs.push({ key: 'resp.isobig', vars: { name: hp.name, def: sd.name }, actor: H, pts: 2, p: clamp(0.4 + (hp.attrs.handle - sd.attrs.perimeterD) / 100 * 0.45), tov: 0.04, at: rim, shot: 'rim' });
      rs.push({ key: 'resp.isobig3', vars: { name: hp.name, def: sd.name }, actor: H, pts: 3, p: shotPct(hp, 'pullup3') * contest(1.3 + (100 - sd.attrs.perimeterD) / 100, q), tov: 0.02, at: c.pos[H], shot: 'pullup3' });
      rs.push({ key: 'resp.postsmall', vars: { name: sp.name, def: hd.name, cm: Math.max(0, sizeGap) }, actor: S, via: H, pts: 2, p: clamp((sp.model?.postPPP ?? 0.9) / 2 + Math.max(0, sizeGap) * 0.003), tov: 0.06, at: spot('rightBlock'), shot: 'rim' });
      if (sizeGap > 8) reasons.push({ key: 'r.mismatch', vars: { a: sp.name, b: hd.name, cm: sizeGap }, sign: -1 });
      reasons.push({ key: 'r.switchbig', vars: { name: sd.name, pct: sd.attrs.perimeterD }, sign: sd.attrs.perimeterD >= 70 ? 1 : -1 });
      break;
    case 'blitz': {
      const tov = 0.1 + 0.14 * (1 - hp.attrs.passing / 100);
      rs.push({ key: 'resp.shortroll', vars: { name: sp.name }, actor: S, via: H, pts: 2, p: 0.38 + 0.26 * (sp.attrs.passing / 100), tov: tov * 0.6, at: spot('nail'), shot: 'floater' });
      rs.push({ key: 'resp.4v3', vars: { name: c.players[weak.id].name, from: sp.name }, actor: weak.id, via: S, pts: 3, p: weak.cs * contest(1.2 + 1.8 * (sp.attrs.passing / 100), q), tov: tov * (1.4 - sp.attrs.passing / 100), at: c.pos[weak.id], shot: 'three' });
      rs.push({ key: 'resp.split', vars: { name: hp.name }, actor: H, pts: 2, p: 0.3 + 0.2 * (hp.attrs.handle / 100), tov: tov + 0.05, at: rim, shot: 'rim' });
      reasons.push({ key: 'r.rollpass', vars: { name: sp.name, n: sp.attrs.passing }, sign: sp.attrs.passing < 55 ? 1 : -1 });
      reasons.push({ key: 'r.handlerpass', vars: { name: hp.name, n: hp.attrs.passing }, sign: hp.attrs.passing < 60 ? 1 : -1 });
      break;
    }
    case 'ice':
      if (Math.abs(c.pos[H].x) < 2.5) {
        // No sideline to push toward: the handler simply goes the other way.
        rs.push({ key: 'resp.drive', vars: { name: hp.name, side: 'middle' }, actor: H, pts: 2, p: driveNumbers(hp, 'left').fg, tov: 0.05, at: rim, shot: 'rim' });
        rs.push({ key: 'resp.pullup3', vars: { name: hp.name }, actor: H, pts: 3, p: shotPct(hp, 'pullup3') * contest(1.9, q), tov: 0.02, at: c.pos[H], shot: 'pullup3' });
        rs.push({ key: 'resp.roll', vars: { name: sp.name }, actor: S, via: H, pts: 2, p: roll * 0.66, tov: 0.07, at: rim, shot: 'rim' });
        reasons.push({ key: 'r.icetop', vars: {}, sign: -1 });
        break;
      }
      rs.push({ key: 'resp.baseline', vars: { name: hp.name }, actor: H, pts: 2, p: shotPct(hp, 'pullup2') * 0.88, tov: 0.05, at: spot('rightBaseline'), shot: 'pullup2' });
      rs.push({ key: 'resp.drive', vars: { name: hp.name, side: 'baseline' }, actor: H, pts: 2, p: driveNumbers(hp, 'right').fg * 0.72, tov: 0.07, at: rim, shot: 'rim' });
      rs.push({ key: 'resp.roll', vars: { name: sp.name }, actor: S, via: H, pts: 2, p: roll * 0.62, tov: 0.07, at: rim, shot: 'rim' });
      reasons.push({ key: 'r.ice', vars: { name: hp.name }, sign: 1 });
      break;
  }
  reasons.push({ key: 'r.roll', vars: { name: sp.name, pct: pct(roll) }, sign: roll > 0.65 ? -1 : 1 });
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

function evalLowman(c: Ctx, act: 'tag' | 'stay' | 'sink' | 'stunt') {
  const me = c.players[c.me];
  const M = me.guards!;
  const mp = c.players[M];
  const H = c.ball;
  const hp = c.players[H];
  const R = c.offense.find((id) => id !== H && id !== M && (c.players[id].pos === 'C' || c.players[id].pos === 'PF') && distToRim(c.pos[id]) < 4.2) ?? c.offense.find((id) => id !== H && id !== M)!;
  const rp = c.players[R];
  const roll = shotPct(rp, 'rim');
  const cs = shotPct(mp, 'three');
  const q = c.D.contest;
  const rel = c.O.relocate;
  const rot = c.D.rotations ? 0.5 : 0;
  const rs: Response[] = [];
  const kick = (open: number): Response => ({ key: 'resp.kick', vars: { name: mp.name, from: hp.name, shot: 'three' }, actor: M, via: H, pts: 3, p: cs * contest(open, q), tov: 0.05, at: c.pos[M], shot: 'three' });
  const rollR = (mul: number, tov: number): Response => ({ key: 'resp.roll', vars: { name: rp.name }, actor: R, via: H, pts: 2, p: roll * mul, tov, at: spot('rim'), shot: 'rim' });
  const own: Response = { key: 'resp.drive', vars: { name: hp.name, side: 'middle' }, actor: H, pts: 2, p: driveNumbers(hp, 'left').fg * 0.8, tov: 0.05, at: spot('rightRim'), shot: 'rim' };
  switch (act) {
    case 'tag':
      rs.push(rollR(0.6, 0.07), kick(1.6 + rel - rot), own);
      break;
    case 'stay':
      rs.push(rollR(1.0, 0.05), kick(0.8), { ...own, p: own.p * 0.85 });
      break;
    case 'sink':
      rs.push(rollR(0.45, 0.09), kick(4.2 + rel), { ...own, p: own.p * 0.7 });
      break;
    case 'stunt':
      rs.push(rollR(0.85, 0.06), kick(2.3 + rel), own);
      break;
  }
  const reasons: Reason[] = [
    { key: 'r.roll', vars: { name: rp.name, pct: pct(roll) }, sign: 0 },
    { key: 'r.cs3', vars: { name: mp.name, pct: pct(cs) }, sign: 0 },
  ];
  if (c.D.rotations && act === 'tag') reasons.push({ key: 'r.xout', vars: {}, sign: 1 });
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

function evalCloseout(c: Ctx, style: 'hard' | 'short' | 'flyby' | 'stay') {
  const me = c.players[c.me];
  const X = c.ball;
  const xp = c.players[X];
  const cs = shotPct(xp, 'three');
  const q = c.D.contest;
  const drv = 0.3 + 0.25 * (xp.attrs.handle / 100) + 0.08 * (xp.attrs.finishing / 100);
  const beatMul = 0.9 + 0.6 * (xp.attrs.handle / 100);
  const help = c.defenders.filter((id) => id !== me.id).some((id) => distToRim(c.pos[id]) < 3.2) ? 0.82 : 1;
  const at = c.pos[X];
  const rim = spot('rim');
  const three = (open: number): Response => ({ key: 'resp.shot', vars: { name: xp.name, shot: 'three' }, actor: X, pts: 3, p: cs * contest(open, q), tov: 0, at, shot: 'three' });
  const drive = (mul: number): Response => ({ key: 'resp.driveby', vars: { name: xp.name }, actor: X, pts: 2, p: clamp(drv * mul * help), tov: 0.06, at: rim, shot: 'rim' });
  const rs: Response[] = [];
  switch (style) {
    case 'hard':
      rs.push(three(0.8), drive(beatMul));
      break;
    case 'short':
      rs.push(three(1.35), drive(0.85));
      break;
    case 'flyby':
      rs.push(three(0.55), { key: 'resp.pumpfake', vars: { name: xp.name }, actor: X, pts: 2, p: clamp(0.5 + 0.1 * (xp.attrs.iq / 100)), tov: 0.03, at: spot('rightGap'), shot: 'pullup2' });
      break;
    case 'stay':
      rs.push(three(3.3), drive(0.6));
      break;
  }
  const reasons: Reason[] = [
    { key: 'r.cs3', vars: { name: xp.name, pct: pct(cs) }, sign: 0 },
    { key: 'r.handle', vars: { name: xp.name, n: xp.attrs.handle }, sign: 0 },
  ];
  if (help < 1) reasons.push({ key: 'r.behind', vars: {}, sign: 1 });
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

function evalPost(c: Ctx, style: 'front' | 'three-quarter' | 'behind' | 'double') {
  const me = c.players[c.me];
  const P = me.guards!;
  const pp = c.players[P];
  const ppp = pp.model?.postPPP ?? 0.9;
  const q = c.D.contest;
  const passer = c.ball;
  const weakHelp = c.defenders.filter((id) => id !== me.id).some((id) => distToRim(c.pos[id]) < 3.0 && c.players[id].attrs.rimProtect > 60);
  const shooters = c.offense
    .filter((id) => id !== P)
    .map((id) => ({ id, cs: shotPct(c.players[id], 'three') }))
    .sort((a, b) => b.cs - a.cs);
  const rs: Response[] = [];
  const post = (mul: number, tov: number): Response => ({ key: 'resp.post', vars: { name: pp.name }, actor: P, via: passer, pts: 2, p: clamp((ppp / 2) * mul), tov, at: spot('rightBlock'), shot: 'rim' });
  switch (style) {
    case 'behind':
      rs.push(post(1.05, 0.04));
      break;
    case 'three-quarter':
      rs.push(post(0.92, 0.09));
      break;
    case 'front':
      rs.push({ key: 'resp.lob', vars: { name: pp.name }, actor: P, via: passer, pts: 2, p: weakHelp ? 0.42 : 0.68, tov: 0.13, at: spot('rim'), shot: 'rim' });
      rs.push(post(0.7, 0.15));
      break;
    case 'double': {
      const s = shooters[0];
      const passing = pp.attrs.passing / 100;
      rs.push(post(0.6, 0.12));
      rs.push({ key: 'resp.kick', vars: { name: c.players[s.id].name, from: pp.name, shot: 'three' }, actor: s.id, via: P, pts: 3, p: s.cs * contest(0.9 + 1.8 * passing, q), tov: 0.08 + 0.18 * (1 - passing), at: c.pos[s.id], shot: 'three' });
      break;
    }
  }
  const reasons: Reason[] = [
    { key: 'r.postppp', vars: { name: pp.name, ppp: ppp.toFixed(2) }, sign: 0 },
    { key: 'r.postpass', vars: { name: pp.name, n: pp.attrs.passing }, sign: 0 },
  ];
  if (style === 'front') reasons.push({ key: weakHelp ? 'r.lobhelp' : 'r.lobnohelp', vars: {}, sign: weakHelp ? 1 : -1 });
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

function evalTransition(c: Ctx, style: 'stop-ball' | 'protect-rim' | 'split') {
  const H = c.ball;
  const hp = c.players[H];
  const W = c.offense.filter((id) => id !== H).sort((a, b) => distToRim(c.pos[a]) - distToRim(c.pos[b]))[0];
  const wp = c.players[W];
  const trailers = c.defenders.filter((id) => id !== c.me && c.pos[id].z < 9).length;
  const back = trailers > 0 ? 0.85 : 1;
  const rs: Response[] = [];
  const layup = (p: number): Response => ({ key: 'resp.layup', vars: { name: wp.name, from: hp.name }, actor: W, via: H, pts: 2, p: p * back, tov: 0.06, at: spot('rightRim'), shot: 'rim' });
  const pull = (p: number): Response => ({ key: 'resp.pullup3', vars: { name: hp.name }, actor: H, pts: 3, p, tov: 0, at: spot('top'), shot: 'pullup3' });
  switch (style) {
    case 'stop-ball':
      rs.push(layup(0.74), { key: 'resp.drive', vars: { name: hp.name, side: 'middle' }, actor: H, pts: 2, p: 0.42, tov: 0.08, at: spot('rim'), shot: 'rim' });
      break;
    case 'protect-rim':
      rs.push(pull(shotPct(hp, 'pullup3') * 1.05), layup(0.45), { key: 'resp.pullup', vars: { name: hp.name, side: 'middle' }, actor: H, pts: 2, p: shotPct(hp, 'pullup2'), tov: 0.02, at: spot('nail'), shot: 'pullup2' });
      break;
    case 'split':
      rs.push(layup(0.6), { key: 'resp.drive', vars: { name: hp.name, side: 'middle' }, actor: H, pts: 2, p: 0.56, tov: 0.06, at: spot('rim'), shot: 'rim' }, pull(shotPct(hp, 'pullup3')));
      break;
  }
  const reasons: Reason[] = [
    { key: 'r.cs3', vars: { name: hp.name, pct: pct(shotPct(hp, 'pullup3')) }, sign: 0 },
    { key: trailers > 0 ? 'r.trailer' : 'r.notrailer', vars: {}, sign: trailers > 0 ? 1 : -1 },
  ];
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

function evalChase(c: Ctx, style: 'trail' | 'under' | 'top-lock' | 'switch') {
  const me = c.players[c.me];
  const X = me.guards!;
  const xp = c.players[X];
  const screener = c.offense.find((id) => id !== X && id !== c.ball && dist(c.pos[id], c.pos[X]) < 3.5) ?? c.offense.find((id) => id !== X && id !== c.ball)!;
  const sp = c.players[screener];
  const sdef = c.players[c.guardOf[screener]];
  const cs = shotPct(xp, 'three');
  const curl = 0.3 + 0.12 * (xp.attrs.finishing / 100) + 0.08 * (xp.attrs.mid / 100);
  const q = c.D.contest;
  const passer = c.ball;
  const at = spot('rightWing');
  const rs: Response[] = [];
  switch (style) {
    case 'trail':
      rs.push({ key: 'resp.shot', vars: { name: xp.name, shot: 'three' }, actor: X, via: passer, pts: 3, p: cs * contest(1.0, q), tov: 0.03, at, shot: 'three' });
      rs.push({ key: 'resp.curl', vars: { name: xp.name }, actor: X, via: passer, pts: 2, p: curl * 0.95, tov: 0.05, at: spot('rightElbow'), shot: 'pullup2' });
      break;
    case 'under':
      rs.push({ key: 'resp.shot', vars: { name: xp.name, shot: 'three' }, actor: X, via: passer, pts: 3, p: cs * contest(2.4, q), tov: 0.02, at, shot: 'three' });
      break;
    case 'top-lock':
      rs.push({ key: 'resp.curl', vars: { name: xp.name }, actor: X, via: passer, pts: 2, p: curl * (sdef.attrs.rimProtect > 60 ? 0.78 : 1.05), tov: 0.06, at: spot('rightElbow'), shot: 'pullup2' });
      rs.push({ key: 'resp.backdoor', vars: { name: xp.name }, actor: X, via: passer, pts: 2, p: 0.38 + 0.3 * (xp.attrs.iq / 100), tov: 0.1, at: spot('rightRim'), shot: 'rim' });
      break;
    case 'switch': {
      const gap = sp.heightCm - me.heightCm;
      rs.push({ key: 'resp.postsmall', vars: { name: sp.name, def: me.name, cm: Math.max(0, gap) }, actor: screener, via: passer, pts: 2, p: clamp((sp.model?.postPPP ?? 0.88) / 2 + Math.max(0, gap) * 0.003), tov: 0.06, at: spot('rightBlock'), shot: 'rim' });
      rs.push({ key: 'resp.shot', vars: { name: xp.name, shot: 'three' }, actor: X, via: passer, pts: 3, p: cs * contest(1.6 + (100 - sdef.attrs.perimeterD) / 120, q), tov: 0.03, at, shot: 'three' });
      break;
    }
  }
  const reasons: Reason[] = [
    { key: 'r.cs3', vars: { name: xp.name, pct: pct(cs) }, sign: 0 },
    { key: 'r.curl', vars: { name: xp.name, pct: pct(curl) }, sign: 0 },
  ];
  if (style === 'top-lock') reasons.push({ key: 'r.bigwaits', vars: { name: sdef.name, n: sdef.attrs.rimProtect }, sign: sdef.attrs.rimProtect > 60 ? 1 : -1 });
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

/**
 * Open big at the top of the key. The user is the defender who must choose between
 * closing out to a big who may or may not shoot, showing and recovering, or staying
 * in the paint to protect the rim. The decision turns on his catch-and-shoot
 * percentage, his ability to attack a closeout, and what an empty paint gives up.
 */
function evalStretch(c: Ctx, style: 'contest' | 'show' | 'stay') {
  const me = c.players[c.me];
  const B = me.guards!;
  const bp = c.players[B];
  const cs = shotPct(bp, 'three');
  const q = c.D.contest;
  const at = c.pos[B];
  const rim = spot('rim');
  // Who could punish an empty paint: the best other attacker (handler drive or cutter).
  const others = c.offense.filter((id) => id !== B);
  const attacker = others
    .map((id) => ({ id, fg: driveNumbers(c.players[id], 'left').fg, h: c.players[id].attrs.handle }))
    .sort((a, b) => b.fg * b.h - a.fg * a.h)[0];
  const ap = c.players[attacker.id];
  const otherHelp = c.defenders.filter((id) => id !== me.id).some((id) => distToRim(c.pos[id]) < 2.8 && c.players[id].attrs.rimProtect >= 60);
  const myRim = me.attrs.rimProtect / 100;
  const dist0 = dist(c.pos[me.id], at);
  // A closeout over this distance arrives with this much space left for the shooter.
  const arrive = (frac: number) => Math.max(0.6, dist0 * (1 - frac) - MODEL.closeSpeed * Math.max(0, 0.6 - c.D.react) * 0.3);
  const attackCloseout = clamp(0.32 + 0.22 * (bp.attrs.handle / 100) + 0.1 * (bp.attrs.finishing / 100));
  const rs: Response[] = [];
  const three = (open: number): Response => ({ key: 'resp.shot', vars: { name: bp.name, shot: 'three' }, actor: B, pts: 3, p: cs * contest(open, q), tov: 0, at, shot: 'three' });
  const drive = (rimCut: number): Response => ({ key: 'resp.drive', vars: { name: ap.name, side: 'middle' }, actor: attacker.id, pts: 2, p: clamp(attacker.fg * (1 - rimCut)), tov: 0.06, at: rim, shot: 'rim' });
  switch (style) {
    case 'contest':
      rs.push(three(arrive(0.85)));
      rs.push({ key: 'resp.driveby', vars: { name: bp.name }, actor: B, pts: 2, p: clamp(attackCloseout * (otherHelp ? 0.85 : 1.1)), tov: 0.07, at: rim, shot: 'rim' });
      rs.push(drive(otherHelp ? 0.25 : 0.05));
      break;
    case 'show':
      rs.push(three(arrive(0.5)));
      rs.push(drive(0.25 + 0.2 * myRim));
      break;
    case 'stay':
      rs.push(three(Math.max(3, dist0)));
      rs.push(drive(0.3 + 0.35 * myRim));
      break;
  }
  const reasons: Reason[] = [
    { key: 'r.cs3', vars: { name: bp.name, pct: pct(cs) }, sign: cs >= 0.34 ? -1 : 1 },
    { key: 'r.handle', vars: { name: bp.name, n: bp.attrs.handle }, sign: bp.attrs.handle >= 55 ? -1 : 1 },
    { key: otherHelp ? 'r.otherrim' : 'r.norim', vars: {}, sign: otherHelp ? 1 : -1 },
    { key: 'r.dist', vars: { m: m1(dist0) }, sign: 0 },
  ];
  const e = evOf(rs, c.O.find);
  return { ev: e.ev, tov: e.tov, reasons, rs };
}

/* ---------------- grading ---------------- */

export function gradeFor(diff: number, tov: number, conceded: number, userSide: 'O' | 'D'): Grade {
  let g: Grade;
  if (diff <= MODEL.gradeExcellent) g = 'excellent';
  else if (diff <= MODEL.gradeGood) g = 'good';
  else if (diff <= MODEL.gradeAcceptable) g = 'acceptable';
  else if (diff <= MODEL.gradeRisky) g = 'risky';
  else g = 'poor';
  // Variance: an option that is close on average but hands the ball away often (offense),
  // or leaves a near-certain basket available (defense), is risky.
  const risky = userSide === 'O' ? tov >= MODEL.riskyTurnover : conceded >= 1.5;
  if (risky && diff > 0.03 && (g === 'excellent' || g === 'good' || g === 'acceptable')) g = 'risky';
  return g;
}

export function evaluateDecision(s: Scenario, dpId: string, off: Level, def: Level, depth = 0): DecisionEval {
  const f = freeze(s, dpId, off, def);
  const c = ctxOf(f, depth);
  const userSide = s.players.find((p) => p.id === c.me)?.team ?? 'O';
  const raw = c.dp.options.map((o) => {
    const a = o.action;
    let r: { ev: number; tov: number; reasons: Reason[]; rs: Response[]; pAdvance?: number; next?: string };
    switch (a.kind) {
      case 'shoot': {
        const x = evalShoot(c, a.shot);
        const e = evOf(x.rs, 1);
        r = { ev: e.ev, tov: 0, reasons: x.reasons, rs: x.rs };
        break;
      }
      case 'pass': {
        const x = evalPass(c, a);
        if ('next' in x && x.next) r = { ev: x.ev!, tov: x.tov!, reasons: x.reasons, rs: x.rs, next: x.next, pAdvance: x.pAdvance };
        else {
          const e = evOf(x.rs, 1);
          r = { ev: e.ev, tov: e.tov, reasons: x.reasons, rs: x.rs };
        }
        break;
      }
      case 'drive':
        r = evalDrive(c, a);
        break;
      case 'reset':
        r = evalReset(c);
        break;
      case 'force':
        r = evalForce(c, a.side);
        break;
      case 'coverage':
        r = evalCoverage(c, a.coverage);
        break;
      case 'lowman':
        r = evalLowman(c, a.action);
        break;
      case 'closeout':
        r = evalCloseout(c, a.style);
        break;
      case 'post':
        r = evalPost(c, a.style);
        break;
      case 'transition':
        r = evalTransition(c, a.style);
        break;
      case 'chase':
        r = evalChase(c, a.style);
        break;
      case 'stretch':
        r = evalStretch(c, a.style);
        break;
    }
    if (userSide === 'D') r.reasons.push({ key: 'r.find', vars: { pct: pct(c.O.find), level: LEVEL_NAMES[c.off].en, levelFr: LEVEL_NAMES[c.off].fr }, sign: 0 });
    return { o, ...r };
  });
  const evs = raw.map((r) => r.ev);
  const bestEv = userSide === 'O' ? Math.max(...evs) : Math.min(...evs);
  const options: OptionEval[] = raw.map((r) => {
    const diff = userSide === 'O' ? bestEv - r.ev : r.ev - bestEv;
    const conceded = Math.max(...r.rs.map((x) => x.pts * x.p * (1 - x.tov)));
    return {
      optionId: r.o.id,
      ev: r.ev,
      tov: r.tov,
      grade: gradeFor(diff, r.tov, conceded * c.O.find + r.ev * (1 - c.O.find), userSide),
      reasons: r.reasons,
      responses: r.rs,
      find: userSide === 'O' ? 1 : c.O.find,
      next: r.next,
      pAdvance: r.pAdvance,
      cont: r.next ? undefined : r.o.next && s.decisions[r.o.next] ? r.o.next : undefined,
    };
  });
  return { decisionId: dpId, userSide, options, bestEv };
}

export { isThree };
