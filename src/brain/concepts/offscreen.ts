/**
 * Off-ball screens and the plays built on them: pin-down, flare, back screen, UCLA cut,
 * stagger, zipper, Iverson, floppy, elevator, hammer and Chicago (pin-down into a handoff).
 *
 * How they are played:
 *
 * 1. SET UP. The passer holds the ball where he can see the cut. The screener(s) go to
 *    their spots and set still. The cutter walks his defender in, away from where he wants
 *    to go, so the defender is on the screener's body when he leaves.
 *
 * 2. RUN. The cutter comes off the screen shoulder to shoulder and reads his own defender:
 *      he trails behind me        → curl around the screen toward the rim;
 *      he goes under / cheats     → fade away from him for the open shot;
 *      he is caught on the screen → straight to the spot, catch and shoot;
 *      he stands on top of me     → back door, behind him;
 *      they switch                → straight cut, and the screener slips or seals.
 *    The screener does the opposite of the cutter: the cutter curls, he pops; the cutter
 *    fades or goes straight, he dives.
 *    Defense: the cutter's man locks and trails a shooter and shoots the gap on a
 *    non-shooter; the screener's man bumps the curl, then recovers.
 *
 * 3. READ. The passer chooses: the cutter, the screener, or keep it.
 */
import { clamp, dist, distToRim } from '@/engine/court';
import type { Bi, Vec2 } from '@/engine/types';
import { RIM, add, brain, holder, norm, posA, say, sub, toward, type World } from '@/sim/core';
import { makeProb, shotPts, startDribble } from '@/sim/game';
import { execute, handlerOptions } from '@/sim/offense';
import { decide, toChoices, type RawOpt } from '../decide';
import { register, type Choice, type Ctx, type Intent } from '../play';

const V = (x: number, z: number): Vec2 => ({ x, z });
const name = (w: World, id: string) => `#${w.byId[id].def.number} ${w.byId[id].def.name.split(' ').slice(-1)[0]}`;
const defSide = (w: World) => (w.offense === 'A' ? 'B' : 'A');
const defBoard = (w: World) => w.board[defSide(w)] as { man?: Record<string, string>; mismatch?: { big: string; small: string } };
const I = (to: Vec2, why: Intent['why'], gait: Intent['gait'] = 'run', face: Intent['face'] = 'ball', pose?: Intent['pose']): Intent => ({ to, why, gait, face, pose });

type Exit = 'straight' | 'curl' | 'fade' | 'backdoor';
type Nav = 'trail' | 'gap' | 'stuck' | 'toplock' | 'switch';

interface Spec {
  name: Bi;
  /** Positions for the action on the right side (x mirrored for the left). */
  ball: Vec2;
  cutter: Vec2;
  screens: Vec2[];
  exits: Record<Exit, Vec2>;
  /** What the cutter does against each way of defending him. */
  read: Record<Nav, Exit>;
  /** The ball first goes to this spot's player (UCLA: the wing; Chicago: the big). */
  passFirst?: { to: 'wing' | 'big'; spot: Vec2 };
  /** UCLA: the man who passes is the one who cuts. */
  passerCuts?: boolean;
  /** Hammer: the passer drives the baseline on the other side before the pass. */
  drive?: Vec2;
  /** Elevator: the two screeners close together behind the cutter. */
  doors?: boolean;
  /** Chicago: the cutter takes a handoff from the big instead of a pass. */
  handoff?: boolean;
  call: Bi;
}

const DEFAULT_READ: Record<Nav, Exit> = { trail: 'curl', gap: 'fade', stuck: 'straight', toplock: 'backdoor', switch: 'straight' };

const SPECS: Record<string, Spec> = {
  pindown: {
    name: { en: 'Pin-down', fr: 'Pin-down' },
    ball: V(2.0, 8.9),
    cutter: V(6.6, 1.4),
    screens: [V(5.0, 3.4)],
    exits: { straight: V(5.7, 6.4), curl: V(2.6, 4.6), fade: V(6.7, 1.3), backdoor: V(1.1, 1.9) },
    read: DEFAULT_READ,
    call: { en: 'Pin-down', fr: 'Pin-down' },
  },
  flare: {
    name: { en: 'Flare screen', fr: 'Écran flare' },
    ball: V(-2.2, 8.9),
    cutter: V(1.6, 8.9),
    screens: [V(3.0, 8.0)],
    exits: { straight: V(5.9, 5.6), curl: V(1.8, 5.4), fade: V(6.6, 2.6), backdoor: V(1.0, 2.0) },
    // Defender over the top: the flare is open. Defender under: come back toward the rim.
    read: { trail: 'straight', gap: 'curl', stuck: 'straight', toplock: 'backdoor', switch: 'straight' },
    call: { en: 'Flare', fr: 'Flare' },
  },
  backscreen: {
    name: { en: 'Back screen', fr: 'Écran dans le dos' },
    ball: V(-2.0, 8.9),
    cutter: V(5.2, 6.6),
    screens: [V(3.5, 5.4)],
    exits: { straight: V(0.8, 1.9), curl: V(0.8, 1.9), fade: V(5.6, 7.2), backdoor: V(0.8, 1.9) },
    // Defender caught behind: to the rim. Defender sags under: pop back for the shot.
    read: { trail: 'straight', gap: 'fade', stuck: 'straight', toplock: 'straight', switch: 'straight' },
    call: { en: 'Back screen', fr: 'Écran dans le dos' },
  },
  ucla: {
    name: { en: 'UCLA cut', fr: 'Coupe UCLA' },
    ball: V(0, 9.1),
    cutter: V(0, 9.1),
    screens: [V(1.7, 6.0)],
    exits: { straight: V(0.9, 1.9), curl: V(0.9, 1.9), fade: V(-1.2, 8.6), backdoor: V(0.9, 1.9) },
    read: { trail: 'straight', gap: 'fade', stuck: 'straight', toplock: 'straight', switch: 'straight' },
    passFirst: { to: 'wing', spot: V(5.5, 6.4) },
    passerCuts: true,
    call: { en: 'UCLA', fr: 'UCLA' },
  },
  stagger: {
    name: { en: 'Stagger screens', fr: 'Écrans décalés' },
    ball: V(-1.6, 9.0),
    cutter: V(6.6, 1.4),
    screens: [V(5.2, 3.2), V(3.9, 5.7)],
    exits: { straight: V(2.6, 8.6), curl: V(1.4, 4.8), fade: V(6.45, 4.1), backdoor: V(1.1, 1.9) },
    read: DEFAULT_READ,
    call: { en: 'Stagger', fr: 'Stagger' },
  },
  zipper: {
    name: { en: 'Zipper cut', fr: 'Coupe zipper' },
    ball: V(5.6, 6.2),
    cutter: V(1.9, 2.4),
    screens: [V(1.9, 5.0)],
    exits: { straight: V(0.6, 8.8), curl: V(-0.8, 4.4), fade: V(3.3, 8.3), backdoor: V(0.9, 1.9) },
    read: DEFAULT_READ,
    call: { en: 'Zipper', fr: 'Zipper' },
  },
  iverson: {
    name: { en: 'Iverson cut', fr: 'Coupe Iverson' },
    ball: V(0, 9.3),
    cutter: V(-5.4, 6.2),
    screens: [V(-2.2, 6.1), V(2.2, 6.1)],
    exits: { straight: V(5.6, 6.4), curl: V(1.4, 3.6), fade: V(4.2, 8.2), backdoor: V(1.0, 1.9) },
    read: DEFAULT_READ,
    call: { en: 'Iverson', fr: 'Iverson' },
  },
  floppy: {
    name: { en: 'Floppy', fr: 'Floppy' },
    ball: V(0, 9.0),
    cutter: V(0.2, 2.2),
    screens: [V(2.9, 2.9)],
    exits: { straight: V(6.0, 5.5), curl: V(1.7, 4.9), fade: V(6.7, 1.3), backdoor: V(0.6, 1.8) },
    read: DEFAULT_READ,
    call: { en: 'Floppy', fr: 'Floppy' },
  },
  elevator: {
    name: { en: 'Elevator screen', fr: 'Écran ascenseur' },
    ball: V(5.5, 6.4),
    cutter: V(0, 2.1),
    screens: [V(-0.8, 6.5), V(0.8, 6.5)],
    exits: { straight: V(0, 8.8), curl: V(0, 8.8), fade: V(0, 8.8), backdoor: V(0, 8.8) },
    read: { trail: 'straight', gap: 'straight', stuck: 'straight', toplock: 'straight', switch: 'straight' },
    doors: true,
    call: { en: 'Elevator', fr: 'Ascenseur' },
  },
  hammer: {
    name: { en: 'Hammer', fr: 'Hammer' },
    ball: V(-5.4, 6.2),
    cutter: V(5.2, 6.4),
    screens: [V(5.7, 4.1)],
    exits: { straight: V(6.75, 1.2), curl: V(6.75, 1.2), fade: V(6.75, 1.2), backdoor: V(6.75, 1.2) },
    read: { trail: 'straight', gap: 'straight', stuck: 'straight', toplock: 'straight', switch: 'straight' },
    drive: V(-4.4, 1.5),
    call: { en: 'Hammer', fr: 'Hammer' },
  },
  dho: {
    name: { en: 'Dribble handoff', fr: 'Main à main' },
    ball: V(-1.6, 9.1),
    cutter: V(5.7, 6.3),
    screens: [],
    exits: { straight: V(2.5, 8.1), curl: V(2.5, 8.1), fade: V(2.5, 8.1), backdoor: V(1.2, 1.9) },
    read: { trail: 'straight', gap: 'straight', stuck: 'straight', toplock: 'backdoor', switch: 'straight' },
    passFirst: { to: 'big', spot: V(1.6, 8.3) },
    handoff: true,
    call: { en: 'Handoff', fr: 'Main à main' },
  },
  hornsFlare: {
    name: { en: 'Horns flare', fr: 'Horns flare' },
    ball: V(0, 9.3),
    cutter: V(0, 9.3),
    screens: [V(-1.9, 7.8)],
    exits: { straight: V(-5.8, 5.9), curl: V(-1.6, 5.2), fade: V(-6.5, 2.8), backdoor: V(-1.0, 2.0) },
    read: { trail: 'straight', gap: 'curl', stuck: 'straight', toplock: 'backdoor', switch: 'straight' },
    passFirst: { to: 'big', spot: V(2.2, 6.6) },
    passerCuts: true,
    call: { en: 'Flare', fr: 'Flare' },
  },
  chicago: {
    name: { en: 'Chicago action', fr: 'Action Chicago' },
    ball: V(-1.8, 9.0),
    cutter: V(6.6, 1.4),
    screens: [V(5.1, 3.5)],
    exits: { straight: V(2.6, 8.0), curl: V(2.6, 8.0), fade: V(2.6, 8.0), backdoor: V(1.1, 1.9) },
    read: { trail: 'straight', gap: 'straight', stuck: 'straight', toplock: 'backdoor', switch: 'straight' },
    passFirst: { to: 'big', spot: V(1.7, 8.2) },
    handoff: true,
    call: { en: 'Chicago', fr: 'Chicago' },
  },
};

export const OFFSCREEN_VARIANTS = Object.keys(SPECS);

const mir = (p: Vec2, s: number): Vec2 => ({ x: p.x * s, z: p.z });

/** The cutter's route for the way he is being defended. A defender trailing a full step behind gives up the straight catch-and-shoot. */
function exitOf(S: Spec, nav: Nav | undefined, loose: boolean): Exit {
  if (!nav) return 'straight';
  if (nav === 'trail' && loose && S.read.trail === 'curl') return 'straight';
  return S.read[nav];
}

register({
  id: 'offscreen',
  family: 'off-ball-screen',
  name: { en: 'Off-ball screens', fr: 'Écrans sans ballon' },
  variants: Object.fromEntries(Object.entries(SPECS).map(([k, v]) => [k, v.name])),
  spec: {
    summary: {
      en: 'A teammate screens for a player who does not have the ball. The cutter reads his own defender to choose his route, the screener does the opposite, and the passer finds whoever is open.',
      fr: 'Un coéquipier pose un écran pour un joueur sans ballon. Le coupeur lit son propre défenseur pour choisir sa course, le poseur fait l’inverse, et le passeur trouve celui qui est libre.',
    },
    roles: {
      PASSER: { en: 'Passer: holds the ball where he can see the cut and delivers on time.', fr: 'Passeur : garde le ballon là où il voit la coupe et sert au bon moment.' },
      CUT: { en: 'Cutter: walks his man in, comes off shoulder to shoulder, reads curl, fade, straight or back door.', fr: 'Coupeur : emmène son défenseur, sort épaule contre épaule, lit courbe, fade, tout droit ou backdoor.' },
      SCR: { en: 'Screener: sets still, then does the opposite of the cutter (pop or dive).', fr: 'Poseur : s’immobilise, puis fait l’inverse du coupeur (s’écarter ou plonger).' },
    },
    defenseRoles: {
      CD: { en: 'Cutter’s defender: lock and trail a shooter, shoot the gap on a non-shooter, or top-lock.', fr: 'Défenseur du coupeur : coller et suivre un tireur, couper sous l’écran sur un non-tireur, ou top lock.' },
      SD: { en: 'Screener’s defender: bumps the curl, then recovers to his man.', fr: 'Défenseur du poseur : freine la courbe, puis revient sur son joueur.' },
    },
    steps: [
      { id: 'setup', title: { en: 'Set up', fr: 'Mise en place' }, text: { en: 'Screeners set still, the cutter walks his man in.', fr: 'Les poseurs s’immobilisent, le coupeur emmène son défenseur.' } },
      { id: 'run', title: { en: 'Come off the screen', fr: 'Sortir de l’écran' }, text: { en: 'Shoulder to shoulder, reading the defender.', fr: 'Épaule contre épaule, en lisant le défenseur.' } },
      { id: 'read', title: { en: 'Read', fr: 'Lecture' }, text: { en: 'The passer picks the cutter, the screener, or keeps it.', fr: 'Le passeur choisit le coupeur, le poseur, ou garde.' } },
    ],
    coverages: {
      trail: { en: 'Lock and trail: stay on the shooter’s hip. Gives up the curl.', fr: 'Coller et suivre : rester sur la hanche du tireur. Concède la courbe.' },
      gap: { en: 'Shoot the gap: take the short way under the screen. Gives up the fade.', fr: 'Couper sous l’écran : prendre le chemin court. Concède le fade.' },
      toplock: { en: 'Top lock: stand on the high side to deny the screen. Gives up the back door.', fr: 'Top lock : se placer côté haut pour refuser l’écran. Concède le backdoor.' },
      switch: { en: 'Switch: trade players. Gives up the slip and the mismatch.', fr: 'Changement : échanger les joueurs. Concède le slip et le mismatch.' },
    },
    reads: [
      { en: 'Defender trails → curl. Defender goes under → fade.', fr: 'Le défenseur suit → courbe. Le défenseur passe dessous → fade.' },
      { en: 'Defender on top → back door. Switch → the screener slips.', fr: 'Le défenseur est devant → backdoor. Changement → le poseur glisse.' },
    ],
  },

  cast(w, variant, H) {
    const S = SPECS[variant];
    if (!S) return null;
    const offs = w.agents.filter((a) => a.side === w.offense && a.id !== H);
    const bigs = offs.filter((a) => a.def.pos === 'C' || a.def.pos === 'PF').sort((a, b) => b.def.heightCm - a.def.heightCm);
    const wings = offs.filter((a) => !bigs.includes(a)).sort((a, b) => b.def.attrs.three - a.def.attrs.three);
    if (!wings.length || !bigs.length) return null;
    const roles: Record<string, string> = { PASSER: H };
    let cutter = wings[0];
    if (S.passerCuts) cutter = w.byId[H];
    roles.CUT = cutter.id;
    const side = S.passerCuts ? Math.sign(posA(w, wings[0].id).x) || 1 : Math.sign(posA(w, cutter.id).x) || (w.rand() < 0.5 ? 1 : -1);
    const pool = [...bigs, ...wings.filter((x) => x.id !== cutter.id)];
    if (S.passFirst?.to === 'big') {
      roles.FIRST = bigs[0].id;
      const rest = pool.filter((x) => x.id !== bigs[0].id);
      roles.SCR = S.screens.length ? rest[0].id : bigs[0].id;
    } else {
      if (S.passFirst?.to === 'wing') roles.FIRST = wings[0].id;
      const scr = pool.filter((x) => x.id !== roles.FIRST);
      roles.SCR = scr[0].id;
      if (S.screens.length > 1 && scr[1]) roles.SCR2 = scr[1].id;
    }
    return { roles, droles: {}, side: S.name.en === 'Iverson cut' ? -side || 1 : side, coverage: 'man', data: { idx: 0 } };
  },

  first: 'setup',

  steps: {
    setup(c) {
      const { w, P } = c;
      const S = SPECS[P.variant];
      const s = P.side;
      const H = holder(w);
      if (w.ball.mode === 'held' && H !== P.roles.PASSER && H !== P.roles.FIRST) return c.end();
      const cut = P.roles.CUT;
      const cd = c.M.rel[cut]?.man;
      if (cd) P.droles.CD = cd;
      const scrIds = ([P.roles.SCR, P.roles.SCR2].filter(Boolean) as string[]).slice(0, S.screens.length);
      const sd = c.M.rel[scrIds[scrIds.length - 1] ?? P.roles.SCR]?.man;
      if (sd) P.droles.SD = sd;
      if (!P.data.said) {
        P.data.said = true;
        const sys = w.cfg.teams[defSide(w)].defense;
        P.coverage = sys.startsWith('zone') ? 'zone' : sys === 'switch' ? 'switch' : sys === 'pressure' || sys === 'press' ? 'toplock' : 'man';
        say(w, { en: `${w.cfg.teams[w.offense].name.en}: ${S.name.en} for ${name(w, cut)}.`, fr: `${w.cfg.teams[w.offense].name.fr} : ${S.name.fr} pour ${name(w, cut)}.` }, 'off');
      }
      // The ball: to its spot; first pass when the play needs one.
      const ballSpot = S.passFirst && P.data.firstDone ? mir(S.passFirst.spot, s) : mir(S.ball, s);
      const passer = P.roles.PASSER;
      let ready = true;
      if (H === passer) {
        startDribble(w);
        const hp = posA(w, passer);
        const at = dist(hp, ballSpot) < 0.9;
        if (S.passFirst && !P.data.firstDone) {
          const first = P.roles.FIRST;
          const fs = mir(S.passFirst.spot, s);
          c.O(first, I(fs, { key: 'os-receive', vars: { from: name(w, passer) } }, 'run'));
          // The screen is in place before the pass, so the cut can follow it at once.
          const scrSet = scrIds.every((id, i) => dist(posA(w, id), mir(S.screens[i], s)) < 0.9);
          if (at && scrSet && dist(posA(w, first), fs) < 1.0) {
            const opts = handlerOptions(w, w.byId[passer]) as RawOpt[];
            const pass = opts.find((o) => o.kind === 'pass' && o.to === first) ?? { kind: 'pass' as const, ev: 1, to: first, why: { key: 'pass', vars: {} } };
            execute(w, c.r, w.byId[passer], pass as never, opts as never);
            P.data.firstDone = true;
            P.data.firstAt = w.t;
            P.roles.PASSER = first;
            return;
          }
          ready = false;
        }
        if (H === P.roles.PASSER) c.O(P.roles.PASSER, I(ballSpot, { key: 'os-wait', vars: { cutter: name(w, cut) } }, 'jog', 'rim'));
        if (!at && !S.passFirst) ready = false;
      } else if (w.ball.mode === 'pass') ready = false;
      // Screeners to their spots, still, facing the cutter's defender.
      scrIds.forEach((id, i) => {
        const sp = mir(S.screens[i], s);
        const d = dist(posA(w, id), sp);
        c.O(id, I(sp, { key: 'os-set-screen', vars: { for: name(w, cut) } }, d > 2.5 ? 'run' : 'jog', cd ? posA(w, cd) : 'ball', d < 0.7 ? 'screen' : undefined));
        if (d > 0.6) ready = false;
      });
      // The cutter walks his man in.
      if (!(S.passerCuts && !P.data.firstDone)) {
        const start = mir(S.cutter, s);
        const d = dist(posA(w, cut), start);
        if (!S.passerCuts) c.O(cut, I(start, { key: 'os-setup-cut', vars: { screener: name(w, P.roles.SCR) } }, d > 3 ? 'run' : 'jog'));
        if (d > 0.9 && !S.passerCuts) ready = false;
      }
      // Top lock: the defender stands on the high side to deny the screen.
      if (P.coverage === 'toplock' && cd && !S.passerCuts) {
        const cp = posA(w, cut);
        c.D(cd, I(toward(cp, S.screens[0] ? mir(S.screens[0], s) : posA(w, P.roles.PASSER), 0.8), { key: 'os-toplock', vars: { man: name(w, cut) } }, 'run', 'ball'));
      }
      if ((ready && c.el > 0.6) || c.el > 5.5) {
        c.say('CUT', S.call);
        P.data.idx = 0;
        c.to('run');
      }
    },

    run(c) {
      const { w, P } = c;
      const S = SPECS[P.variant];
      const s = P.side;
      const H = holder(w);
      const cut = P.roles.CUT;
      if (w.ball.mode === 'held' && H !== P.roles.PASSER) return c.end();
      const cp = posA(w, cut);
      const idx = Number(P.data.idx ?? 0);
      const screens = S.screens.map((p) => mir(p, s));
      const scrIds = ([P.roles.SCR, P.roles.SCR2].filter(Boolean) as string[]).slice(0, S.screens.length);
      const nav = P.data.nav as Nav | undefined;
      const exitKind: Exit = exitOf(S, nav, !!P.data.loose);
      const exit = mir(S.exits[exitKind], s);
      // Passer: holds (hammer: drives the baseline on the other side).
      if (H === P.roles.PASSER) {
        startDribble(w);
        if (S.drive) c.O('PASSER', I(mir(S.drive, s), { key: 'os-baseline-drive', vars: { cutter: name(w, cut) } }, 'run', 'move'));
        else c.O('PASSER', I(posA(w, P.roles.PASSER), { key: 'os-wait', vars: { cutter: name(w, cut) } }, 'walk', 'rim'));
      }
      // No screen at all (a plain handoff): the read of the defender is made as he starts.
      if (!screens.length && !nav) {
        resolveNav(c);
        P.data.offAt = w.t;
      }
      // Cutter: screen by screen, shoulder to shoulder, then his exit.
      let target: Vec2;
      if (idx < screens.length) {
        const sc = screens[idx];
        const next = idx + 1 < screens.length ? screens[idx + 1] : exit;
        // Brush the screener's shoulder on the side he is going to (over the top when the
        // screens are in a line), and count the screen as used once he is past it.
        const prev = idx === 0 ? mir(S.cutter, s) : screens[idx - 1];
        const along = norm(sub(sc, prev));
        const left: Vec2 = { x: -along.z, z: along.x };
        const sideOfNext = (next.x - sc.x) * left.x + (next.z - sc.z) * left.z;
        const awayFromRim = (sc.x - RIM.x) * left.x + (sc.z - RIM.z) * left.z;
        const sgn = Math.abs(sideOfNext) > 0.5 ? Math.sign(sideOfNext) : Math.sign(awayFromRim) || 1;
        target = S.doors ? V(0, sc.z + 0.4) : add(add(sc, left, sgn * 0.72), along, 0.35);
        const past = (cp.x - sc.x) * along.x + (cp.z - sc.z) * along.z > 0.1;
        if (dist(cp, target) < 0.7 || past) {
          if (idx === 0 && !nav) resolveNav(c);
          P.data.idx = idx + 1;
          if (idx + 1 >= screens.length) P.data.offAt = w.t;
        }
      } else target = exit;
      const whyKey = idx < screens.length ? 'os-run' : `os-${exitKind}`;
      c.O(cut, I(target, { key: whyKey, vars: { screener: name(w, P.roles.SCR), man: P.droles.CD ? name(w, P.droles.CD) : '' } }, 'sprint', idx < screens.length ? 'move' : 'ball'));
      // Screeners: hold; the elevator doors close behind him.
      scrIds.forEach((id, i) => {
        let sp = screens[i];
        if (S.doors && cp.z > sp.z + 0.2) sp = V(Math.sign(sp.x) * 0.3, sp.z);
        const passed = idx > i;
        if (!passed || S.doors) c.O(id, I(sp, { key: S.doors && cp.z > screens[i].z + 0.2 ? 'os-doors' : 'os-set-screen', vars: { for: name(w, cut) } }, 'walk', P.droles.CD ? posA(w, P.droles.CD) : 'ball', 'screen'));
        else screenerAfter(c, id, exitKind, i === scrIds.length - 1);
      });
      defend(c, screens, exit, exitKind);
      // The read comes once he is off the last screen (hammer: once the driver is on the baseline).
      // Throw it as he arrives, not while he is still in the traffic of the screen.
      const sinceOff = w.t - Number(P.data.offAt ?? w.t);
      const off = idx >= screens.length && sinceOff > 0.25 && (dist(cp, exit) < 2.3 || sinceOff > 1.1);
      const driven = !S.drive || dist(posA(w, P.roles.PASSER), mir(S.drive, s)) < 1.3;
      if ((off && driven) || c.el > 5) c.to('read');
    },

    read(c) {
      const { w, P } = c;
      const S = SPECS[P.variant];
      const s = P.side;
      const H = holder(w);
      const cut = P.roles.CUT;
      const nav = (P.data.nav as Nav | undefined) ?? 'trail';
      const exitKind = exitOf(S, nav, !!P.data.loose);
      const exit = mir(S.exits[exitKind], s);
      const screens = S.screens.map((p) => mir(p, s));
      const scrIds = ([P.roles.SCR, P.roles.SCR2].filter(Boolean) as string[]).slice(0, S.screens.length);
      if (H !== cut) c.O(cut, I(exit, { key: `os-${exitKind}`, vars: { screener: name(w, P.roles.SCR), man: P.droles.CD ? name(w, P.droles.CD) : '' } }, 'sprint', 'ball'));
      scrIds.forEach((id, i) => screenerAfter(c, id, exitKind, i === scrIds.length - 1));
      defend(c, screens, exit, exitKind);
      if (H !== P.roles.PASSER) return c.to('flow');
      startDribble(w);
      const passer = w.byId[P.roles.PASSER];
      // Chicago: the big hands it to the cutter as he arrives.
      if (S.handoff) {
        const pp = posA(w, passer.id);
        c.O('PASSER', I(pp, { key: 'os-handoff', vars: { cutter: name(w, cut) } }, 'walk', posA(w, cut)));
        if (dist(posA(w, cut), pp) < 1.7 || c.el > 2.2) {
          const opts = handlerOptions(w, passer) as RawOpt[];
          const pass = opts.find((o) => o.kind === 'pass' && o.to === cut) ?? { kind: 'pass' as const, ev: 1, to: cut, why: { key: 'pass', vars: {} } };
          c.say('PASSER', { en: 'Handoff', fr: 'Main à main' });
          execute(w, c.r, passer, pass as never, opts as never, 'bounce');
          c.to('flow');
        }
        return;
      }
      const scr = P.roles.SCR;
      const opts = handlerOptions(w, passer, { hold: -0.12 }) as RawOpt[];
      // The cutter is worth where he will catch it and how open he will be there.
      {
        const cp = posA(w, cut);
        let gap = P.droles.CD ? dist(posA(w, P.droles.CD), cp) : 3;
        for (const d of w.agents) if (d.side !== w.offense && d.id !== P.droles.CD) gap = Math.min(gap, dist(posA(w, d.id), exit) + 0.4);
        const atRim = distToRim(exit) < 3.4 || exitKind === 'curl';
        const ev = atRim ? clamp(0.8 + (gap - 0.6) * 0.42, 0.65, 1.35) : makeProb(w, w.byId[cut], exit, gap, false) * shotPts(exit) + 0.06;
        let o = opts.find((x) => x.kind === 'pass' && x.to === cut);
        if (!o) {
          o = { kind: 'pass', to: cut, ev: 0, why: { key: 'pass', vars: { risk: '0.15' } } };
          opts.push(o);
        }
        if (o) {
          const risk = Number(o.why.vars?.risk ?? 0);
          o.ev = Math.max(o.ev, ev * (1 - risk * 0.8));
          o.why.vars = { ...o.why.vars, space: gap.toFixed(1) };
        }
      }
      const cutLabel: Record<Exit, Bi> = {
        curl: { en: `Hit the curl: ${name(w, cut)} toward the rim`, fr: `Servir la courbe : ${name(w, cut)} vers le cercle` },
        fade: { en: `Throw the fade to ${name(w, cut)}`, fr: `Servir le fade à ${name(w, cut)}` },
        straight: { en: `Pass to ${name(w, cut)} off the screen`, fr: `Passe à ${name(w, cut)} à la sortie de l’écran` },
        backdoor: { en: `Back door to ${name(w, cut)}`, fr: `Backdoor pour ${name(w, cut)}` },
      };
      const choices = toChoices(w, passer.id, opts, (o) => {
        if (o.kind === 'pass' && o.to === cut) return { label: cutLabel[exitKind], pass: exitKind === 'backdoor' || exitKind === 'curl' ? 'bounce' : exitKind === 'fade' && Math.abs(posA(w, cut).x - posA(w, passer.id).x) > 6 ? 'skip' : 'chest' };
        if (o.kind === 'pass' && scrIds.includes(o.to!) && distToRim(posA(w, o.to!)) < 4.5) return { label: { en: `Slip: ${name(w, o.to!)} dives to the rim`, fr: `Slip : ${name(w, o.to!)} plonge au cercle` }, pass: 'bounce' };
        return {};
      });
      void scr;
      const pick = decide(w, passer.id, readText(c, nav, exitKind), choices, `${P.t0.toFixed(2)}:os-read`);
      if (!pick) {
        c.O('PASSER', I(posA(w, passer.id), { key: 'os-read', vars: { cutter: name(w, cut) } }, 'walk', 'rim'));
        return;
      }
      runChoice(c, pick);
      c.to('flow');
    },

    flow(c) {
      const { w, P } = c;
      const S = SPECS[P.variant];
      const nav = (P.data.nav as Nav | undefined) ?? 'trail';
      const exitKind = exitOf(S, nav, !!P.data.loose);
      const exit = mir(S.exits[exitKind], P.side);
      const H = holder(w);
      const cut = P.roles.CUT;
      const passToCut = w.ball.mode === 'pass' && w.ball.to === cut;
      if (H !== cut && !passToCut && c.el < 0.9) c.O(cut, I(exit, { key: `os-${exitKind}`, vars: { screener: name(w, P.roles.SCR), man: P.droles.CD ? name(w, P.droles.CD) : '' } }, 'run', 'ball'));
      if (S.handoff && w.ball.mode !== 'shot') {
        // The big who handed it off rolls to the rim, like a screener.
        const big = P.roles.PASSER;
        if (H !== big) c.O(big, I(V(clamp(posA(w, big).x * 0.25, -0.9, 0.9), 1.9), { key: 'pnr-roll', vars: { handler: name(w, cut) } }, 'sprint', 'ball'));
        if (c.el > 1.5) c.end();
        return;
      }
      if (c.el > 0.9 || w.ball.mode === 'shot' || H === cut) c.end();
    },
  },

  spacing(c, a) {
    const { w, P } = c;
    const S = SPECS[P.variant];
    const s = P.side;
    // Everyone not in the action spaces away from it: weak corner first, then the weak wing.
    const actionSide = Math.sign(mir(S.exits.straight, s).x || (S.screens[0] ? mir(S.screens[0], s).x : 0) || s) || s;
    const spots = [V(-actionSide * 6.7, 1.3), V(-actionSide * 5.3, 6.4), V(actionSide * 6.7, 1.3)];
    const others = w.agents.filter((x) => x.side === w.offense && !Object.values(P.roles).includes(x.id)).map((x) => x.id);
    const k = others.indexOf(a.id);
    if (k < 0) return null;
    let spot = spots[k % spots.length];
    if (S.drive && k === 0) spot = V(-actionSide * 2.8, 1.4); // hammer: someone in the dunker spot for the driver
    return I(spot, { key: 'os-spot', vars: { cutter: name(w, P.roles.CUT) } }, dist(posA(w, a.id), spot) > 3 ? 'run' : 'jog');
  },
});

/* ---------------- how the cutter's defender gets through ---------------- */

function resolveNav(c: Ctx) {
  const { w, P } = c;
  const cut = w.byId[P.roles.CUT];
  const cd = P.droles.CD ? w.byId[P.droles.CD] : null;
  const scr = w.byId[P.roles.SCR];
  let nav: Nav;
  if (P.coverage === 'zone' || !cd) nav = 'trail';
  else if (P.coverage === 'switch') nav = 'switch';
  else if (P.coverage === 'toplock') nav = 'toplock';
  else {
    const screenQ = clamp((scr.def.heightCm - 195) / 25) * 0.55 + (scr.def.attrs.interiorD / 100) * 0.45;
    const navQ = (cd.def.attrs.perimeterD / 100) * 0.55 + (cd.def.attrs.speed / 100) * 0.45;
    const pStuck = !SPECS[P.variant].screens.length ? 0 : clamp(0.2 + screenQ * 0.3 - navQ * 0.26 - (brain(w, cd).disc - 0.7) * 0.4 + (SPECS[P.variant].screens.length > 1 ? 0.1 : 0), 0.06, 0.6);
    if (w.rand() < pStuck) nav = 'stuck';
    // A shooter is trailed; a non-shooter is played under. Sometimes the defender cheats under anyway.
    else nav = cut.def.attrs.three >= 72 ? (w.rand() < 0.22 ? 'gap' : 'trail') : 'gap';
    // Trailing a full step behind: the shooter does not need to curl.
    if (nav === 'trail' && w.rand() < clamp(0.5 - navQ * 0.3, 0.1, 0.5)) P.data.loose = true;
    // A flare or back screen is set in the trailer's path: going over it always costs him a step.
    if (nav === 'trail' && SPECS[P.variant].read.trail === 'straight') P.data.loose = true;
  }
  P.data.nav = nav;
  P.data.navAt = w.t;
  if (!cd) return;
  const calls: Record<Nav, Bi> = {
    trail: { en: 'Trail!', fr: 'Je suis !' },
    gap: { en: 'Under!', fr: 'Dessous !' },
    stuck: { en: 'Stuck!', fr: 'Bloqué !' },
    toplock: { en: 'Deny!', fr: 'Refuse !' },
    switch: { en: 'Switch!', fr: 'Change !' },
  };
  c.say(cd.id, calls[nav], 'def');
  if (nav === 'switch' && P.droles.SD) {
    const B = defBoard(w);
    if (B.man) {
      const last = [P.roles.SCR, P.roles.SCR2].filter(Boolean).pop()!;
      B.man[P.droles.SD] = cut.id;
      B.man[cd.id] = last;
      const diff = w.byId[last].def.heightCm - cd.def.heightCm;
      if (diff >= 10) {
        B.mismatch = { big: last, small: cd.id };
        say(w, { en: `Mismatch: ${name(w, cd.id)} is now on ${name(w, last)}.`, fr: `Mismatch : ${name(w, cd.id)} est maintenant sur ${name(w, last)}.` }, 'off');
      }
      w.reasons[cd.id].push({ t: w.t, why: { key: 'switch', vars: { man: name(w, last) } }, task: 'guard' });
      w.reasons[P.droles.SD].push({ t: w.t, why: { key: 'switch', vars: { man: name(w, cut.id) } }, task: 'guard' });
    }
  }
}

function defend(c: Ctx, screens: Vec2[], exit: Vec2, exitKind: Exit) {
  const { w, P } = c;
  if (P.coverage === 'zone') return;
  const cut = P.roles.CUT;
  const cp = posA(w, cut);
  const cd = P.droles.CD;
  const sd = P.droles.SD;
  const nav = P.data.nav as Nav | undefined;
  const navT = w.t - Number(P.data.navAt ?? w.t);
  const cv = w.byId[cut].vel;
  const dir = norm(w.attack === 'near' ? cv : { x: -cv.x, z: -cv.z });
  const last = screens[screens.length - 1] ?? cp;
  const first = screens[0] ?? cp;
  if (cd) {
    if (!nav) {
      // Before the screen: on his hip, between him and the rim (top lock: on the high side).
      if (P.coverage === 'toplock') c.D(cd, I(toward(cp, screens[0] ?? posA(w, P.roles.PASSER), 0.8), { key: 'os-toplock', vars: { man: name(w, cut) } }, 'run'));
      else c.D(cd, I(toward(cp, RIM, 0.9), { key: 'os-lock', vars: { man: name(w, cut) } }, 'run'));
    } else if (nav === 'trail') c.D(cd, I(add(cp, dir, P.data.loose ? -1.6 : -0.85), { key: 'os-trail', vars: { man: name(w, cut) } }, 'sprint'));
    else if (nav === 'gap') {
      // The short way: under the screen, straight to where he is going.
      const under = add(last, norm(sub(RIM, last)), 1.1);
      const meet = toward(exit, RIM, 0.9);
      c.D(cd, I(navT < 0.45 ? under : meet, { key: 'os-gap', vars: { man: name(w, cut) } }, 'sprint'));
    } else if (nav === 'stuck') {
      if (navT < 0.85) c.D(cd, I(add(first, norm(sub(posA(w, cd), first)), 0.6), { key: 'os-stuck', vars: { screener: name(w, P.roles.SCR) } }, 'walk'));
      else c.D(cd, I(toward(cp, RIM, 0.8), { key: 'os-chase', vars: { man: name(w, cut) } }, 'sprint'));
    } else if (nav === 'toplock') {
      // Denied the screen, beaten behind: chase from the high side.
      c.D(cd, I(add(cp, dir, -0.9), { key: 'os-toplock-chase', vars: { man: name(w, cut) } }, 'sprint'));
    } else if (nav === 'switch') {
      const lastScr = [P.roles.SCR, P.roles.SCR2].filter(Boolean).pop()!;
      c.D(cd, I(toward(posA(w, lastScr), RIM, 0.8), { key: 'os-switch-screener', vars: { man: name(w, lastScr) } }, 'run'));
    }
  }
  if (sd && nav) {
    if (nav === 'switch') c.D(sd, I(toward(cp, RIM, 0.95), { key: 'os-switch-cutter', vars: { man: name(w, cut) } }, 'sprint'));
    else if (exitKind === 'curl' && navT < 0.9) {
      // Bump the curl: step into his lane, then back to the screener.
      c.D(sd, I(toward(exit, cp, 0.7), { key: 'os-bump-curl', vars: { man: name(w, cut) } }, 'run'));
    } else if (nav === 'stuck' && navT < 0.7) c.D(sd, I(toward(exit, last, 1.4), { key: 'os-show', vars: { man: name(w, cut) } }, 'run'));
  }
}

/** The screener does the opposite of the cutter. */
function screenerAfter(c: Ctx, id: string, exitKind: Exit, isLast: boolean) {
  const { w, P } = c;
  if (holder(w) === id) return;
  const sp = posA(w, id);
  const B = defBoard(w);
  const mis = B.mismatch && B.mismatch.big === id;
  if (!isLast) {
    c.O(id, I(sp, { key: 'os-set-screen', vars: { for: name(w, P.roles.CUT) } }, 'walk', 'ball'));
    return;
  }
  if (mis || exitKind === 'fade' || exitKind === 'straight') {
    // Dive: his defender is looking at the cutter.
    const spot = V(clamp(sp.x * 0.3, -1.2, 1.2), 2.0);
    c.O(id, I(spot, { key: mis ? 'pnr-seal-dive' : 'os-dive', vars: { cutter: name(w, P.roles.CUT), handler: name(w, P.roles.PASSER) } }, 'run', 'ball'));
  } else {
    // Pop: the cutter took the paint, he takes the space outside.
    const dir = norm(sub(sp, RIM));
    c.O(id, I(add(RIM, dir, 7.2), { key: 'os-pop', vars: { cutter: name(w, P.roles.CUT) } }, 'run', 'ball'));
  }
}

function readText(c: Ctx, nav: Nav, exitKind: Exit): Bi {
  const { w, P } = c;
  const cut = name(w, P.roles.CUT);
  const T: Record<Nav, Bi> = {
    trail: { en: `His defender trails him over the screen, so ${cut} ${exitKind === 'curl' ? 'curls toward the rim' : 'is open off the screen'}.`, fr: `Son défenseur le suit par-dessus l’écran : ${cut} ${exitKind === 'curl' ? 'part en courbe vers le cercle' : 'est libre à la sortie de l’écran'}.` },
    gap: { en: `His defender went under the screen to meet him, so ${cut} ${exitKind === 'fade' ? 'fades away from him' : 'changes his route'}.`, fr: `Son défenseur est passé sous l’écran pour le retrouver : ${cut} ${exitKind === 'fade' ? 's’écarte en fade' : 'change de course'}.` },
    stuck: { en: `His defender is caught on the screen: ${cut} is alone.`, fr: `Son défenseur est resté dans l’écran : ${cut} est seul.` },
    toplock: { en: `His defender denied the screen from the high side: ${cut} cuts back door behind him.`, fr: `Son défenseur a refusé l’écran côté haut : ${cut} coupe backdoor dans son dos.` },
    switch: { en: `They switched the screen. Look at the screener: a smaller defender may be on him.`, fr: `Ils ont changé sur l’écran. Regardez le poseur : un défenseur plus petit est peut-être sur lui.` },
  };
  return T[nav];
}

function runChoice(c: Ctx, pick: Choice) {
  const { w, r, P } = c;
  const passer = w.byId[P.roles.PASSER];
  const opts = handlerOptions(w, passer) as RawOpt[];
  const raw: RawOpt = { kind: pick.kind === 'move' ? 'hold' : pick.kind, ev: pick.ev, to: pick.to, side: pick.side, why: { key: pick.kind === 'pass' ? 'pass' : pick.kind, vars: {} } };
  const match = opts.find((o) => o.kind === raw.kind && o.to === raw.to && o.side === raw.side);
  execute(w, r, passer, (match ?? raw) as never, opts as never, pick.pass);
}
