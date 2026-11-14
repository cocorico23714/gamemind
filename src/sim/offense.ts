/**
 * Offensive intelligence.
 *
 * Team level: a formation (slots), a tactical phase (inbound, advance, set, action,
 * attack) and the current action from the playbook. Player level: the ball handler
 * weighs every option he sees (shot, drive, each pass, hold) by expected points and
 * risk, with the read quality of his level; everyone else keeps spacing and reacts
 * to the ball: drift, lift, fill, dunker, relocate, backdoor and basket cuts, crash
 * the glass or get back.
 */
import { corridorSpot, corridors, countBreak, type Break, type Corridor } from '@/brain/transition';
import { clamp, dist, distToRim, isThree } from '@/engine/court';
import type { Bi, Vec2 } from '@/engine/types';
import {
  RIM,
  add,
  brain,
  callout,
  dot,
  holder,
  len,
  lerp2,
  norm,
  perp,
  posA,
  say,
  setTask,
  sub,
  toward,
  type Agent,
  type OffAction,
  type OffSystem,
  type Recorder,
  type Task,
  type Why,
  type World,
} from './core';
import { type Finish, PASS_SPEED, strip, makeProb, nameOf, passRisk, pickUp, shotKind, shotPts, spaceAt, startDribble, startPass, startShot } from './game';
import { directOffense, playOf, spacingHint, startPlay } from '@/brain/play';
import { decide, exploreOf, toChoices, waiting, type RawOpt } from '@/brain/decide';

/* ---------------- formations ---------------- */

type Slots = Record<string, Vec2>;
const S = (x: number, z: number): Vec2 => ({ x, z });

export const FORMATIONS: Record<OffSystem, { name: Bi; slots: Slots; prefer: Record<string, string[]> }> = {
  '5out': {
    name: { en: '5-out', fr: '5 dehors' },
    slots: { top: S(0, 8.7), rw: S(5.3, 6.1), lw: S(-5.3, 6.1), rc: S(6.75, 1.2), lc: S(-6.75, 1.2) },
    prefer: { PG: ['top'], SG: ['rw', 'lw'], SF: ['lc', 'rc'], PF: ['rc', 'lc', 'lw'], C: ['lw', 'rw', 'rc'] },
  },
  '4out1in': {
    name: { en: '4-out 1-in', fr: '4 dehors 1 dedans' },
    slots: { top: S(0, 8.7), rw: S(5.3, 6.1), lw: S(-5.3, 6.1), rc: S(6.75, 1.2), dunk: S(-2.7, 1.4) },
    prefer: { PG: ['top'], SG: ['rw', 'lw'], SF: ['rc', 'lw'], PF: ['lw', 'rc'], C: ['dunk'] },
  },
  '3out2in': {
    name: { en: '3-out 2-in', fr: '3 dehors 2 dedans' },
    slots: { top: S(0, 8.7), rw: S(5.4, 5.8), lw: S(-5.4, 5.8), rb: S(2.2, 2.3), lb: S(-2.2, 2.3) },
    prefer: { PG: ['top'], SG: ['rw', 'lw'], SF: ['lw', 'rw'], PF: ['lb', 'rb'], C: ['rb', 'lb'] },
  },
  horns: {
    name: { en: 'Horns', fr: 'Horns' },
    slots: { top: S(0, 9.0), re: S(2.45, 6.0), le: S(-2.45, 6.0), rc: S(6.75, 1.2), lc: S(-6.75, 1.2) },
    prefer: { PG: ['top'], SG: ['rc', 'lc'], SF: ['lc', 'rc'], PF: ['le', 're'], C: ['re', 'le'] },
  },
  motion: {
    name: { en: 'Motion', fr: 'Motion' },
    slots: { top: S(0, 8.7), rw: S(5.3, 6.1), lw: S(-5.3, 6.1), rc: S(6.75, 1.2), lc: S(-6.75, 1.2) },
    prefer: { PG: ['top'], SG: ['rw', 'lw'], SF: ['lc', 'rc'], PF: ['rc', 'lw'], C: ['lw', 'rw'] },
  },
};

interface OffBoard {
  /** The break: who runs which corridor, the count announced, and until when the runners keep running. */
  lanes?: Record<string, Corridor>;
  lanesFor?: string;
  breakSaid?: string;
  breakBr?: Break;
  breakUntil?: number;
  /** Trapped by a zone press: when the handler picked the ball up. */
  pbHold?: number;
  slots?: Record<string, string>;
  act?: ActionState;
  actionsRun?: number;
  setAt?: number;
  transition?: boolean;
  started?: number;
  drive?: { id: string; t0: number; side: 'baseline' | 'middle'; from: Vec2; via?: Vec2; finish?: Vec2; man?: string; passedVia?: boolean; stripRolled?: boolean };
  lastPassT?: number;
  lastPasser?: string;
  shotBy?: string;
  oreb?: number;
  inbounder?: string;
  inboundStep?: number;
  stuck?: number;
  busy?: Record<string, boolean>;
}
const ob = (w: World) => w.board[w.offense] as unknown as OffBoard;

function assignSlots(w: World) {
  const B = ob(w);
  const sys = w.cfg.teams[w.offense].offense;
  const F = FORMATIONS[sys];
  const offs = w.agents.filter((a) => a.side === w.offense);
  const out: Record<string, string> = {};
  const used = new Set<string>();
  const H = holder(w);
  // The ball handler takes the slot nearest him; the rest by position preference, then nearest.
  const order = [...offs].sort((a, b) => (a.id === H ? -1 : b.id === H ? 1 : 0));
  for (const a of order) {
    const pos = a.def.pos;
    let pick = (F.prefer[pos] ?? []).find((s) => !used.has(s));
    if (a.id === H) {
      pick = Object.keys(F.slots)
        .filter((s) => !used.has(s))
        .sort((x, y) => dist(F.slots[x], posA(w, a.id)) - dist(F.slots[y], posA(w, a.id)))[0];
    }
    if (!pick) pick = Object.keys(F.slots).filter((s) => !used.has(s)).sort((x, y) => dist(F.slots[x], posA(w, a.id)) - dist(F.slots[y], posA(w, a.id)))[0];
    out[a.id] = pick;
    used.add(pick);
  }
  B.slots = out;
}

/* ---------------- actions (playbook) ---------------- */

interface ActionState {
  id: OffAction;
  stage: number;
  t0: number;
  ts: number;
  H: string;
  roles: Record<string, string>;
  side: number; // +1 right, −1 left
  data: Record<string, Vec2 | number | string>;
}

const ACTION_NAMES: Record<OffAction, Bi> = {
  auto: { en: 'Read and react', fr: 'Lecture et réaction' },
  highPnR: { en: 'High pick-and-roll', fr: 'Pick-and-roll axial' },
  sidePnR: { en: 'Side pick-and-roll', fr: 'Pick-and-roll latéral' },
  hornsTwist: { en: 'Horns twist', fr: 'Horns twist' },
  hornsFlare: { en: 'Horns flare', fr: 'Horns flare' },
  ram: { en: 'Ram screen into pick-and-roll', fr: 'Écran ram puis pick-and-roll' },
  drag: { en: 'Drag screen (early offense)', fr: 'Écran drag (attaque rapide)' },
  doubleDrag: { en: 'Double drag', fr: 'Double drag' },
  postSplit: { en: 'Post split', fr: 'Split au poste' },
  duckIn: { en: 'Duck-in', fr: 'Duck-in' },
  ucla: { en: 'UCLA cut', fr: 'Coupe UCLA' },
  zipper: { en: 'Zipper cut', fr: 'Coupe zipper' },
  iverson: { en: 'Iverson cut', fr: 'Coupe Iverson' },
  floppy: { en: 'Floppy', fr: 'Floppy' },
  elevator: { en: 'Elevator screen', fr: 'Écran ascenseur' },
  hammer: { en: 'Hammer', fr: 'Hammer' },
  chicago: { en: 'Chicago (pin-down into handoff)', fr: 'Chicago (pin-down puis main à main)' },
  emptyPnR: { en: 'Empty-side pick-and-roll', fr: 'Pick-and-roll côté vide' },
  pop: { en: 'Pick-and-pop', fr: 'Pick-and-pop' },
  slip: { en: 'Pick-and-slip', fr: 'Pick-and-slip' },
  spain: { en: 'Spain pick-and-roll', fr: 'Pick-and-roll Spain' },
  dho: { en: 'Dribble handoff', fr: 'Handoff en dribble' },
  pindown: { en: 'Pin-down', fr: 'Écran retard (pin-down)' },
  flare: { en: 'Flare screen', fr: 'Écran flare' },
  stagger: { en: 'Stagger screens', fr: 'Écrans en escalier' },
  backscreen: { en: 'Back screen (UCLA)', fr: 'Écran dos (UCLA)' },
  iso: { en: 'Isolation', fr: 'Isolation' },
  post: { en: 'Post-up', fr: 'Jeu poste bas' },
  giveGo: { en: 'Give-and-go', fr: 'Une-deux' },
  cornerDrive: { en: 'Corner drive', fr: 'Pénétration depuis le corner' },
  wingDrive: { en: 'Wing drive', fr: 'Pénétration depuis l’aile' },
  topDrive: { en: 'Drive from the top', fr: 'Pénétration depuis le haut' },
  baselineDrive: { en: 'Baseline drive', fr: 'Pénétration ligne de fond' },
};
export { ACTION_NAMES };

const bigs = (w: World) => w.agents.filter((a) => a.side === w.offense && (a.def.pos === 'C' || a.def.pos === 'PF')).sort((a, b) => b.def.heightCm - a.def.heightCm);
const shooters = (w: World, not: string[]) =>
  w.agents.filter((a) => a.side === w.offense && !not.includes(a.id)).sort((a, b) => b.def.attrs.three - a.def.attrs.three);

function chooseAuto(w: World, H: string): OffAction {
  const hA = w.byId[H].def.attrs;
  const big = bigs(w)[0];
  const opts: [OffAction, number][] = [
    ['highPnR', 0.3 + (hA.handle > 78 ? 0.1 : 0)],
    ['sidePnR', 0.12],
    ['dho', 0.1],
    ['pindown', shooters(w, [H])[0]?.def.attrs.three > 78 ? 0.14 : 0.06],
    ['flare', 0.06],
    ['iso', hA.handle > 85 ? 0.1 : 0.03],
    ['post', big && big.def.attrs.finishing > 80 ? 0.1 : 0.03],
    ['giveGo', 0.06],
    ['pop', big && big.def.attrs.three > 70 ? 0.12 : 0.02],
    ['spain', 0.05],
    ['stagger', 0.05],
  ];
  const total = opts.reduce((s, o) => s + o[1], 0);
  let x = w.rand() * total;
  for (const [id, wt] of opts) {
    x -= wt;
    if (x <= 0) return id;
  }
  return 'highPnR';
}

function startAction(w: World, id: OffAction, H: string) {
  const B = ob(w);
  if (id === 'auto') id = chooseAuto(w, H);
  const PNR: Partial<Record<OffAction, string>> = { highPnR: w.cfg.teams[w.offense].offense === 'horns' ? 'horns' : 'high', sidePnR: 'side', pop: 'pop', slip: 'slip', emptyPnR: 'empty', spain: 'spain', hornsTwist: 'twist', ram: 'ram', drag: 'drag', doubleDrag: 'doubleDrag' };
  if (PNR[id] && startPlay(w, 'ballscreen', PNR[id]!, H)) {
    B.actionsRun = (B.actionsRun ?? 0) + 1;
    w.phase = 'action';
    return;
  }
  const POSTS: Partial<Record<OffAction, string>> = { post: 'post', postSplit: 'split', duckIn: 'duckin' };
  if (POSTS[id] && startPlay(w, 'postup', POSTS[id]!, H)) {
    B.actionsRun = (B.actionsRun ?? 0) + 1;
    w.phase = 'action';
    return;
  }
  const OFFS: OffAction[] = ['pindown', 'flare', 'stagger', 'backscreen', 'ucla', 'zipper', 'iverson', 'floppy', 'elevator', 'hammer', 'chicago', 'dho', 'hornsFlare'];
  if (OFFS.includes(id) && startPlay(w, 'offscreen', id, H)) {
    B.actionsRun = (B.actionsRun ?? 0) + 1;
    w.phase = 'action';
    return;
  }
  const hp = posA(w, H);
  const offs = w.agents.filter((a) => a.side === w.offense && a.id !== H);
  const big = bigs(w).find((b) => b.id !== H) ?? offs[0];
  const roles: Record<string, string> = {};
  let side = Math.sign(hp.x) || (w.rand() < 0.5 ? 1 : -1);
  const data: ActionState['data'] = {};
  switch (id) {
    case 'highPnR':
    case 'sidePnR':
    case 'pop':
    case 'slip':
    case 'spain': {
      const sc = id === 'pop' ? [...bigs(w)].filter((b) => b.id !== H).sort((a, b) => b.def.attrs.three - a.def.attrs.three)[0] ?? big : big;
      roles.S = sc.id;
      if (id === 'spain') roles.B = shooters(w, [H, sc.id])[0].id;
      side = Math.sign(posA(w, sc.id).x || 1);
      if (id === 'sidePnR') side = -(Math.sign(hp.x) || 1); // screen from the middle, going middle
      break;
    }
    case 'dho':
      roles.R = shooters(w, [H])[0].id;
      side = Math.sign(posA(w, roles.R).x || 1);
      break;
    case 'pindown':
    case 'stagger': {
      roles.C = shooters(w, [H])[0].id;
      roles.S = big.id;
      if (id === 'stagger') roles.S2 = offs.find((o) => o.id !== roles.C && o.id !== big.id)!.id;
      side = Math.sign(posA(w, roles.C).x || 1);
      break;
    }
    case 'flare':
      roles.C = shooters(w, [H])[0].id;
      roles.S = big.id;
      side = Math.sign(posA(w, roles.C).x || 1);
      break;
    case 'backscreen':
      roles.C = offs.filter((o) => o.id !== big.id).sort((a, b) => b.def.attrs.finishing - a.def.attrs.finishing)[0].id;
      roles.S = big.id;
      side = Math.sign(posA(w, roles.C).x || 1);
      break;
    case 'post':
      roles.P = big.id;
      side = Math.sign(posA(w, big.id).x || 1);
      break;
    case 'giveGo':
      roles.R = offs.sort((a, b) => dist(posA(w, a.id), hp) - dist(posA(w, b.id), hp))[0].id;
      side = Math.sign(posA(w, roles.R).x || 1);
      break;
    default:
      break;
  }
  B.act = { id, stage: 0, t0: w.t, ts: w.t, H, roles, side, data };
  B.actionsRun = (B.actionsRun ?? 0) + 1;
  w.phase = 'action';
  say(w, { en: `${w.cfg.teams[w.offense].name.en}: ${ACTION_NAMES[id].en}.`, fr: `${w.cfg.teams[w.offense].name.fr} : ${ACTION_NAMES[id].fr}.` }, 'off');
}

function endAction(w: World) {
  const B = ob(w);
  B.act = undefined;
  B.busy = {};
  w.phase = 'attack';
}

/** Drive actions start at the spot named by the action. */
export function drivePlacement(action: OffAction, side: number): Vec2 | null {
  switch (action) {
    case 'cornerDrive':
      return S(side * 6.7, 1.3);
    case 'wingDrive':
    case 'baselineDrive':
      return S(side * 5.4, 5.9);
    case 'topDrive':
      return S(side * 0.8, 8.6);
    default:
      return null;
  }
}

/* ---------------- think ---------------- */

export function thinkOffense(w: World, r: Recorder) {
  const B = ob(w);
  const H = holder(w);
  B.busy = B.act ? (B.busy ?? {}) : {};
  const offs = w.agents.filter((a) => a.side === w.offense);

  // After a make: inbound.
  if (w.phase === 'inbound') return inbound(w, r, offs);

  // Shot in the air / loose ball.
  if (w.ball.mode === 'shot' || w.ball.mode === 'loose') {
    for (const a of offs) glass(w, a);
    return;
  }
  if (w.ball.mode === 'pass') {
    // Receiver goes to meet the ball; everyone else keeps spacing.
    const to = w.ball.to;
    const rec = w.byId[to];
    go(w, rec, w.ball.b, 'ball', { key: 'catch' }, 'jog');
  }

  // Transition: lanes and early offense.
  if (w.phase === 'advance') {
    advance(w, r, offs, H);
    return;
  }

  if (!B.slots) assignSlots(w);

  // Set up, then run the action. The handler brings it to his spot and waits for the call.
  if (w.phase === 'set' && H) {
    B.setAt = B.setAt ?? w.t;
    const ha = w.byId[H];
    B.busy[H] = true;
    startDribble(w);
    if (!drivePlacement(w.cfg.teams[w.offense].action, 1)) {
      go(w, ha, slotPos(w, ha), 'rim', { key: 'bring-to-spot', vars: { system: FORMATIONS[w.cfg.teams[w.offense].offense].name.en, systemfr: FORMATIONS[w.cfg.teams[w.offense].offense].name.fr } }, 'jog');
    } else {
      go(w, ha, posA(w, H), 'rim', { key: 'size-up' }, 'walk');
      if (!ha.act || w.t >= ha.act.until + 0.35) ha.act = { anim: Math.floor(w.t * 1.3) % 2 ? 'btl' : 'btb', until: w.t + 0.5 };
    }
    const ready = offs.every((a) => a.id === H || dist(posA(w, a.id), slotPos(w, a)) < 1.6) || w.t - B.setAt > 2.2;
    if (ready && w.t - B.setAt > 0.9) {
      const cfgAction = w.cfg.teams[w.offense].action;
      const drive = drivePlacement(cfgAction, 1);
      startAction(w, drive ? cfgAction : cfgAction, H);
    }
  }
  if (B.act) stepAction(w, r, B.act);
  // The brain: the active concept moves its roles.
  const hadPlay = !!playOf(w);
  const played = directOffense(w, r);
  if (hadPlay) {
    for (const id of Object.keys(played)) B.busy[id] = true;
    if (!playOf(w) && w.phase === 'action') w.phase = 'attack';
  }

  // The break is on: the runners finish their corridors instead of spacing out.
  if (B.breakUntil && B.lanes && B.breakBr && H && w.phase === 'attack' && w.t < B.breakUntil) {
    for (const [id, c] of Object.entries(B.lanes)) {
      if (id === H || (w.ball.mode === 'pass' && w.ball.to === id) || !w.byId[id] || w.byId[id].side !== w.offense) continue;
      const sp = corridorSpot(w, H, id, c, B.breakBr);
      go(w, w.byId[id], sp.to, 'ball', { key: sp.key, vars: { side: c === 'wide-left' ? 'left' : 'right', man: short(w, H) } }, sp.sprint ? 'sprint' : 'run');
      B.busy[id] = true;
    }
  }

  // Free flow: after the first action, more actions or drive-and-kick.
  if (w.phase === 'attack' && H && !B.act && !playOf(w) && !exploreOf(w)?.on && w.shotClock > 9 && (B.actionsRun ?? 0) < 3 && w.t - (B.lastPassT ?? 0) > 1.2 && distToRim(posA(w, H)) > 6.5) {
    if (w.rand() < 0.012) startAction(w, 'auto', H);
  }

  for (const a of offs) {
    if (B.busy[a.id]) continue;
    if (a.id === H) {
      if (w.t >= a.nextThink) handlerThink(w, r, a);
    } else if (w.ball.mode !== 'pass' || w.ball.to !== a.id) {
      const hint = spacingHint(w, r, a);
      if (hint && !(a.task.kind === 'backdoor' || a.task.kind === 'basket-cut')) go(w, a, hint.to, hint.face, hint.why, hint.gait, hint.pose);
      else if (w.t >= a.nextThink) offBall(w, a, H);
    }
  }
}

/* ---------------- the ball handler ---------------- */

export interface Opt {
  kind: 'shoot' | 'drive' | 'pass' | 'hold';
  ev: number;
  to?: string;
  side?: DriveKind;
  why: Why;
}

type DriveKind = 'baseline' | 'middle' | 'left' | 'right';

/** Where a drive goes: a lane point first (along the baseline, or across the lane), then the finish. */
function drivePath(me: Vec2, kind: DriveKind): { via: Vec2; finish: Vec2 } {
  const sx = Math.sign(me.x) || 1;
  if (kind === 'baseline') return { via: { x: sx * Math.max(2.4, Math.abs(me.x) - 2.2), z: Math.max(0.75, Math.min(me.z - 1.6, 1.2)) }, finish: { x: sx * 0.9, z: 1.05 } };
  if (kind === 'middle') return { via: { x: sx * Math.max(0.9, Math.abs(me.x) - 2.8), z: clamp(me.z - 1.8, 3.0, 6.2) }, finish: { x: sx * 0.35, z: 2.1 } };
  const lx = kind === 'right' ? 1 : -1;
  return { via: { x: lx * 1.7, z: clamp(me.z - 2.6, 3.4, 7) }, finish: { x: lx * 0.5, z: 2.1 } };
}

export function handlerOptions(w: World, a: Agent, bias: Record<string, number> = {}): Opt[] {
  const me = posA(w, a.id);
  const r = distToRim(me);
  const ball = w.ball.mode === 'held' ? w.ball : null;
  const dribbling = !!ball?.dribbling;
  const opts: Opt[] = [];
  const { space, protector } = spaceAt(w, a.id);
  // Shot.
  const range = isThree(me) ? distToRim(me) < 8.3 : true;
  if (range) {
    // A good handler guarded tightly off the dribble can step back to make room.
    const stepBack = dribbling && space < 1.5 && r > 4.2 && a.def.attrs.handle >= 76;
    const p = makeProb(w, a, stepBack ? toward(me, RIM, -0.85) : me, space + (stepBack ? 0.8 : 0), dribbling, protector);
    const pts = shotPts(stepBack ? toward(me, RIM, -0.85) : me);
    let ev = p * pts;
    if (shotKind(me) === 'mid') ev *= 0.95;
    if (space < 1.0 && shotKind(me) !== 'rim' && !stepBack) ev *= 0.85;
    opts.push({ kind: 'shoot', ev: ev + (bias.shoot ?? 0), why: { key: 'shoot', vars: { kind: shotKind(me), pct: Math.round(p * 100), space: space.toFixed(1) } } });
  }
  // Drive: is there a lane? From a wing or corner: baseline or middle. From the top: left or right.
  if (r > 2.0) {
    const kinds: DriveKind[] = Math.abs(me.x) > 1.6 ? ['baseline', 'middle'] : ['left', 'right'];
    for (const kind of kinds) {
      const { via } = drivePath(me, kind);
      let block = 9;
      let closingOut = 0;
      for (const d of w.agents) {
        if (d.side === a.side) continue;
        const dp = posA(w, d.id);
        const ab = sub(via, me);
        const u = clamp(dot(sub(dp, me), ab) / Math.max(1e-6, dot(ab, ab)));
        const q = add(me, ab, u);
        // His own man right next to him counts less: the first step goes past him.
        const own = dist(dp, me) < 1.4 ? 0.5 : 0;
        block = Math.min(block, dist(dp, q) + own);
        const dv = w.attack === 'near' ? d.vel : { x: -d.vel.x, z: -d.vel.z };
        // Flying at him right after the catch: a closeout to attack.
        const since = w.ball.mode === 'held' ? w.t - w.ball.since : 9;
        if (since < 1.1 && dist(dp, me) < 3 && dot(dv, norm(sub(me, dp))) > 2.2) closingOut = 1;
      }
      const handle = a.def.attrs.handle / 100;
      let ev = 0.82 + clamp((block - 0.5) / 1.6) * 0.42 + handle * 0.14 + closingOut * 0.22;
      if (r > 8.2) ev -= 0.1;
      opts.push({ kind: 'drive', side: kind, ev: ev + (bias.drive ?? 0) + (bias[`drive-${kind}`] ?? 0), why: { key: closingOut ? 'attack-closeout' : 'drive', vars: { dir: kind, lane: block.toFixed(1) } } });
    }
  }
  // Passes.
  for (const o of w.agents) {
    if (o.side !== a.side || o.id === a.id) continue;
    const op = posA(w, o.id);
    const { risk } = passRisk(w, a.id, o.id, 'chest');
    if (risk > 0.5) continue;
    const sp = spaceAt(w, o.id);
    const p = makeProb(w, o, op, sp.space, false, sp.protector, sp.closest);
    let ev = p * shotPts(op);
    // A cutter or roller near the rim with nobody in front: layup.
    if (distToRim(op) < 2.6 && sp.space > 1.3) ev = Math.max(ev, 1.3);
    // Lead pass: a man running at the rim is worth where he will catch it, not where he is.
    const ov = w.attack === 'near' ? o.vel : { x: -o.vel.x, z: -o.vel.z };
    const toRimO = norm(sub(RIM, op));
    if (len(ov) > 2.8 && dot(ov, toRimO) > 2.0 && distToRim(op) < 7.5) {
      const proj = add(op, ov, 0.55);
      let gap = 9;
      for (const d of w.agents) if (d.side !== a.side) gap = Math.min(gap, dist(posA(w, d.id), proj));
      if (distToRim(proj) < 3.2 && gap > 0.9) ev = Math.max(ev, 1.05 + Math.min(0.35, (gap - 0.9) * 0.2));
    }
    // Mismatch inside: a much smaller man on him near the rim.
    if (sp.closest && distToRim(op) < 3.6) {
      const diff = o.def.heightCm - w.byId[sp.closest].def.heightCm;
      if (diff >= 12) ev = Math.max(ev, 1.0 + Math.min(0.3, diff / 100));
    }
    // His defender has left him to help: the advantage pass.
    if (sp.space > 3.2) ev += 0.08;
    ev *= 1 - risk * 1.3;
    ev -= 0.04; // the pass costs time
    opts.push({ kind: 'pass', to: o.id, ev: ev + (bias[`pass-${o.id}`] ?? 0), why: { key: sp.space > 3.2 ? 'pass-open' : 'pass', vars: { to: short(w, o.id), space: sp.space.toFixed(1), pct: Math.round(p * 100), risk: risk.toFixed(2) } } });
  }
  const clock = w.shotClock;
  opts.push({ kind: 'hold', ev: (clock > 9 ? 0.86 : clock > 5 ? 0.6 : 0.2) + (bias.hold ?? 0), why: { key: 'hold' } });
  if (clock < 4) for (const o of opts) if (o.kind === 'shoot') o.ev += 0.5;
  return opts;
}

function choose(w: World, a: Agent, opts: Opt[]): Opt {
  const br = brain(w, a);
  // Bad shots are off the menu early in the clock, unless this is a low-IQ moment.
  const filtered = opts.filter((o) => !(o.kind === 'shoot' && o.ev < 0.78 && w.shotClock > 5 && w.rand() < br.find + 0.15));
  const scored = (filtered.length ? filtered : opts).map((o) => ({ o, s: o.ev + (w.rand() - 0.5) * br.noise * 2 }));
  scored.sort((x, y) => y.s - x.s);
  // Misreads are between options that look alike; the level decides how often.
  if (scored.length > 1 && scored[1].o.ev > scored[0].o.ev - 0.16 && w.rand() > br.find) return scored[1].o;
  return scored[0].o;
}

function handlerThink(w: World, r: Recorder, a: Agent) {
  const B = ob(w);
  if (a.act && w.t < a.act.until) return;
  a.nextThink = w.t + 0.22 + (1 - brain(w, a).find) * 0.15;
  const me = posA(w, a.id);
  const dr = B.drive?.id === a.id ? B.drive : undefined;
  const ballSince = w.ball.mode === 'held' ? w.t - w.ball.since : 0;
  // Putback after an offensive rebound at the rim.
  if (B.oreb && w.t - B.oreb < 0.8 && distToRim(me) < 2.4) {
    B.oreb = undefined;
    // Only if nobody boxed him out: otherwise he resets the offense.
    if (spaceAt(w, a.id).space > 0.75) {
      callout(w, a.id, { en: 'Put-back', fr: 'Claquette' }, 'off');
      startShot(w, r, a.id, false, 'putback');
      return;
    }
  }
  if (dr) return driving(w, r, a, dr);
  // Caught on the run at the rim during a break: finish before the defense recovers.
  if (B.breakUntil && w.t < B.breakUntil + 1.2 && distToRim(me) < 3.3 && ballSince < 0.6 && !exploreOf(w)?.on) {
    const sp = spaceAt(w, a.id);
    if (sp.space > 0.9) {
      const fin: Finish = (a.def.heightCm >= 198 || a.def.attrs.finishing >= 86) && sp.space > 1.6 ? 'dunk' : 'layup';
      callout(w, a.id, fin === 'dunk' ? { en: 'Dunk', fr: 'Dunk' } : { en: 'Layup', fr: 'Lay-up' }, 'off');
      startShot(w, r, a.id, false, fin);
      return;
    }
  }
  const bias: Record<string, number> = {};
  if (ballSince < 0.5) bias.hold = 0.05; // catch, then read
  const opts = handlerOptions(w, a, bias);
  // Explore mode (and the model's perfect replay): every catch is a read.
  const E = exploreOf(w);
  if (E && (E.on || E.perfect) && w.ball.mode === 'held' && ballSince > 0.25) {
    const key = `${a.id}@${(w.ball.since).toFixed(2)}`;
    if (!E.asked[key] || E.forced?.key === key) {
      const pick = decide(w, a.id, catchRead(w, a), toChoices(w, a.id, opts as RawOpt[]), key);
      if (!pick) {
        if (waiting(w)) setTask(w, a, { kind: 'read', to: me, gait: 'walk', face: 'rim' }, { key: 'read-catch' });
        return;
      }
      E.asked[key] = true;
      const raw = opts.find((o) => o.kind === pick.kind && o.to === pick.to && o.side === pick.side) ?? opts[0];
      execute(w, r, a, raw, opts);
      return;
    }
  }
  const pick = choose(w, a, opts);
  execute(w, r, a, pick, opts);
}

export /** What the receiver sees on the catch, in one sentence. */
function catchRead(w: World, a: Agent): Bi {
  const me = posA(w, a.id);
  const sp = spaceAt(w, a.id);
  const close = sp.closest ? w.byId[sp.closest] : null;
  const flying = close ? Math.hypot(close.vel.x, close.vel.z) > 3 : false;
  if (sp.space > 3) return { en: `${nameOf(w, a.id)} catches with ${sp.space.toFixed(1)} m of space: nobody is on him yet.`, fr: `${nameOf(w, a.id)} reçoit avec ${sp.space.toFixed(1)} m d’espace : personne sur lui.` };
  if (flying) return { en: `${nameOf(w, a.id)} catches; ${nameOf(w, close!.id)} is closing out hard: shot fake and drive, or move it.`, fr: `${nameOf(w, a.id)} reçoit ; ${nameOf(w, close!.id)} arrive vite : feinte et pénétration, ou faire circuler.` };
  if (distToRim(me) < 3) return { en: `${nameOf(w, a.id)} has it close to the rim with ${sp.space.toFixed(1)} m.`, fr: `${nameOf(w, a.id)} l’a près du cercle avec ${sp.space.toFixed(1)} m.` };
  return { en: `${nameOf(w, a.id)} catches, guarded at ${sp.space.toFixed(1)} m. Read the defense.`, fr: `${nameOf(w, a.id)} reçoit, défendu à ${sp.space.toFixed(1)} m. Lire la défense.` };
}

export function execute(w: World, r: Recorder, a: Agent, pick: Opt, opts: Opt[], passKind?: keyof typeof PASS_SPEED) {
  const B = ob(w);
  const me = posA(w, a.id);
  const top = [...opts].sort((x, y) => y.ev - x.ev).slice(0, 3);
  const alts = top.map((o) => `${o.kind === 'pass' ? `pass ${short(w, o.to!)}` : o.kind === 'drive' ? `drive ${o.side}` : o.kind} ${o.ev.toFixed(2)}`).join(' · ');
  switch (pick.kind) {
    case 'shoot': {
      setTask(w, a, { kind: 'shoot', to: me, gait: 'walk', face: 'rim' }, { ...pick.why, vars: { ...pick.why.vars, alts } });
      const offDribble = w.ball.mode === 'held' && w.ball.dribbling;
      const tight = spaceAt(w, a.id).space < 1.5;
      // Off the dribble with a defender on him: a good handler creates room with a step-back.
      if (offDribble && tight && distToRim(me) > 4.2 && a.def.attrs.handle >= 76) {
        callout(w, a.id, { en: 'Step-back', fr: 'Step-back' }, 'off');
        startShot(w, r, a.id, true, 'stepback');
      } else if (distToRim(me) < 2.3) startShot(w, r, a.id, false, 'layup');
      else startShot(w, r, a.id, offDribble);
      return;
    }
    case 'pass': {
      const to = pick.to!;
      const tp = posA(w, to);
      const across = Math.abs(tp.x - me.x) > 8;
      const nearRim = distToRim(tp) < 2.6;
      const rec = w.byId[to];
      const recSpace = spaceAt(w, to).space;
      const lobOk = nearRim && recSpace > 1.1 && distToRim(me) > 3.5 && (rec.def.heightCm >= 198 || rec.def.attrs.finishing >= 84);
      const kind: keyof typeof PASS_SPEED = passKind === 'lob' && !lobOk ? 'bounce' : (passKind ?? (across ? 'skip' : lobOk ? 'lob' : nearRim ? 'bounce' : B.drive ? 'kick' : 'chest'));
      if (kind === 'lob') callout(w, a.id, { en: 'Lob', fr: 'Lob' }, 'off');
      setTask(w, a, { kind: 'pass', to: me, gait: 'walk', face: tp }, { ...pick.why, vars: { ...pick.why.vars, alts } });
      startPass(w, r, a.id, to, kind);
      B.drive = undefined;
      return;
    }
    case 'drive': {
      const kind = pick.side ?? 'middle';
      const path = drivePath(me, kind);
      const man = w.agents.filter((d) => d.side !== a.side).sort((x, y) => dist(posA(w, x.id), me) - dist(posA(w, y.id), me))[0];
      const baseline = kind === 'baseline';
      B.drive = { id: a.id, t0: w.t, side: baseline ? 'baseline' : 'middle', from: me, via: path.via, finish: path.finish, man: man?.id, passedVia: false };
      startDribble(w);
      {
        // The move that starts the drive: a hesitation for the best handlers, a crossover otherwise.
        const hesi = a.def.attrs.handle >= 80;
        a.act = { anim: hesi ? 'hesi' : 'crossover', until: w.t + 0.34 };
        w.reasons[a.id].push({ t: w.t, why: { key: hesi ? 'hesitation' : 'crossover', vars: { man: man ? short(w, man.id) : '' } }, task: 'move' });
      }
      callout(w, a.id, baseline ? { en: 'Baseline drive', fr: 'Pénètre côté ligne de fond' } : { en: 'Drive middle', fr: 'Pénètre au milieu' }, 'off');
      setTask(w, a, { kind: 'drive', to: path.via, gait: 'sprint', face: 'move' }, { key: pick.why.key, vars: { ...pick.why.vars, dir: baseline ? 'baseline' : 'middle', alts } });
      return;
    }
    default: {
      // Hold: dribble, probe, keep the defense honest.
      startDribble(w);
      const probe = w.rand() < 0.5 ? me : add(me, { x: (w.rand() - 0.5) * 1.6, z: (w.rand() - 0.5) * 1.0 });
      setTask(w, a, { kind: 'hold', to: probe, gait: 'jog', face: 'rim' }, { key: 'hold', vars: { alts } });
    }
  }
}

function driving(w: World, r: Recorder, a: Agent, dr: NonNullable<OffBoard['drive']>) {
  const B = ob(w);
  a.nextThink = w.t + 0.12;
  const me = posA(w, a.id);
  const rr = distToRim(me);
  const toRim = norm(sub(RIM, me));
  // Follow the lane: the lane point first, then the finish.
  if (dr.via && !dr.passedVia && (dist(me, dr.via) < 1.0 || distToRim(me) < distToRim(dr.via) - 0.2)) dr.passedVia = true;
  const goal = dr.via && !dr.passedVia ? dr.via : dr.finish ?? RIM;
  const dir = norm(sub(goal, me));
  // Who is in his way now? (Not the man he just beat on the first step.)
  let front: Agent | null = null;
  let fd = 9;
  for (const d of w.agents) {
    if (d.side === a.side) continue;
    if (d.id === dr.man && w.t - dr.t0 < 0.9) continue;
    const dp = posA(w, d.id);
    const ahead = dot(sub(dp, me), dir);
    const side = Math.abs(dot(sub(dp, me), perp(dir)));
    if (ahead > 0.3 && side < 1.0 && ahead < fd) {
      fd = ahead;
      front = d;
    }
  }
  // A break with numbers: the defender in front has committed to the ball, so the runner next to him is open.
  if (B.breakUntil && w.t < B.breakUntil && front && fd < 1.9 && rr < 4.6 && !exploreOf(w)?.on) {
    let best: { o: Agent; v: number } | null = null;
    for (const o of w.agents) {
      if (o.side !== a.side || o.id === a.id) continue;
      const ov = w.attack === 'near' ? o.vel : { x: -o.vel.x, z: -o.vel.z };
      const op = add(posA(w, o.id), ov, 0.3);
      if (distToRim(op) > 3.6 || dist(posA(w, o.id), me) > 5.5) continue;
      let gap = 9;
      for (const d of w.agents) if (d.side !== a.side) gap = Math.min(gap, dist(posA(w, d.id), op));
      const { risk } = passRisk(w, a.id, o.id, 'bounce');
      if (gap < 1.2 || risk > 0.2) continue;
      const v = gap - risk * 5;
      if (!best || v > best.v) best = { o, v };
    }
    if (best && w.rand() < brain(w, a).find + 0.1) {
      callout(w, a.id, { en: 'Dish', fr: 'Passe' }, 'off');
      B.drive = undefined;
      setTask(w, a, { kind: 'dish', to: me, gait: 'run', face: posA(w, best.o.id) }, { key: 'tr-advantage-pass', vars: { to: short(w, best.o.id), count: B.breakSaid ?? '' } });
      startPass(w, r, a.id, best.o.id, 'chest');
      (w.board[w.offense] as { breakDish?: string }).breakDish = best.o.id;
      return;
    }
  }
  if (rr < 2.3) {
    // How he finishes depends on who is in the way and what he can do.
    const athletic = a.def.heightCm >= 198 || a.def.attrs.finishing >= 86;
    const clear = !front || fd > 2.0;
    const baselineSide = me.z < RIM.z + 0.9 && Math.abs(me.x) > 0.9;
    let fin: Finish = 'layup';
    if (clear && athletic && a.def.attrs.finishing > 74) fin = 'dunk';
    else if (front && fd < 1.4 && front.def.heightCm > 203 && baselineSide) fin = 'reverse';
    else if (front && fd < 1.5 && a.def.attrs.handle > 70) fin = 'euro';
    const names: Record<string, Bi> = { dunk: { en: 'Dunk', fr: 'Dunk' }, reverse: { en: 'Reverse', fr: 'Renversé' }, euro: { en: 'Euro step', fr: 'Euro step' }, layup: { en: 'Layup', fr: 'Lay-up' } };
    callout(w, a.id, names[fin], 'off');
    B.drive = undefined;
    startShot(w, r, a.id, false, fin);
    return;
  }
  const helpArrived = front && fd < 1.7;
  // Driving into a set helper is where the ball gets stripped: once per drive, worse for weak handlers.
  if (helpArrived && fd < 1.25 && rr < 5 && !dr.stripRolled) {
    dr.stripRolled = true;
    const pStrip = clamp(0.01 + (1 - a.def.attrs.handle / 100) * 0.1 + (front!.def.attrs.perimeterD / 100) * 0.03 * brain(w, front!).contest, 0.02, 0.11);
    if (w.rand() < pStrip) {
      B.drive = undefined;
      strip(w, r, front!.id, { en: `${nameOf(w, front!.id)} strips ${nameOf(w, a.id)} on the drive.`, fr: `${nameOf(w, front!.id)} vole le ballon à ${nameOf(w, a.id)} sur la pénétration.` });
      return;
    }
  }
  // Explore mode (and the model's replay): help arriving is a read.
  const E = exploreOf(w);
  if (helpArrived && E && (E.on || E.perfect)) {
    const key = `${a.id}@drive${dr.t0.toFixed(2)}`;
    if (!E.asked[key] || E.forced?.key === key) {
      const opts = handlerOptions(w, a, { drive: -0.5, hold: -0.3 });
      const read: Bi = { en: `${nameOf(w, front!.id)} comes to help on the drive. Who did he leave?`, fr: `${nameOf(w, front!.id)} vient aider sur la pénétration. Qui a-t-il laissé ?` };
      const pick = decide(w, a.id, read, toChoices(w, a.id, opts as RawOpt[]), key);
      if (!pick) {
        if (waiting(w)) setTask(w, a, { kind: 'read', to: me, gait: 'walk', face: 'rim' }, { key: 'read-catch' });
        return;
      }
      E.asked[key] = true;
      B.drive = undefined;
      const raw = opts.find((o) => o.kind === pick.kind && o.to === pick.to && o.side === pick.side) ?? opts[0];
      execute(w, r, a, raw, opts);
      return;
    }
  }
  if (helpArrived) {
    // Help came: find the man it left. Or float it over a big, or stop and pop.
    const opts = handlerOptions(w, a, { drive: -0.6, hold: -0.3 });
    // A defender stunting or recovering in the lane: that pass is not the one to throw.
    const passes = opts.filter((o) => o.kind === 'pass' && parseFloat(String(o.why.vars?.risk ?? '0')) <= 0.22).sort((x, y) => y.ev - x.ev);
    const big = front!.def.heightCm > 203;
    if (rr < 4.4 && rr > 2.3 && big && a.def.attrs.mid > 70 && w.rand() < 0.45) {
      callout(w, a.id, { en: 'Floater', fr: 'Floater' }, 'off');
      B.drive = undefined;
      setTask(w, a, { kind: 'floater', to: me, gait: 'walk', face: 'rim' }, { key: 'floater', vars: { man: short(w, front!.id) } });
      startShot(w, r, a.id, true, 'floater');
      return;
    }
    if (passes[0] && passes[0].ev > 0.95) {
      const pick = w.rand() < brain(w, a).find ? passes[0] : passes[1] ?? passes[0];
      callout(w, a.id, { en: 'Kick-out', fr: 'Ressortie' }, 'off');
      execute(w, r, a, { ...pick, why: { key: 'kick', vars: { to: short(w, pick.to!), helper: short(w, front!.id) } } }, opts);
      return;
    }
    // A move to beat the help: crossover or spin, then keep going.
    if (a.def.attrs.handle > 70 && w.rand() < 0.55 && rr > 3) {
      const side = dot(sub(posA(w, front!.id), me), perp(toRim)) > 0 ? -1 : 1;
      const spin = a.def.heightCm > 200 || w.rand() < 0.45;
      callout(w, a.id, spin ? { en: 'Spin', fr: 'Spin' } : { en: 'Crossover', fr: 'Crossover' }, 'off');
      setTask(w, a, { kind: 'move', to: add(toward(me, RIM, 1.6), perp(toRim), side * 1.3), gait: 'sprint', face: 'move' }, { key: spin ? 'spin' : 'crossover', vars: { man: short(w, front!.id) } });
      a.act = { anim: spin ? 'spin' : 'crossover', until: w.t + (spin ? 0.55 : 0.4) };
      return;
    }
    if (rr > 4.3 && rr < 6.6 && a.def.attrs.mid > 68) {
      callout(w, a.id, { en: 'Pull-up', fr: 'Pull-up' }, 'off');
      B.drive = undefined;
      setTask(w, a, { kind: 'pullup', to: me, gait: 'walk', face: 'rim' }, { key: 'pullup' });
      startShot(w, r, a.id, true);
      return;
    }
  }
  // Stopped (cut off, walled up) or too long: back it out and reset.
  if (len(a.vel) < 0.9 && w.t - dr.t0 > 0.7) {
    B.drive = undefined;
    setTask(w, a, { kind: 'retreat', to: toward(me, RIM, -2.2), gait: 'run', face: 'rim' }, { key: 'retreat' });
    a.nextThink = w.t + 0.55;
    return;
  }
  if (w.t - dr.t0 > 2.6) B.drive = undefined;
  // Keep attacking along the lane.
  setTask(w, a, { kind: 'drive', to: goal, gait: 'sprint', face: 'move' }, a.why);
}

/* ---------------- off the ball ---------------- */

function slotPos(w: World, a: Agent): Vec2 {
  const B = ob(w);
  const F = FORMATIONS[w.cfg.teams[w.offense].offense];
  const s = B.slots?.[a.id];
  return s ? F.slots[s] : posA(w, a.id);
}

function offBall(w: World, a: Agent, H: string | null) {
  const B = ob(w);
  const br = brain(w, a);
  a.nextThink = w.t + 0.25 + br.react * 0.6;
  const me = posA(w, a.id);
  const ball = H ? posA(w, H) : me;
  let spot = slotPos(w, a);
  let why: Why = { key: 'space', vars: { slot: B.slots?.[a.id] ?? '' } };
  let gait: Task['gait'] = dist(me, spot) > 3 ? 'run' : 'jog';
  let face: Task['face'] = 'ball';

  // The handler is in my slot: fill the empty one.
  if (H && dist(ball, spot) < 2.4) {
    const F = FORMATIONS[w.cfg.teams[w.offense].offense];
    const taken = new Set(Object.entries(B.slots ?? {}).filter(([id]) => id !== a.id).map(([, s]) => s));
    const empty = Object.keys(F.slots).filter((s) => !taken.has(s) && dist(F.slots[s], ball) > 3);
    if (empty.length) {
      empty.sort((x, y) => dist(F.slots[x], me) - dist(F.slots[y], me));
      B.slots![a.id] = empty[0];
      spot = F.slots[empty[0]];
      why = { key: 'fill', vars: { slot: empty[0] } };
    }
  }

  // Drive reactions: drift, lift, dunker, fill behind.
  const dr = B.drive;
  if (dr && H === dr.id) {
    const ds = Math.sign(ball.x) || 1;
    const mySide = Math.sign(me.x) || 1;
    const inCorner = Math.abs(me.x) > 5.8 && me.z < 3.6;
    const inside = distToRim(me) < 3.4;
    const big = a.def.pos === 'C' || a.def.pos === 'PF';
    if (inside || (big && distToRim(me) < 5)) {
      spot = { x: -ds * 2.6, z: 1.3 };
      why = { key: 'dunker', vars: { driver: short(w, dr.id) } };
    } else if (inCorner && mySide === ds) {
      if (dr.side === 'baseline') {
        spot = { x: ds * 5.3, z: 4.9 };
        why = { key: 'lift', vars: { driver: short(w, dr.id) } };
      } else why = { key: 'stay-corner', vars: { driver: short(w, dr.id) } };
    } else if (!inCorner && mySide === ds && Math.abs(me.x) > 3.5) {
      spot = dr.side === 'middle' ? { x: ds * 6.6, z: 1.6 } : { x: ds * 3.0, z: 8.4 };
      why = { key: dr.side === 'middle' ? 'drift' : 'lift', vars: { driver: short(w, dr.id) } };
    } else if (Math.abs(me.x) < 3.2 && me.z > 6.5) {
      spot = { x: -ds * 3.2, z: 8.2 };
      why = { key: 'fill-behind', vars: { driver: short(w, dr.id) } };
    } else if (mySide !== ds && inCorner) {
      why = { key: 'weak-corner', vars: { driver: short(w, dr.id) } };
    } else if (mySide !== ds) {
      spot = { x: -ds * 5.0, z: 5.4 };
      why = { key: 'weak-lift', vars: { driver: short(w, dr.id) } };
    }
    gait = 'run';
  } else if (H && br.cuts && w.t > a.cutUntil && (w.phase === 'attack' || w.phase === 'action')) {
    // Cuts: punish denial and ball-watching.
    const myD = w.agents.filter((d) => d.side !== a.side).sort((x, y) => dist(posA(w, x.id), me) - dist(posA(w, y.id), me))[0];
    const dp = posA(w, myD.id);
    const denying = dist(dp, me) < 1.5 && dot(sub(dp, me), norm(sub(ball, me))) > 0.5 && dist(me, ball) < 7.5 && distToRim(me) > 5;
    const ballWatching = dist(dp, me) > 3.4 && distToRim(me) > 4.5;
    if (denying && w.rand() < 0.5) {
      spot = toward(RIM, me, 0.9);
      why = { key: 'backdoor', vars: { man: short(w, myD.id) } };
      gait = 'sprint';
      a.cutUntil = w.t + 4;
      callout(w, a.id, { en: 'Backdoor', fr: 'Backdoor' }, 'off');
    } else if (ballWatching && w.rand() < 0.25) {
      spot = toward(RIM, me, 1.3);
      why = { key: 'basket-cut', vars: { man: short(w, myD.id) } };
      gait = 'sprint';
      a.cutUntil = w.t + 4;
    }
  }
  // Just cut and the ball didn't come: clear out to the weak corner.
  if (a.task.kind === 'backdoor' || a.task.kind === 'basket-cut') {
    if (distToRim(me) < 1.8) {
      spot = { x: -(Math.sign(ball.x) || 1) * 6.6, z: 1.3 };
      why = { key: 'clear', vars: {} };
      gait = 'run';
    } else if (w.t < a.cutUntil - 2) {
      return;
    }
  }
  // Just passed: give-and-go or relocate.
  if (B.lastPasser === a.id && w.t - (B.lastPassT ?? 0) < 0.6 && a.task.kind !== 'give-go') {
    if (br.cuts && w.rand() < 0.22 && distToRim(me) > 5) {
      spot = toward(RIM, me, 1.0);
      why = { key: 'give-go' };
      gait = 'sprint';
      a.cutUntil = w.t + 3;
    }
  }
  // Discipline: lower levels drift toward the ball.
  if (why.key === 'space') spot = lerp2(spot, ball, (1 - br.spacing) * 0.3);
  // Shooter's defender left him: slide into the passer's window.
  const sp = spaceAt(w, a.id);
  if (why.key === 'space' && sp.space > 3.5 && isThree(me) && H) {
    const toBall = norm(sub(ball, me));
    spot = add(me, perp(toBall), (dot(perp(toBall), sub(RIM, me)) > 0 ? -1 : 1) * 0.8 * brain(w, a).spacing);
    why = { key: 'relocate', vars: {} };
  }
  go(w, a, spot, face, why, gait);
}

/* ---------------- running actions ---------------- */

function stepAction(w: World, r: Recorder, act: ActionState) {
  const B = ob(w);
  const H = holder(w);
  const el = w.t - act.ts;
  const total = w.t - act.t0;
  B.busy = {};
  const busy = (id: string) => (B.busy![id] = true);
  // The ball left the action, or it took too long: flow.
  if (!H || total > 9 || w.shotClock < 6) return endAction(w);
  const side = act.side;
  switch (act.id) {
    case 'highPnR':
    case 'sidePnR':
    case 'pop':
    case 'slip':
    case 'spain': {
      const Sid = act.roles.S;
      const sc = w.byId[Sid];
      if (H !== act.H && act.stage < 2) return endAction(w);
      const hp = posA(w, act.H);
      const sp = posA(w, Sid);
      const odp = defenderOf(w, act.H);
      if (act.stage === 0) {
        // Handler gets to his spot; screener sprints to the defender and sets on his side.
        const startSpot = act.id === 'sidePnR' ? S(-side * 5.0, 6.6) : S(-side * 0.6, 8.8);
        busy(act.H);
        go(w, w.byId[act.H], startSpot, 'rim', { key: 'setup-screen', vars: { screener: short(w, Sid) } }, 'jog');
        startDribble(w);
        if (odp) {
          const toward_ = norm(sub(hp, RIM));
          const screenAt = add(add(odp, { x: side, z: 0 }, 0.62), toward_, 0.15);
          act.data.at = screenAt;
          busy(Sid);
          go(w, sc, screenAt, 'ball', { key: 'screen', vars: { for: short(w, act.H) } }, 'run', 'screen');
          if (dist(sp, screenAt) < 0.45 && len(sc.vel) < 0.8) {
            act.stage = act.id === 'slip' ? 2 : 1;
            act.ts = w.t;
            callout(w, Sid, act.id === 'slip' ? { en: 'Slip', fr: 'Slip' } : { en: 'Screen', fr: 'Écran' }, 'off');
          }
        }
        if (el > 4) return endAction(w);
        return;
      }
      if (act.stage === 1) {
        // Off the screen, shoulder to shoulder, downhill.
        busy(act.H);
        busy(Sid);
        go(w, sc, sp, 'ball', { key: 'screen', vars: { for: short(w, act.H) } }, 'walk', 'screen');
        const away = norm(sub(sp, RIM));
        const q = add(add(sp, away, 0.7), { x: side, z: 0 }, 0.35);
        const e = add(add(sp, { x: side, z: 0 }, 2.0), away, -0.9);
        const passed = (hp.x - sp.x) * side > 0.45;
        go(w, w.byId[act.H], passed ? e : q, 'move', { key: 'use-screen', vars: { screener: short(w, Sid) } }, 'run');
        startDribble(w);
        if (passed || el > 2.2) {
          act.stage = 2;
          act.ts = w.t;
          act.data.exit = e;
        }
        return;
      }
      // Stage 2: the screener goes, the handler reads.
      const away = norm(sub(sp, RIM));
      let to: Vec2;
      let key: string;
      if (act.id === 'pop') {
        to = add(RIM, norm(add(sub(act.data.at as Vec2, RIM), { x: -side, z: 0 }, 1.5)), 7.1);
        key = 'pop';
      } else {
        to = { x: clamp(side * 0.7, -1.2, 1.2), z: 1.9 };
        key = act.id === 'slip' ? 'slip' : 'roll';
      }
      if (H === act.H) {
        busy(Sid);
        go(w, sc, to, 'ball', { key, vars: { handler: short(w, act.H) } }, key === 'pop' ? 'jog' : 'sprint');
        // Spain: the shooter back-screens the big who is dropping, then pops.
        if (act.id === 'spain' && act.roles.B) {
          const bId = act.roles.B;
          const big = defenderOf(w, Sid);
          busy(bId);
          if (el < 1.4 && big) go(w, w.byId[bId], toward(big, RIM, 0.55), 'ball', { key: 'spain-screen', vars: { man: short(w, Sid) } }, 'run', 'screen');
          else go(w, w.byId[bId], S(-side * 1.0, 8.4), 'ball', { key: 'spain-pop' }, 'run');
        }
        if (el > 2.6) return endAction(w);
        // The handler decides, with the roll/pop in mind.
        const hA = w.byId[act.H];
        if (w.t >= hA.nextThink) {
          const opts = handlerOptions(w, hA, { [`pass-${Sid}`]: 0.1, hold: -0.15 });
          const pick = choose(w, hA, opts);
          if (pick.kind === 'hold') {
            busy(act.H);
            go(w, hA, toward(act.data.exit as Vec2, RIM, 0.6), 'rim', { key: 'read-pnr', vars: { screener: short(w, Sid) } }, 'jog');
            hA.nextThink = w.t + 0.2;
          } else {
            hA.nextThink = w.t + 0.25;
            if (pick.kind === 'drive') ob(w).drive = { id: act.H, t0: w.t, side: 'middle', from: hp };
            execute(w, r, hA, pick, opts);
          }
        } else busy(act.H);
        void away;
      } else return endAction(w);
      return;
    }
    case 'dho': {
      const R = act.roles.R;
      const ra = w.byId[R];
      const hp = posA(w, act.H);
      const rp = posA(w, R);
      if (act.stage === 0) {
        if (H !== act.H) return endAction(w);
        const meet = S(side * 4.3, 7.4);
        busy(act.H);
        busy(R);
        startDribble(w);
        go(w, w.byId[act.H], meet, 'ball', { key: 'dho-give', vars: { to: short(w, R) } }, 'jog');
        // V-cut: sell the baseline, then come to the ball.
        const vcut = el < 0.8 ? S(side * 6.0, 3.6) : add(meet, { x: side, z: -0.3 }, 0.8);
        go(w, ra, vcut, 'ball', { key: el < 0.8 ? 'v-cut' : 'dho-take', vars: { from: short(w, act.H) } }, 'run');
        if (dist(hp, rp) < 1.15 && el > 0.8) {
          // Handoff.
          startPass(w, r, act.H, R, 'pocket');
          act.stage = 1;
          act.ts = w.t;
          callout(w, act.H, { en: 'Handoff', fr: 'Handoff' }, 'off');
        }
        if (el > 4) return endAction(w);
        return;
      }
      // Giver screens then rolls; receiver attacks downhill.
      busy(act.H);
      if (el < 0.6) go(w, w.byId[act.H], hp, 'ball', { key: 'screen', vars: { for: short(w, R) } }, 'walk', 'screen');
      else go(w, w.byId[act.H], S(side * 0.6, 2.0), 'ball', { key: 'roll', vars: { handler: short(w, R) } }, 'sprint');
      if (el > 2.6) return endAction(w);
      return;
    }
    case 'pindown':
    case 'stagger':
    case 'flare':
    case 'backscreen': {
      const C = act.roles.C;
      const Sc = act.roles.S;
      const ca = w.byId[C];
      const sa = w.byId[Sc];
      const cd = defenderOf(w, C);
      if (H === C) return endAction(w); // he caught it: read from there
      if (H !== act.H) return endAction(w);
      busy(C);
      busy(Sc);
      if (act.id === 'stagger' && act.roles.S2) busy(act.roles.S2);
      const cp = posA(w, C);
      if (act.stage === 0) {
        // Positions: cutter low (pin-down, stagger), or high (flare, back screen).
        const start = act.id === 'pindown' || act.id === 'stagger' ? S(side * 2.8, 1.7) : act.id === 'flare' ? S(-side * 1.2, 8.4) : S(side * 4.6, 6.8);
        go(w, ca, start, 'ball', { key: 'setup-cut' }, 'jog');
        const screenAt = cd ? add(cd, norm(sub(act.id === 'backscreen' ? RIM : act.id === 'flare' ? S(-side * 6, 6) : S(side * 5.6, 6.2), cd)), 0.65) : start;
        act.data.at = screenAt;
        go(w, sa, screenAt, 'ball', { key: 'screen', vars: { for: short(w, C) } }, 'run', 'screen');
        if (act.id === 'stagger' && act.roles.S2) go(w, w.byId[act.roles.S2], lerp2(screenAt, S(side * 4.8, 4.8), 0.8), 'ball', { key: 'screen', vars: { for: short(w, C) } }, 'run', 'screen');
        if ((dist(cp, start) < 0.8 && dist(posA(w, Sc), screenAt) < 0.8) || el > 3.2) {
          act.stage = 1;
          act.ts = w.t;
        }
        return;
      }
      // Use it: a jab, then off the screener's shoulder to the spot.
      const dest = act.id === 'pindown' || act.id === 'stagger' ? S(side * 5.6, 6.2) : act.id === 'flare' ? S(-side * 5.8, 5.4) : S(side * 0.8, 1.9);
      const kind = act.id === 'flare' ? 'flare' : act.id === 'backscreen' ? 'ucla-cut' : el < 0.35 ? 'v-cut' : 'curl';
      go(w, sa, posA(w, Sc), 'ball', { key: 'screen', vars: { for: short(w, C) } }, 'walk', 'screen');
      go(w, ca, el < 0.35 ? toward(cp, RIM, 0.6) : dest, 'ball', { key: kind, vars: { screener: short(w, Sc) } }, el < 0.35 ? 'jog' : 'sprint');
      if (el > 1.1) {
        // Screener slips to the rim/block after the cutter clears.
        go(w, sa, S(side * 2.1, 2.0), 'ball', { key: 'seal' }, 'run', 'post');
      }
      if (el > 3) return endAction(w);
      return;
    }
    case 'post': {
      const P = act.roles.P;
      const pa = w.byId[P];
      if (H === P) return endAction(w);
      if (H !== act.H) return endAction(w);
      busy(P);
      const block = S(side * 2.0, 2.1);
      go(w, pa, block, 'ball', { key: 'post-seal' }, 'run', 'post');
      // Entry from the wing.
      busy(act.H);
      go(w, w.byId[act.H], S(side * 5.3, 5.8), 'ball', { key: 'post-entry', vars: { to: short(w, P) } }, 'jog');
      startDribble(w);
      const hA = w.byId[act.H];
      if (dist(posA(w, act.H), S(side * 5.3, 5.8)) < 1.2 && dist(posA(w, P), block) < 0.8 && w.t >= hA.nextThink && el > 1.2) {
        const { risk } = passRisk(w, act.H, P, 'bounce');
        if (risk < 0.35) startPass(w, r, act.H, P, 'bounce');
        hA.nextThink = w.t + 0.4;
      }
      if (el > 4.5) return endAction(w);
      return;
    }
    case 'giveGo': {
      const R = act.roles.R;
      if (act.stage === 0) {
        if (H !== act.H) return endAction(w);
        const hA = w.byId[act.H];
        if (w.t >= hA.nextThink) {
          startPass(w, r, act.H, R, 'chest');
          act.stage = 1;
          act.ts = w.t;
        }
        return;
      }
      busy(act.H);
      go(w, w.byId[act.H], S(side * 0.6, 1.9), 'ball', { key: 'give-go' }, 'sprint');
      if (H === R && w.t >= w.byId[R].nextThink && el > 0.7) {
        const { risk } = passRisk(w, R, act.H, 'bounce');
        if (risk < 0.3 && spaceAt(w, act.H).space > 1.2) startPass(w, r, R, act.H, 'bounce');
        return endAction(w);
      }
      if (el > 2.4) return endAction(w);
      return;
    }
    case 'iso': {
      if (H !== act.H) return endAction(w);
      // Clear out: everyone to the weak side; the handler goes one-on-one.
      for (const o of w.agents) {
        if (o.side !== w.offense || o.id === act.H) continue;
        busy(o.id);
        const ws = -side;
        const spots = [S(ws * 6.7, 1.2), S(ws * 5.3, 6.0), S(ws * 2.6, 1.4), S(side * 6.7, 1.2)];
        const i = w.agents.filter((x) => x.side === w.offense && x.id !== act.H).indexOf(o);
        go(w, o, spots[i] ?? spots[0], 'ball', { key: 'iso-clear', vars: { for: short(w, act.H) } }, 'jog');
      }
      if (el > 1.4) return endAction(w);
      return;
    }
    case 'cornerDrive':
    case 'wingDrive':
    case 'topDrive':
    case 'baselineDrive': {
      // Straight into the attack: beat the man, the defense has to rotate.
      const hA = w.byId[act.H];
      if (H !== act.H) return endAction(w);
      const want = w.cfg.driveTo ?? (act.id === 'baselineDrive' ? 'baseline' : act.id === 'cornerDrive' ? 'baseline' : 'middle');
      const hp = posA(w, act.H);
      const sideHere = Math.sign(hp.x) || 1;
      const s: DriveKind = Math.abs(hp.x) > 1.6 ? want : sideHere > 0 ? 'right' : 'left';
      const opts = handlerOptions(w, hA);
      // A hard first step: his man is a beat late.
      (w.board[w.offense] as { burst?: { id: string; until: number } }).burst = { id: act.H, until: w.t + 0.45 };
      execute(w, r, hA, { kind: 'drive', side: s, ev: 2, why: { key: 'first-step', vars: { side: s, dir: want } } }, opts);
      return endAction(w);
    }
    default:
      return endAction(w);
  }
}

function defenderOf(w: World, offId: string): Vec2 | null {
  let best: Vec2 | null = null;
  let bd = 4;
  const p = posA(w, offId);
  for (const d of w.agents) {
    if (d.side === w.offense) continue;
    const dp = posA(w, d.id);
    const dd = dist(dp, p);
    if (dd < bd) {
      bd = dd;
      best = dp;
    }
  }
  return best;
}

/* ---------------- transition ---------------- */

function advance(w: World, r: Recorder, offs: Agent[], H: string | null) {
  const B = ob(w);
  if (!H) return;
  const hp = posA(w, H);
  const pg = offs.find((a) => a.def.pos === 'PG') ?? offs[0];
  const rebSide = Math.sign(hp.x) || 1;
  // Outlet: a big rebounder finds the point guard.
  const needsOutlet = H !== pg.id && (w.byId[H].def.pos === 'C' || w.byId[H].def.pos === 'PF' || w.byId[H].def.attrs.handle < 62);
  if (needsOutlet && hp.z > 18 && w.t - (B.started ?? w.t) < 2.6) {
    const outlet = S(rebSide * 5.4, Math.min(24, hp.z - 2));
    go(w, pg, outlet, 'ball', { key: 'outlet-get' }, 'sprint');
    const ha = w.byId[H];
    if (w.t >= ha.nextThink && dist(posA(w, pg.id), outlet) < 2.5) {
      setTask(w, ha, { kind: 'outlet', to: hp, gait: 'walk', face: posA(w, pg.id) }, { key: 'outlet', vars: { to: short(w, pg.id) } });
      startPass(w, r, H, pg.id, 'chest');
      ha.nextThink = w.t + 0.5;
    } else go(w, ha, hp, 'ball', { key: 'outlet-look', vars: { to: short(w, pg.id) } }, 'walk');
  } else if (pressBreak(w, r, offs, H)) {
    return;
  } else {
    // Push it up the floor.
    const ha = w.byId[H];
    startDribble(w);
    const target = S(clamp(hp.x * 0.5, -3, 3), 8.6);
    const br = countBreak(w, H);
    B.breakBr = br;
    if (w.t >= ha.nextThink) {
      ha.nextThink = w.t + 0.25;
      // Pitch ahead: a runner far in front with nobody between him and the rim gets the ball now.
      if (hp.z > 10.5 && hp.z < 24 && br.back.length <= 3) {
        let best: { o: Agent; v: number; far: boolean } | null = null;
        for (const o of offs) {
          if (o.id === H) continue;
          const op = posA(w, o.id);
          if (op.z > hp.z - 5 || dist(op, hp) > 15) continue;
          const cover = w.agents.filter((d) => d.side !== w.offense && posA(w, d.id).z < op.z + 0.8 && dist(posA(w, d.id), op) < 3.2).length;
          if (cover) continue;
          const far = dist(op, hp) > 9;
          const { risk } = passRisk(w, H, o.id, far ? 'lob' : 'chest');
          if (risk > 0.14) continue;
          const v = hp.z - op.z - risk * 20;
          if (!best || v > best.v) best = { o, v, far };
        }
        if (best && w.rand() < 0.5 + ha.def.attrs.passing / 250) {
          callout(w, H, { en: 'Ahead!', fr: 'Devant !' }, 'off');
          setTask(w, ha, { kind: 'pitch', to: hp, gait: 'run', face: posA(w, best.o.id) }, { key: 'tr-pitch-ahead', vars: { to: short(w, best.o.id) } });
          startPass(w, r, H, best.o.id, best.far ? 'lob' : 'chest');
          return;
        }
      }
      // The read: count who is back. More of us than of them is an advantage to play now.
      const nearDef = Math.min(99, ...br.back.map((d) => dist(posA(w, d), hp)));
      if (br.label && hp.z < 13.5 && (br.back.length === 0 || nearDef < 3.6 || hp.z < 8.6)) {
        if (B.breakSaid !== br.label) {
          B.breakSaid = br.label;
          const [n, m] = br.label.split('-on-');
          say(w, { en: `Fast break: ${n} against ${m}.`, fr: `Contre-attaque : ${n} contre ${m}.` }, 'off');
        }
        const opts = handlerOptions(w, ha, { drive: 0.12 });
        const E = exploreOf(w);
        let pick: Opt | null = null;
        if (E && (E.on || E.perfect)) {
          const key = `${H}@break${(B.started ?? 0).toFixed(2)}`;
          if (!E.asked[key] || E.forced?.key === key) {
            const [n, m] = br.label.split('-on-');
            const read: Bi =
              m === '0'
                ? { en: 'Nobody is back. What do you do?', fr: 'Personne n’est replié. Que faites-vous ?' }
                : { en: `${n} against ${m}: you have more players than they have back. Where is the advantage?`, fr: `${n} contre ${m} : vous êtes plus nombreux que les défenseurs repliés. Où est l’avantage ?` };
            const c = decide(w, H, read, toChoices(w, H, opts as RawOpt[]), key);
            if (!c) {
              if (waiting(w)) setTask(w, ha, { kind: 'read', to: hp, gait: 'walk', face: 'rim' }, { key: 'read-catch' });
              return;
            }
            E.asked[key] = true;
            pick = opts.find((o) => o.kind === c.kind && o.to === c.to && o.side === c.side) ?? opts[0];
          }
        }
        pick = pick ?? choose(w, ha, opts);
        if (pick.kind !== 'hold') {
          const key = pick.kind === 'drive' ? 'attack-advantage' : pick.kind === 'pass' ? 'tr-advantage-pass' : pick.why.key;
          execute(w, r, ha, { ...pick, why: { ...pick.why, key, vars: { ...pick.why.vars, count: br.label } } }, opts);
          w.phase = 'attack';
          B.breakUntil = w.t + 2.6;
          assignSlots(w);
          return;
        }
        if (E?.on) {
          // He chose to pull it out: set the offense.
          setTask(w, ha, { kind: 'pull', to: hp, gait: 'jog', face: 'rim' }, { key: 'tr-pull-out' });
          w.phase = 'set';
          B.setAt = w.t;
          assignSlots(w);
          return;
        }
      }
      // With numbers he runs flat out; otherwise he brings it up under control.
      go(w, ha, br.label ? S(clamp(hp.x * 0.5, -3, 3), 6.5) : target, 'move', { key: 'push' }, br.label ? 'sprint' : 'run');
    }
    // Drag screen: the trailing big screens for the ball as it crosses half court.
    {
      const act = w.cfg.teams[w.offense].action;
      const big = w.byId[H].def.pos === 'C' || w.byId[H].def.pos === 'PF';
      if ((act === 'drag' || act === 'doubleDrag') && !big && hp.z < 11.5 && !playOf(w) && startPlay(w, 'ballscreen', act, H)) {
        B.actionsRun = (B.actionsRun ?? 0) + 1;
        w.phase = 'action';
        return;
      }
    }
    // Into the half-court offense once the defense is back.
    const defBack = w.agents.filter((d) => d.side !== w.offense && posA(w, d.id).z < hp.z + 1).length;
    if ((hp.z < 10.5 && defBack >= 4) || w.t - (B.started ?? w.t) > 7) {
      w.phase = 'set';
      const act = w.cfg.teams[w.offense].action;
      // A drag screen is set in the flow of the break: no waiting for everyone to be in place.
      B.setAt = act === 'drag' || act === 'doubleDrag' ? w.t - 3 : w.t;
      assignSlots(w);
    }
  }
  // Lanes: wings wide to the corners, the big runs the rim, the trailer to the top.
  // Against a zone press in the backcourt the press-break spots replace the lanes.
  {
    const sys = w.cfg.teams[w.offense === 'A' ? 'B' : 'A'].defense;
    if ((sys === 'press221' || sys === 'press1211') && (hp.z >= 13.4 || B.pbHold !== undefined) && !(H !== pg.id && hp.z > 18 && w.t - (B.started ?? w.t) < 2.6)) return;
  }
  // The five corridors: ball in the middle, two wide, one to the rim, one trailing.
  if (!B.lanes || B.lanesFor !== H) {
    B.lanes = corridors(w, H);
    B.lanesFor = H;
  }
  const br = B.breakBr ?? countBreak(w, H);
  for (const o of offs) {
    if (o.id === H || (needsOutlet && o.id === pg.id && hp.z > 18)) continue;
    if (w.ball.mode === 'pass' && w.ball.to === o.id) continue;
    const c = B.lanes[o.id];
    if (!c) continue;
    const sp = corridorSpot(w, H, o.id, c, br);
    go(w, o, sp.to, 'ball', { key: sp.key, vars: { side: c === 'wide-left' ? 'left' : 'right', man: short(w, H) } }, sp.sprint ? 'sprint' : 'run');
  }
}

/* ---------------- breaking a zone press ---------------- */

/** Caught by two defenders in the backcourt: pick the ball up, find the outlet (middle, sideline, reverse, deep). */
function pressBreak(w: World, r: Recorder, offs: Agent[], H: string): boolean {
  const B = ob(w);
  const sys = w.cfg.teams[w.offense === 'A' ? 'B' : 'A'].defense;
  const hp = posA(w, H);
  if (sys !== 'press221' && sys !== 'press1211') return false;
  // Once he has picked the ball up he cannot dribble again: the hold only ends with a pass.
  if (hp.z < 13.4 && B.pbHold === undefined) return false;
  const ha = w.byId[H];
  const bs = Math.sign(hp.x) || 1;
  // Outlets: one in the middle, one up the sideline, one behind the ball, two deep.
  const others = offs.filter((o) => o.id !== H);
  const bigs = others.filter((o) => o.def.pos === 'C' || o.def.pos === 'PF').sort((a, b) => posA(w, b.id).z - posA(w, a.id).z);
  const smalls = others.filter((o) => !bigs.includes(o));
  const mid = S(-bs * 0.6, Math.max(11.5, hp.z - 4.6));
  smalls.sort((a, b) => dist(posA(w, a.id), mid) - dist(posA(w, b.id), mid));
  const spots: [Agent | undefined, Vec2, string][] = [
    [smalls[0], mid, 'pb-middle'],
    [smalls[1], S(bs * 6.3, Math.max(9, hp.z - 7.5)), 'pb-sideline'],
    [bigs[0], S(-bs * 3.6, Math.min(26.6, hp.z + 1.4)), 'pb-reverse'],
    [bigs[1], S(-bs * 5.2, Math.min(12, hp.z - 9)), 'pb-deep'],
    [smalls[2], S(bs * 6.4, 8), 'pb-deep'],
  ];
  for (const [o, to, key] of spots) if (o) go(w, o, to, 'ball', { key, vars: { man: short(w, H) } }, dist(posA(w, o.id), to) > 2.5 ? 'sprint' : 'run');
  const near = w.agents.filter((d) => d.side !== w.offense && dist(posA(w, d.id), hp) < 2.2).length;
  if (near < 2 && B.pbHold === undefined) return false;
  if (B.pbHold === undefined) {
    B.pbHold = w.t;
    ha.nextThink = w.t + 0.45 + w.rand() * 0.35;
    callout(w, H, { en: 'Help!', fr: 'Aide !' }, 'off');
  }
  if (w.ball.mode === 'held') w.ball.dribbling = false;
  go(w, ha, hp, 'ball', { key: 'pb-pickup' }, 'walk');
  if (w.t < ha.nextThink) return true;
  ha.nextThink = w.t + 0.2;
  let best: { o: Agent; v: number; risk: number; kind: 'chest' | 'lob' } | null = null;
  for (const o of others) {
    const op = posA(w, o.id);
    const far = dist(op, hp) > 9;
    if (dist(op, hp) > 15 && w.t - B.pbHold < 2.2) continue;
    const kind = far ? 'lob' : 'chest';
    const { risk } = passRisk(w, H, o.id, kind);
    const open = Math.min(3, ...w.agents.filter((d) => d.side !== w.offense).map((d) => dist(posA(w, d.id), op)));
    const v = Math.min(8, hp.z - op.z) * 0.02 + open * 0.06 - risk * 1.3 - (far ? 0.3 : 0) + (w.rand() - 0.5) * (0.3 - ha.def.attrs.iq / 100 * 0.25);
    if (!best || v > best.v) best = { o, v, risk, kind };
  }
  const held = w.t - B.pbHold;
  if (!best || (best.risk > 0.28 && held < 2.2)) return true;
  setTask(w, ha, { kind: 'outlet', to: hp, gait: 'walk', face: posA(w, best.o.id) }, { key: 'pb-pass', vars: { to: short(w, best.o.id) } });
  startPass(w, r, H, best.o.id, best.kind);
  B.pbHold = undefined;
  return true;
}

/* ---------------- inbound after a make ---------------- */

function inbound(w: World, r: Recorder, offs: Agent[]) {
  const B = ob(w);
  const big = [...offs].sort((a, b) => b.def.heightCm - a.def.heightCm)[0];
  const pg = offs.find((a) => a.def.pos === 'PG') ?? offs[0];
  B.inbounder = B.inbounder ?? big.id;
  const ib = w.byId[B.inbounder];
  const ballSpot = S(0.3, 27.0);
  const out = S(1.0, 28.35);
  const receive = S(-2.6, 24.6);
  const pressed = ['press', 'press221', 'press1211'].includes(w.cfg.teams[w.offense === 'A' ? 'B' : 'A'].defense);
  B.inboundStep = B.inboundStep ?? 0;
  if (B.inboundStep === 0) {
    go(w, ib, ballSpot, 'ball', { key: 'inbound-get' }, 'run');
    if (dist(posA(w, ib.id), ballSpot) < 0.6) {
      pickUp(w, r, ib.id);
      B.inboundStep = 1;
    }
  } else if (B.inboundStep === 1) {
    go(w, ib, out, 'ball', { key: 'inbound' }, 'walk');
    if (dist(posA(w, ib.id), out) < 0.4 && dist(posA(w, pg.id), receive) < 1.6 && w.t >= ib.nextThink) {
      setTask(w, ib, { kind: 'inbound', to: out, gait: 'walk', face: posA(w, pg.id) }, { key: 'inbound', vars: { to: short(w, pg.id) } });
      startPass(w, r, ib.id, pg.id, 'chest');
      B.inboundStep = 2;
    }
  } else if (holder(w) === pg.id) {
    w.phase = 'advance';
    B.started = w.t;
    B.transition = false;
  }
  // Against a press, the guards come back to help; otherwise everyone runs.
  for (const o of offs) {
    if (o.id === ib.id) continue;
    if (o.id === pg.id) {
      go(w, o, receive, 'ball', { key: 'inbound-receive' }, 'run');
      continue;
    }
    if (pressed && o.def.pos === 'SG') {
      go(w, o, S(3.2, 22.5), 'ball', { key: 'press-break' }, 'run');
      continue;
    }
    const F = FORMATIONS[w.cfg.teams[w.offense].offense];
    const slots = Object.values(F.slots);
    const i = offs.indexOf(o) % slots.length;
    go(w, o, pressed ? S(slots[i].x, 15.5) : slots[i], 'ball', { key: pressed ? 'press-break' : 'run-floor' }, 'run');
  }
}

/* ---------------- crashing and balance ---------------- */

function glass(w: World, a: Agent) {
  const me = posA(w, a.id);
  const b = w.ball;
  const big = a.def.pos === 'C' || a.def.pos === 'PF';
  const shooter = b.mode === 'shot' ? b.shooter : ob(w).shotBy;
  if (b.mode === 'loose' && b.landT - w.t < 0.5) return go(w, a, b.land, 'ball', { key: 'chase-board' }, 'sprint');
  // Balance: the point guard and the deepest perimeter player get back.
  const offs = w.agents.filter((o) => o.side === w.offense && o.def.pos !== 'C' && o.def.pos !== 'PF');
  const back = [...offs].sort((x, y) => posA(w, y.id).z - posA(w, x.id).z).slice(0, 1).map((x) => x.id);
  const pg = offs.find((o) => o.def.pos === 'PG');
  if (pg && !back.includes(pg.id)) back.push(pg.id);
  if (back.includes(a.id) && a.id !== shooter) return go(w, a, S(me.x * 0.3, 13), 'ball', { key: 'get-back' }, 'run');
  if (big || distToRim(me) < 4) {
    const side = me.x >= 0 ? 1 : -1;
    return go(w, a, S(side * 1.6, 1.9), 'ball', { key: 'crash' }, 'sprint');
  }
  go(w, a, me, 'ball', { key: 'watch-shot' }, 'walk');
}

/* ---------------- helpers ---------------- */

const short = (w: World, id: string) => `#${w.byId[id].def.number} ${nameOf(w, id)}`;

function go(w: World, a: Agent, to: Vec2, face: Task['face'], why: Why, gait: Task['gait'], pose?: Task['pose']) {
  setTask(w, a, { kind: why.key, to: { x: clamp(to.x, -7.3, 7.3), z: clamp(to.z, 0.3, 28.3) }, gait, face, pose }, why);
}
