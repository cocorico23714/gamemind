/**
 * Ball screen: pick-and-roll, pick-and-pop, slip, side and empty-side pick-and-roll.
 *
 * How it is played (and what every player does, step by step):
 *
 * 1. SET UP. The ball handler takes the ball above the three-point line (1 to 2 m beyond
 *    the arc, so he comes off the screen with room and the shot is a threat). The screener
 *    sprints into the screen and sets it on the side of the defender the handler will use,
 *    wide stance, still (a moving screen is a foul). The handler sets up his man: a step
 *    away from the screen, then back, so the defender is on the screener's chest. The
 *    spacers take their spots: both corners filled, the weak wing at 45 degrees.
 *    Defense: the screener's man calls it ("Screen left!") and takes his coverage spot.
 *
 * 2. USE. The handler comes off shoulder to shoulder, close enough that nobody fits between
 *    him and the screener, and goes downhill toward the elbow. His defender fights over the
 *    top (or goes under, against a poor shooter), or gets stuck on the screen.
 *
 * 3. READ. The screener rolls to the rim staying in the passing window (or pops behind the
 *    arc, slips early, short-rolls against a trap, seals a smaller defender after a switch).
 *    The handler reads the screener's defender and the low man:
 *      big deep (drop)            → pull-up, floater, or pocket pass if the big steps up;
 *      big out high (hedge/blitz) → hit the roller or the short roll: 4 against 3;
 *      switch                     → attack the slower big, or feed the mismatch in the post;
 *      low man tags the roller    → skip to the weak corner he left;
 *      strong corner's man helps  → kick to the corner.
 *    Defense: the low man tags the roller, the next weak-side defender splits the two
 *    shooters, the nail defender stunts at the drive, and everyone recovers ("tag and release").
 *
 * Stuck on the screen: if the handler's defender does not get through, the screener's man
 * must stop the ball, the roller is free, and the beaten guard ends up on the big: a late
 * switch, a mismatch the offense attacks.
 */
import { clamp, dist, distToRim } from '@/engine/court';
import type { Bi, Vec2 } from '@/engine/types';
import { RIM, add, brain, holder, norm, perp, posA, say, sub, toward, type World } from '@/sim/core';
import { startDribble } from '@/sim/game';
import { execute, handlerOptions } from '@/sim/offense';
import { decide, toChoices, type RawOpt } from '../decide';
import { lowMan, nailMan } from '../measure';
import { register, type Choice, type Ctx, type Intent } from '../play';

const V = (x: number, z: number): Vec2 => ({ x, z });
const ARC = 6.75;
const name = (w: World, id: string) => `#${w.byId[id].def.number} ${w.byId[id].def.name.split(' ').slice(-1)[0]}`;
const defSide = (w: World) => (w.offense === 'A' ? 'B' : 'A');
const defBoard = (w: World) => w.board[defSide(w)] as { man?: Record<string, string>; system?: string; mismatch?: { big: string; small: string } };
const isBig = (w: World, id: string) => w.byId[id].def.heightCm >= 203;

/** Which coverage the defense plays on this screen. */
function coverageFor(w: World, scDef: string | null, high: boolean): string {
  const sys = w.cfg.teams[defSide(w)].defense;
  if (sys.startsWith('zone')) return 'zone';
  if (sys === 'drop' || sys === 'hedge' || sys === 'blitz' || sys === 'switch') return sys;
  if (sys === 'ice') return high ? 'drop' : 'ice';
  if (sys === 'pressure' || sys === 'press') return 'blitz';
  // Plain man-to-man: the screener's defender decides by who he is.
  if (scDef && isBig(w, scDef) && w.byId[scDef].def.attrs.speed < 70) return 'drop';
  return scDef && !isBig(w, scDef) ? 'switch' : 'hedge';
}

/** The spot above the arc where the handler starts. */
function startSpot(high: boolean, side0: number): Vec2 {
  if (high) return V(-0.4 * side0, RIM.z + ARC + 1.3);
  // Side / empty side: the wing, a step beyond the arc.
  const a = (52 * Math.PI) / 180;
  return V(side0 * Math.min(5.7, Math.sin(a) * (ARC + 1.1)), RIM.z + Math.cos(a) * (ARC + 1.1));
}

const I = (to: Vec2, why: Intent['why'], gait: Intent['gait'] = 'run', face: Intent['face'] = 'ball', pose?: Intent['pose']): Intent => ({ to, why, gait, face, pose });

register({
  id: 'ballscreen',
  family: 'ball-screen',
  name: { en: 'Pick-and-roll', fr: 'Pick-and-roll' },
  variants: {
    high: { en: 'High pick-and-roll', fr: 'Pick-and-roll axial' },
    side: { en: 'Side pick-and-roll', fr: 'Pick-and-roll latéral' },
    empty: { en: 'Empty-side pick-and-roll', fr: 'Pick-and-roll côté vide' },
    pop: { en: 'Pick-and-pop', fr: 'Pick-and-pop' },
    slip: { en: 'Pick-and-slip', fr: 'Pick-and-slip' },
    horns: { en: 'Horns', fr: 'Horns' },
    twist: { en: 'Horns twist', fr: 'Horns twist' },
    spain: { en: 'Spain pick-and-roll', fr: 'Pick-and-roll Spain' },
    ram: { en: 'Ram screen into pick-and-roll', fr: 'Écran ram puis pick-and-roll' },
    drag: { en: 'Drag screen', fr: 'Écran drag' },
    doubleDrag: { en: 'Double drag', fr: 'Double drag' },
  },
  spec: {
    summary: {
      en: 'A big sets a screen on the ball handler’s defender above the arc. The handler comes off it shoulder to shoulder and the two of them attack two defenders while the other three space the floor and punish whoever helps.',
      fr: 'Un intérieur pose un écran sur le défenseur du porteur au-delà de la ligne à 3 points. Le porteur l’utilise épaule contre épaule et les deux attaquent deux défenseurs pendant que les trois autres écartent le jeu et punissent celui qui aide.',
    },
    roles: {
      BH: { en: 'Ball handler: sets up his man, comes off tight, reads the big and the low man.', fr: 'Porteur : prépare son défenseur, sort serré, lit l’intérieur et le dernier défenseur.' },
      SC: { en: 'Screener: sprints in, sets still and wide, then rolls, pops, slips or seals.', fr: 'Poseur d’écran : arrive vite, pose immobile et large, puis roule, s’écarte, glisse ou scelle.' },
      SPACERS: { en: 'Spacers: corners filled, weak wing at 45°. The strong corner never leaves early: he punishes the help.', fr: 'Écarteurs : corners occupés, aile faible à 45°. Le corner fort ne bouge pas trop tôt : il punit l’aide.' },
    },
    defenseRoles: {
      POA: { en: 'Point of attack: the handler’s defender. Over the top, under, or stuck.', fr: 'Défenseur du porteur : par-dessus l’écran, en dessous, ou bloqué.' },
      SD: { en: 'Screener’s defender: plays the coverage (drop, hedge, blitz, switch, ice).', fr: 'Défenseur du poseur : applique la couverture (drop, hedge, prise à deux, changement, ice).' },
      TAG: { en: 'Low man: tags the roller in the paint, then recovers to his shooter.', fr: 'Dernier défenseur : touche le rouleur dans la raquette, puis revient sur son tireur.' },
      SPLIT: { en: 'Next weak-side defender: splits the two weak-side shooters while the low man tags.', fr: 'Défenseur suivant côté faible : se place entre les deux tireurs côté faible pendant que le dernier aide.' },
      NAIL: { en: 'Nail: stunts at the handler’s middle drive from the free-throw line.', fr: 'Nail : feinte d’aide sur la pénétration au milieu depuis la ligne des lancers.' },
    },
    steps: [
      { id: 'setup', title: { en: 'Set up', fr: 'Mise en place' }, text: { en: 'Ball above the arc, screener sprints in and sets still, handler steps away to set up his man, spacers fill both corners and the 45.', fr: 'Ballon au-delà de l’arc, le poseur arrive et s’immobilise, le porteur s’écarte pour préparer son défenseur, les écarteurs occupent les corners et le 45°.' } },
      { id: 'use', title: { en: 'Use the screen', fr: 'Utiliser l’écran' }, text: { en: 'Shoulder to shoulder off the screen, two dribbles downhill toward the elbow.', fr: 'Épaule contre épaule, deux dribbles vers le coude.' } },
      { id: 'read', title: { en: 'Read', fr: 'Lecture' }, text: { en: 'Screener rolls, pops or seals; the handler reads the big and the low man and chooses.', fr: 'Le poseur roule, s’écarte ou scelle ; le porteur lit l’intérieur et le dernier défenseur, puis choisit.' } },
      { id: 'flow', title: { en: 'After the read', fr: 'Après la lecture' }, text: { en: 'The roller finishes his roll, the defense recovers, the next decision comes from the catch.', fr: 'Le rouleur termine sa course, la défense récupère, la décision suivante vient de la réception.' } },
    ],
    coverages: {
      drop: { en: 'Drop: the big sits back between the ball and the rim, the guard chases over the top. Gives up the pull-up, takes away the rim.', fr: 'Drop : l’intérieur recule entre le ballon et le cercle, l’arrière passe par-dessus. Concède le tir arrêté, protège le cercle.' },
      hedge: { en: 'Hedge: the big jumps out above the screen to stop the turn, then recovers to the roller. The low man must tag the roller meanwhile.', fr: 'Hedge : l’intérieur sort au-dessus de l’écran pour bloquer le débordement, puis revient sur le rouleur. Le dernier défenseur doit toucher le rouleur pendant ce temps.' },
      blitz: { en: 'Blitz: both defenders trap the ball. The offense answers with the short roll: 4 against 3 behind the trap.', fr: 'Prise à deux : les deux défenseurs piègent le porteur. L’attaque répond par le short roll : 4 contre 3 derrière.' },
      switch: { en: 'Switch: the defenders swap. No gap, but a mismatch: the big on the guard, the guard on the big.', fr: 'Changement : les défenseurs échangent. Pas d’espace, mais un mismatch : le grand sur le meneur, le petit sur le grand.' },
      ice: { en: 'ICE: the guard jumps the screen side and pushes the ball to the sideline; the big waits low. The screen is never used.', fr: 'ICE : l’arrière se place côté écran et pousse vers la ligne de touche ; l’intérieur attend en bas. L’écran n’est jamais utilisé.' },
      stuck: { en: 'Stuck: the guard does not get through. The big must stop the ball, the roller is free and the guard ends up on the big: a late switch.', fr: 'Bloqué : l’arrière ne passe pas. L’intérieur doit stopper le ballon, le rouleur est libre et l’arrière finit sur l’intérieur : changement tardif.' },
    },
    reads: [
      { en: 'Big deep → pull-up or floater. Big up → pocket pass or lob.', fr: 'Intérieur en retrait → tir arrêté ou floater. Intérieur haut → passe à terre ou lob.' },
      { en: 'Low man tags the roller → skip to the weak corner.', fr: 'Le dernier défenseur touche le rouleur → passe croisée vers le corner faible.' },
      { en: 'Switch → attack the big off the dribble, or post the smaller defender.', fr: 'Changement → attaquer le grand en dribble, ou servir le poste contre le petit.' },
      { en: 'Trap → get it to the short roll, he plays 4 against 3.', fr: 'Prise à deux → servir le short roll, il joue 4 contre 3.' },
    ],
  },

  cast(w, variant, H) {
    const offs = w.agents.filter((a) => a.side === w.offense && a.id !== H);
    const hp = posA(w, H);
    // Screener: the big who can best do this variant (a shooter for the pop).
    const bigs = offs.filter((a) => a.def.pos === 'C' || a.def.pos === 'PF');
    const pool = bigs.length ? bigs : offs;
    const sc = [...pool].sort((a, b) => (variant === 'pop' ? b.def.attrs.three - a.def.attrs.three : b.def.heightCm - a.def.heightCm))[0];
    if (!sc) return null;
    const side0 = Math.sign(hp.x) || (w.rand() < 0.5 ? 1 : -1);
    // High: the screen comes from the side the screener is on. Side: the screen is on the top side, the handler goes middle.
    const high = variant !== 'side' && variant !== 'empty';
    const side = high ? Math.sign(posA(w, sc.id).x) || 1 : -side0;
    const roles: Record<string, string> = { BH: H, SC: sc.id };
    const data: Record<string, unknown> = { side0, high };
    const rest = offs.filter((a) => a.id !== sc.id);
    // The extra roles of the play.
    if (variant === 'horns' || variant === 'twist' || variant === 'doubleDrag') {
      const other = rest.filter((a) => a.def.pos === 'C' || a.def.pos === 'PF').sort((a, b) => b.def.heightCm - a.def.heightCm)[0] ?? [...rest].sort((a, b) => b.def.heightCm - a.def.heightCm)[0];
      if (other) roles.SC2 = other.id;
    }
    if (variant === 'spain') roles.BACK = [...rest].sort((a, b) => b.def.attrs.three - a.def.attrs.three)[0].id;
    if (variant === 'ram') roles.RAM = [...rest].filter((a) => a.def.pos !== 'C').sort((a, b) => a.def.heightCm - b.def.heightCm)[0].id;
    // A drag screen is set where the ball already is, in the flow of the break.
    if (variant === 'drag' || variant === 'doubleDrag') data.start = V(clamp(hp.x, -3, 3), clamp(hp.z, 8.9, 10.4));
    return { roles, droles: {}, side, coverage: 'drop', data };
  },

  first: 'setup',

  steps: {
    setup(c) {
      const { w, P } = c;
      const H = holder(w);
      if (H !== P.roles.BH) return c.end();
      const s = P.side;
      const side0 = P.data.side0 as number;
      const high = P.data.high as boolean;
      // Ram: first a small screens the big's defender near the block, so he arrives late to the ball screen.
      if (P.variant === 'ram' && !P.data.ramDone && P.roles.RAM) {
        const low = V(s * 2.3, 2.5);
        const rs = V(s * 2.4, 4.0);
        startDribble(w);
        c.O('BH', I(startSpot(true, -s), { key: 'pnr-wait', vars: { screener: name(w, P.roles.SC) } }, 'jog', 'rim'));
        c.O('SC', I(low, { key: 'ram-low', vars: { for: name(w, P.roles.RAM) } }, 'run'));
        const rd = dist(c.pos('RAM'), rs);
        c.O('RAM', I(rs, { key: 'ram-screen', vars: { for: name(w, P.roles.SC) } }, 'run', 'ball', rd < 0.7 ? 'screen' : undefined));
        if ((dist(c.pos('SC'), low) < 0.9 && rd < 0.6 && c.el > 0.5) || c.el > 4) {
          P.data.ramDone = true;
          P.data.ramAt = w.t;
          P.data.ramSpot = rs;
          c.say('RAM', { en: 'Ram', fr: 'Ram' });
          P.ts = w.t;
        }
        return;
      }
      const start = (P.data.start as Vec2) ?? (P.data.start = startSpot(high, high ? -s || side0 : side0));
      const hp = c.pos('BH');
      const sp = c.pos('SC');
      const M = c.M;
      const poa = M.ballDef;
      const sd = M.rel[P.roles.SC]?.man ?? null;
      if (poa) P.droles.POA = poa;
      if (sd) P.droles.SD = sd;
      if (!P.data.cov) {
        P.coverage = coverageFor(w, sd, high);
        P.data.cov = true;
      }
      startDribble(w);
      // Where the screen goes: on the defender's hip, on the side the handler will use.
      const poaP = poa ? posA(w, poa) : toward(hp, RIM, 1.1);
      const screenAt = add(add(poaP, V(s, 0), 0.62), norm(sub(RIM, poaP)), 0.05);
      P.data.screen = screenAt;
      const sdist = dist(sp, screenAt);
      // The handler: to the spot, then sets up his man (a step away from the screen) as the screener arrives.
      const atSpot = dist(hp, start) < 0.9;
      const setUp = atSpot && sdist < 2.0;
      const hTo = setUp ? add(start, V(-s, 0), 0.75) : start;
      c.O('BH', I(hTo, { key: setUp ? 'pnr-setup-man' : 'pnr-wait', vars: { screener: name(w, P.roles.SC) } }, setUp ? 'jog' : 'jog', 'rim'));
      // The screener: sprints in, slows down, sets still (legal), facing the defender.
      const slip = P.variant === 'slip';
      c.O('SC', I(screenAt, { key: 'pnr-screen', vars: { for: name(w, P.roles.BH) } }, sdist > 2.5 ? 'sprint' : 'jog', poa ? poaP : 'ball', 'screen'));
      if (!P.data.called && sd && sdist < 3) {
        P.data.called = true;
        c.say(sd, s > 0 ? { en: 'Screen right!', fr: 'Écran droite !' } : { en: 'Screen left!', fr: 'Écran gauche !' }, 'def');
        say(w, { en: `${w.cfg.teams[w.offense].name.en}: ${this_(P.variant).en}. Coverage: ${COV[P.coverage].en}.`, fr: `${w.cfg.teams[w.offense].name.fr} : ${this_(P.variant).fr}. Couverture : ${COV[P.coverage].fr}.` }, 'off');
      }
      defendSetup(c, screenAt, poaP);
      extras(c, 'setup');
      // Screen set: still and on spot (a slip goes before contact).
      const still = sdist < 0.45 && Math.hypot(w.byId[P.roles.SC].vel.x, w.byId[P.roles.SC].vel.z) < 0.7;
      if (slip && sdist < 1.0 && atSpot) {
        c.say('SC', { en: 'Slip!', fr: 'Slip !' });
        P.data.action = 'slip';
        return c.to('read');
      }
      if (still && atSpot) {
        P.data.setAt = w.t;
        c.say('SC', { en: 'Screen', fr: 'Écran' });
        return c.to('use');
      }
      if (c.el > 5) c.end();
    },

    use(c) {
      const { w, P } = c;
      if (holder(w) !== P.roles.BH) return c.end();
      const s = P.side;
      const sp = c.pos('SC');
      const hp = c.pos('BH');
      startDribble(w);
      const screen = P.data.screen as Vec2;
      // Ice: the guard took the screen side away; the handler goes the other way.
      if (P.coverage === 'ice') {
        const away = V(hp.x - s * 1.8, Math.max(2.4, hp.z - 2.4));
        c.O('BH', I(away, { key: 'pnr-iced', vars: { screener: name(w, P.roles.SC) } }, 'run', 'move'));
        c.O('SC', I(sp, { key: 'pnr-screen', vars: { for: name(w, P.roles.BH) } }, 'walk', 'ball', 'screen'));
        if (!P.data.iceSaid && P.droles.POA) {
          P.data.iceSaid = true;
          c.say(P.droles.POA, { en: 'Ice!', fr: 'Ice !' }, 'def');
        }
        defendUse(c, screen);
      extras(c, 'use');
        extras(c, 'use');
        if (c.el > 0.8) {
          P.data.action = 'roll';
          c.to('read');
        }
        return;
      }
      // Shoulder to shoulder: past the screener's hip, then downhill toward the elbow.
      const hip = add(add(sp, V(s, 0), 0.55), norm(sub(sp, RIM)), 0.25);
      const elbow = V(clamp(sp.x + s * 2.3, -6.2, 6.2), clamp(sp.z - 2.1, 4.6, 8.0));
      const past = (hp.x - sp.x) * s > 0.35;
      c.O('BH', I(past ? elbow : hip, { key: 'pnr-use', vars: { screener: name(w, P.roles.SC) } }, 'run', 'move'));
      // The screener holds until the shoulder goes by.
      c.O('SC', I(sp, { key: 'pnr-screen', vars: { for: name(w, P.roles.BH) } }, 'walk', 'ball', 'screen'));
      // At the screen: does the handler's man get through?
      if (!P.data.nav && P.droles.POA && dist(hp, sp) < 1.05) resolveNavigation(c);
      defendUse(c, screen);
      extras(c, 'use');
      if (past && (c.el > 0.4 || dist(hp, elbow) < 1.6) && (P.variant === 'twist' || P.variant === 'doubleDrag') && !P.data.twisted && P.roles.SC2) {
        // A second screen at once: the other way (twist), or the same way (double drag).
        P.data.twisted = true;
        const first = P.roles.SC;
        P.roles.SC = P.roles.SC2;
        P.roles.SC2 = first;
        if (P.variant === 'twist') P.side = -P.side;
        P.data.start = hp;
        for (const k of ['nav', 'navAt', 'setAt', 'screen', 'swapped', 'hedgeAt', 'tagged', 'iceSaid']) delete P.data[k];
        c.say('SC', P.variant === 'twist' ? { en: 'Twist!', fr: 'Twist !' } : { en: 'Second screen', fr: 'Deuxième écran' });
        w.reasons[P.roles.SC].push({ t: w.t, why: { key: 'pnr-rescreen', vars: { for: name(w, P.roles.BH) } }, task: 'screen' });
        return c.to('setup');
      }
      if (past && (c.el > 0.55 || dist(hp, elbow) < 1.4)) {
        P.data.action = P.variant === 'pop' || (P.variant === 'doubleDrag' && P.data.twisted) ? 'pop' : P.coverage === 'blitz' ? 'short' : P.coverage === 'switch' || P.data.nav === 'stuck' ? 'seal' : 'roll';
        c.to('read');
      } else if (c.el > 2.2) {
        P.data.action = 'roll';
        c.to('read');
      }
    },

    read(c) {
      const { w, P } = c;
      const H = holder(w);
      const s = P.side;
      const sc = P.roles.SC;
      const sp = c.pos('SC');
      const hp = c.pos('BH');
      const action = String(P.data.action ?? 'roll');
      // The screener's second job.
      screenerAfter(c, action);
      defendRead(c);
      extras(c, 'read');
      if (H !== P.roles.BH) return c.to('flow');
      startDribble(w);
      // Keep attacking downhill while the read develops.
      const downhill = V(clamp(hp.x + s * 0.6, -6.5, 6.5), Math.max(4.4, hp.z - 1.0));
      const trapped = P.coverage === 'blitz' && P.data.nav !== 'stuck';
      const keyRead = `${P.t0.toFixed(2)}:pnr-read`;
      const readAt = trapped ? 0.25 : P.coverage === 'ice' ? 0.35 : 0.45;
      if (c.el < readAt) {
        const retreat = trapped ? toward(hp, RIM, -1.6) : downhill;
        c.O('BH', I(retreat, { key: trapped ? 'pnr-retreat' : 'pnr-downhill', vars: { screener: name(w, sc) } }, trapped ? 'jog' : 'run', 'rim'));
        return;
      }
      const choices = pnrChoices(c, action);
      const read = readText(c, action);
      const pick = decide(w, P.roles.BH, read, choices, keyRead);
      if (!pick) {
        // Waiting for the user: keep the dribble alive where he is.
        c.O('BH', I(hp, { key: 'pnr-read', vars: { screener: name(w, sc) } }, 'walk', 'rim'));
        return;
      }
      P.data.choice = pick.id;
      runChoice(c, pick);
      c.to('flow');
    },

    flow(c) {
      const { w, P } = c;
      // The roller finishes his roll unless the ball found him; the tag holds until the ball moves.
      const action = String(P.data.action ?? 'roll');
      const H = holder(w);
      if (H !== P.roles.SC && w.ball.mode !== 'pass' && c.el < 1.0 && action !== 'pop') screenerAfter(c, action);
      if (c.el < 0.8) defendRead(c);
      extras(c, 'read');
      if (c.el > 1.0 || w.ball.mode === 'shot') c.end();
    },
  },

  spacing(c, a) {
    const { w, P } = c;
    const s = P.side;
    const hp = c.pos('BH');
    // Ball side after the screen.
    const sb = Math.sign(P.step === 'setup' ? (P.data.side0 as number) : hp.x) || s;
    const me = posA(w, a.id);
    const spots: { k: string; p: Vec2; why: string }[] = [
      { k: 'sc', p: V(sb * 6.75, 1.2), why: 'pnr-strong-corner' },
      { k: 'wc', p: V(-sb * 6.75, 1.2), why: 'pnr-weak-corner' },
      { k: 'ww', p: V(-sb * 5.0, 6.6), why: 'pnr-weak-45' },
    ];
    if (P.variant === 'horns' || P.variant === 'twist' || P.variant === 'spain') spots.length = 2;
    if (P.variant === 'empty') spots[0] = { k: 'slot', p: V(-sb * 2.4, 8.7), why: 'pnr-empty-side' };
    // A non-screener big stays near the rim on the weak side (dunker spot).
    if ((a.def.pos === 'C' || a.def.pos === 'PF') && distToRim(me) < 4.5) return I(V(-sb * 2.7, 1.3), { key: 'pnr-dunker', vars: { handler: name(w, P.roles.BH) } }, 'jog');
    // Each spacer takes the spot assigned at the start (nearest), and keeps it.
    const assign = (P.data.spacers as Record<string, string>) ?? (P.data.spacers = assignSpacers(w, P.roles, spots));
    const k = assign[a.id];
    const spot = spots.find((x) => x.k === k) ?? spots[0];
    // The weak 45 lifts when the ball goes middle, to stay in the handler's sight.
    let p = spot.p;
    if (spot.k === 'ww' && Math.abs(hp.x) < 2) p = V(-sb * 4.2, 7.6);
    return I(p, { key: spot.why, vars: { handler: name(w, P.roles.BH) } }, dist(me, p) > 3 ? 'run' : 'jog');
  },
});

function assignSpacers(w: World, roles: Record<string, string>, spots: { k: string; p: Vec2 }[]): Record<string, string> {
  const others = w.agents.filter((a) => a.side === w.offense && !Object.values(roles).includes(a.id));
  const out: Record<string, string> = {};
  const free = [...spots];
  const pairs: { id: string; k: string; d: number }[] = [];
  for (const a of others) for (const sp of free) pairs.push({ id: a.id, k: sp.k, d: dist(posA(w, a.id), sp.p) });
  pairs.sort((x, y) => x.d - y.d);
  const usedK = new Set<string>();
  for (const p of pairs) {
    if (out[p.id] || usedK.has(p.k)) continue;
    out[p.id] = p.k;
    usedK.add(p.k);
  }
  return out;
}

const COV: Record<string, Bi> = {
  zone: { en: 'zone', fr: 'zone' },
  drop: { en: 'drop', fr: 'drop' },
  hedge: { en: 'hedge and recover', fr: 'hedge et retour' },
  blitz: { en: 'blitz (trap)', fr: 'prise à deux' },
  switch: { en: 'switch', fr: 'changement' },
  ice: { en: 'ICE', fr: 'ICE' },
};
function this_(variant: string): Bi {
  return (
    {
      high: { en: 'High pick-and-roll', fr: 'Pick-and-roll axial' },
      side: { en: 'Side pick-and-roll', fr: 'Pick-and-roll latéral' },
      empty: { en: 'Empty-side pick-and-roll', fr: 'Pick-and-roll côté vide' },
      pop: { en: 'Pick-and-pop', fr: 'Pick-and-pop' },
      slip: { en: 'Pick-and-slip', fr: 'Pick-and-slip' },
      horns: { en: 'Horns', fr: 'Horns' },
      twist: { en: 'Horns twist', fr: 'Horns twist' },
      spain: { en: 'Spain pick-and-roll', fr: 'Pick-and-roll Spain' },
      ram: { en: 'Ram screen into pick-and-roll', fr: 'Écran ram puis pick-and-roll' },
      drag: { en: 'Drag screen', fr: 'Écran drag' },
      doubleDrag: { en: 'Double drag', fr: 'Double drag' },
    } as Record<string, Bi>
  )[variant];
}

/* ---------------- the screen: does the guard get through? ---------------- */

function resolveNavigation(c: Ctx) {
  const { w, P } = c;
  const poa = w.byId[P.droles.POA];
  const sc = w.byId[P.roles.SC];
  const bh = w.byId[P.roles.BH];
  if (P.coverage === 'zone') {
    P.data.nav = 'over';
    return;
  }
  if (P.coverage === 'switch') {
    P.data.nav = 'switch';
    return;
  }
  // A good screen: size and strength, a still body, the handler setting it up.
  const screenQ = clamp((sc.def.heightCm - 195) / 25) * 0.55 + (sc.def.attrs.interiorD / 100) * 0.45;
  const navQ = (poa.def.attrs.perimeterD / 100) * 0.55 + (poa.def.attrs.speed / 100) * 0.45;
  const disc = brain(w, poa).disc;
  const pStuck = clamp(0.1 + screenQ * 0.34 + (bh.def.attrs.handle / 100) * 0.08 - navQ * 0.28 - (disc - 0.7) * 0.4, 0.05, 0.6);
  const under = P.coverage === 'drop' && bh.def.attrs.three < 66;
  const roll = w.rand();
  P.data.nav = roll < pStuck ? 'stuck' : under ? 'under' : 'over';
  P.data.navAt = w.t;
  if (P.data.nav === 'stuck') {
    c.say(P.droles.POA, { en: 'Stuck!', fr: 'Bloqué !' }, 'def');
    say(w, { en: `${name(w, poa.id)} is stuck on the screen.`, fr: `${name(w, poa.id)} est bloqué sur l’écran.` }, 'off');
  } else if (P.data.nav === 'under') c.say(P.droles.POA, { en: 'Under', fr: 'Dessous' }, 'def');
}

/* ---------------- defense, step by step ---------------- */

function defendSetup(c: Ctx, screen: Vec2, poaP: Vec2) {
  const { w, P } = c;
  if (P.coverage === 'zone') return;
  const s = P.side;
  const hp = c.pos('BH');
  const toRim = norm(sub(RIM, hp));
  if (P.droles.POA) {
    // Pressure the ball; with ICE, jump to the screen side to take it away.
    const spot = P.coverage === 'ice' ? add(add(hp, toRim, 0.85), V(s, 0), 0.75) : add(hp, toRim, 1.0);
    c.D(P.droles.POA, I(spot, { key: P.coverage === 'ice' ? 'pnr-ice-jump' : 'contain', vars: { man: name(w, P.roles.BH) } }, 'slide'));
  }
  if (P.droles.SD) {
    const sp = c.pos('SC');
    const toR = norm(sub(RIM, screen));
    let spot: Vec2;
    let key = 'pnr-sd-level';
    if (P.coverage === 'drop') {
      const deep = w.byId[P.droles.SD].def.attrs.speed < 66 ? 3.6 : 2.6;
      spot = add(screen, toR, deep);
      key = 'pnr-sd-drop';
    } else if (P.coverage === 'ice') {
      spot = V(Math.sign(hp.x || 1) * 4.0, Math.max(2.2, hp.z - 3.6));
      key = 'pnr-sd-ice';
    } else {
      // Up to the level of the screen, on the screener's hip on the ball side.
      spot = add(add(sp, toR, 0.9), V(-s, 0), 0.25);
    }
    c.D(P.droles.SD, I(spot, { key, vars: { man: name(w, P.roles.SC) } }, 'run'));
  }
  void poaP;
}

function defendUse(c: Ctx, screen: Vec2) {
  const { w, P } = c;
  if (P.coverage === 'zone') return;
  const s = P.side;
  const hp = c.pos('BH');
  const sp = c.pos('SC');
  const H = P.roles.BH;
  const nav = P.data.nav as string | undefined;
  const navT = w.t - Number(P.data.navAt ?? w.t);
  const toRimH = norm(sub(RIM, hp));
  const bhVel = w.byId[H].vel;
  const travel = norm(w.attack === 'near' ? bhVel : { x: -bhVel.x, z: -bhVel.z });
  // Point of attack.
  if (P.droles.POA) {
    const poa = P.droles.POA;
    if (nav === 'stuck' && navT < 0.9) {
      c.D(poa, I(add(sp, V(-s, 0), 0.6), { key: 'pnr-stuck', vars: { screener: name(w, P.roles.SC) } }, 'walk', 'ball'));
    } else if (nav === 'under') {
      const under = add(sp, norm(sub(RIM, sp)), 1.0);
      c.D(poa, I(dist(posA(w, poa), under) > 0.8 && navT < 0.5 ? under : add(hp, toRimH, 1.2), { key: 'pnr-under', vars: { man: name(w, H) } }, 'sprint'));
    } else if (nav === 'switch') {
      // Switched onto the screener: get in front of the roll.
      c.D(poa, I(add(sp, norm(sub(RIM, sp)), 0.8), { key: 'pnr-switch-stay', vars: { man: name(w, P.roles.SC) } }, 'run'));
    } else if (P.coverage !== 'ice') {
      // Over the top: hip to hip, chasing from behind (rear-view contest).
      const trail = add(hp, travel, -0.75);
      c.D(poa, I(trail, { key: 'pnr-over', vars: { man: name(w, H) } }, 'sprint', 'ball'));
    }
  }
  if (P.droles.SD) {
    const sd = P.droles.SD;
    let spot: Vec2;
    let key: string;
    let gait: Intent['gait'] = 'run';
    const stuck = nav === 'stuck';
    switch (P.coverage) {
      case 'drop': {
        // Two-on-one: in front of the ball, between it and the rim, backpedalling with it.
        const deep = w.byId[sd].def.attrs.speed < 66 ? 3.4 : 2.4;
        spot = stuck ? add(hp, toRimH, 1.1) : toward(hp, RIM, Math.min(deep, Math.max(1.2, distToRim(hp) - 1.6)));
        key = stuck ? 'pnr-sd-stop-ball' : 'pnr-sd-drop';
        gait = stuck ? 'sprint' : 'slide';
        break;
      }
      case 'hedge':
        // Jump out above the screen, flat, to make him go wide; then recover.
        if (P.data.hedgeAt === undefined) P.data.hedgeAt = w.t;
        spot = stuck ? add(hp, toRimH, 1.1) : add(add(screen, V(s, 0), 1.3), norm(sub(screen, RIM)), 0.5);
        key = stuck ? 'pnr-sd-stop-ball' : 'pnr-hedge';
        gait = 'sprint';
        break;
      case 'blitz':
        spot = add(add(hp, toRimH, 0.75), perp(toRimH), s * 0.6);
        key = 'pnr-blitz';
        gait = 'sprint';
        break;
      case 'switch':
        spot = add(hp, toRimH, 1.1);
        key = 'pnr-switch-ball';
        gait = 'slide';
        break;
      default: // ice
        spot = add(hp, toRimH, 1.4);
        key = 'pnr-sd-ice';
        gait = 'slide';
    }
    c.D(sd, I(spot, { key, vars: { man: name(w, H) } }, gait));
    // Switch (planned, or late because the guard got stuck): the assignments swap.
  }
  lateSwitch(c);
  // Trap: the guard also goes to the ball.
  if (P.coverage === 'blitz' && P.droles.POA && nav !== 'stuck') {
    c.D(P.droles.POA, I(add(add(hp, toRimH, 0.75), perp(toRimH), -s * 0.6), { key: 'pnr-blitz', vars: { man: name(w, H) } }, 'sprint'));
  }
}

/** Planned switch, or the late switch after the guard got stuck. */
function lateSwitch(c: Ctx) {
  const { w, P } = c;
  if (P.data.swapped || !P.droles.SD) return;
  const nav = P.data.nav as string | undefined;
  const navT = w.t - Number(P.data.navAt ?? w.t);
  if (nav === 'switch') swapAssignments(c, false);
  else if (nav === 'stuck' && P.coverage !== 'blitz' && navT > 0.35) swapAssignments(c, true);
}

function swapAssignments(c: Ctx, late: boolean) {
  const { w, P } = c;
  const B = defBoard(w);
  const poa = P.droles.POA;
  const sd = P.droles.SD;
  if (!B.man || !poa || !sd) return;
  B.man[sd] = P.roles.BH;
  B.man[poa] = P.roles.SC;
  P.data.swapped = true;
  const small = w.byId[poa].def.heightCm;
  const big = w.byId[P.roles.SC].def.heightCm;
  if (big - small >= 10) {
    B.mismatch = { big: P.roles.SC, small: poa };
    say(w, { en: `Mismatch: ${name(w, poa)} (${small} cm) on ${name(w, P.roles.SC)} (${big} cm).`, fr: `Mismatch : ${name(w, poa)} (${small} cm) sur ${name(w, P.roles.SC)} (${big} cm).` }, 'off');
  }
  c.say(sd, late ? { en: 'Late switch!', fr: 'Changement tardif !' } : { en: 'Switch!', fr: 'Change !' }, 'def');
  w.reasons[sd].push({ t: w.t, why: { key: 'switch', vars: { man: name(w, P.roles.BH) } }, task: 'guard' });
  w.reasons[poa].push({ t: w.t, why: { key: late ? 'pnr-late-switch' : 'switch', vars: { man: name(w, P.roles.SC) } }, task: 'guard' });
}

function defendRead(c: Ctx) {
  const { w, P, M } = c;
  if (P.coverage === 'zone') return;
  lateSwitch(c);
  const H = holder(w);
  const sc = P.roles.SC;
  const sp = c.pos('SC');
  // The roll has started toward the rim (not a pop): the low man must be there before him.
  const rollerDeep = distToRim(sp) < 6.8 && String(P.data.action) !== 'pop' && String(P.data.action) !== 'short';
  const sd = P.droles.SD;
  // Is the roller covered? His defender is between him and the rim, close.
  const scDefNow = Object.values(M.rel).find((r) => !r.off && r.man === sc)?.id;
  const cover = scDefNow ? posA(w, scDefNow) : null;
  // In drop the big is already between the roller and the rim: no tag needed.
  const covered =
    (P.coverage === 'drop' && !P.data.swapped && P.data.nav !== 'stuck') || (!!cover && dist(cover, sp) < 1.4 && distToRim(cover) < distToRim(sp) + 0.3);
  // Low man tags the roller; the next weak-side man splits the two shooters.
  if (!P.droles.TAG) {
    const tag = lowMan(w, M, [P.droles.POA, P.droles.SD].filter(Boolean) as string[]);
    if (tag) P.droles.TAG = tag;
  }
  const tag = P.droles.TAG;
  if (tag && rollerDeep && !covered && H !== sc) {
    // Wait in the lane on the spot he is running to; meet him there with the chest.
    const spot = distToRim(sp) > 3 ? toward(RIM, sp, 1.6) : toward(sp, RIM, 0.6);
    c.D(tag, I(spot, { key: 'pnr-tag', vars: { man: name(w, sc) } }, 'sprint'));
    if (!P.data.tagged) {
      P.data.tagged = w.t;
      c.say(tag, { en: 'Tag', fr: 'Je touche' }, 'def');
    }
    // Split: the next weak-side defender sits between the two shooters the tag left.
    const split =
      P.droles.SPLIT ??
      Object.values(M.rel)
        .filter((r) => !r.off && r.man && !r.strong && r.id !== tag && r.id !== P.droles.POA && r.id !== sd && r.man !== H)
        .sort((a, b) => posA(w, a.man!).z - posA(w, b.man!).z)[0]?.id;
    if (split) {
      P.droles.SPLIT = split;
      const tagMan = M.rel[tag]?.man;
      const myMan = M.rel[split]?.man;
      if (tagMan && myMan) {
        const mid = toward(add(posA(w, tagMan), sub(posA(w, myMan), posA(w, tagMan)), 0.5), RIM, 1.0);
        c.D(split, I(mid, { key: 'pnr-split', vars: { a: name(w, tagMan), b: name(w, myMan) } }, 'run'));
      }
    }
  }
  // Nail: stunt at a middle drive, then back.
  if (H === P.roles.BH) {
    if (!P.droles.NAIL) {
      const n = nailMan(w, M, [P.droles.POA, P.droles.SD, P.droles.TAG, P.droles.SPLIT].filter(Boolean) as string[]);
      if (n) P.droles.NAIL = n;
    }
    const hp = c.pos('BH');
    if (P.droles.NAIL && Math.abs(hp.x) < 3.2 && hp.z < 7.6 && hp.z > 3.8) {
      const nailSpot = toward(V(Math.sign(hp.x) * 0.6, 5.9), hp, 0.6);
      c.D(P.droles.NAIL, I(nailSpot, { key: 'pnr-nail-stunt', vars: { man: name(w, P.roles.BH) } }, 'run'));
    }
  }
  if (sd && P.coverage === 'hedge' && !P.data.swapped && H === P.roles.BH && w.t - Number(P.data.hedgeAt ?? w.t) <= 1.0) {
    const hp = c.pos('BH');
    c.D(sd, I(add(hp, norm(sub(RIM, hp)), 1.0), { key: 'pnr-hedge', vars: { man: name(w, P.roles.BH) } }, 'slide'));
  }
  // The big recovers to the roller once the guard is back in front (hedge / drop "hand back").
  if (sd && !P.data.swapped && P.coverage !== 'blitz' && H === P.roles.BH) {
    const poaBack = P.droles.POA && dist(posA(w, P.droles.POA), c.pos('BH')) < 1.4;
    const hedgeDone = P.coverage === 'hedge' && w.t - Number(P.data.hedgeAt ?? w.t) > 1.0;
    if (P.coverage === 'hedge' ? hedgeDone || poaBack : poaBack) {
      const spot = toward(sp, RIM, 0.9);
      c.D(sd, I(spot, { key: 'pnr-recover-roller', vars: { man: name(w, sc) } }, 'sprint'));
    }
  }
}

/* ---------------- offense after the screen ---------------- */

function screenerAfter(c: Ctx, action: string) {
  const { w, P } = c;
  const s = P.side;
  const sp = c.pos('SC');
  const hp = c.pos('BH');
  const sc = P.roles.SC;
  if (holder(w) === sc) return;
  const screen = (P.data.screen as Vec2) ?? sp;
  switch (action) {
    case 'pop': {
      // Behind the arc on the side he screened from, in the handler's sight.
      const dir = norm(add(sub(screen, RIM), V(-s * 1.8, 0)));
      c.O('SC', I(add(RIM, dir, 7.25), { key: 'pnr-pop', vars: { handler: name(w, P.roles.BH) } }, 'run', 'ball'));
      return;
    }
    case 'short': {
      // Against the trap: into the space behind it, at the free-throw line.
      c.O('SC', I(V(clamp(hp.x * 0.3, -1.2, 1.2), 5.4), { key: 'pnr-short-roll', vars: { handler: name(w, P.roles.BH) } }, 'run', 'ball'));
      return;
    }
    case 'seal': {
      // A smaller defender on him: pin him on his back on the way to the rim and call for it.
      const mine = Object.values(c.M.rel).find((r) => !r.off && r.man === sc)?.id;
      if (mine && distToRim(sp) < 3.4) {
        const dp = posA(w, mine);
        const sealAt = add(dp, norm(sub(RIM, dp)), 0.62);
        c.O('SC', I(sealAt, { key: 'pnr-seal', vars: { man: name(w, mine) } }, 'run', 'ball', 'post'));
        return;
      }
      c.O('SC', I(V(Math.sign(hp.x || s) * 1.4, 2.4), { key: 'pnr-seal-dive', vars: { handler: name(w, P.roles.BH) } }, 'sprint', 'ball'));
      return;
    }
    default: {
      // Roll: open the hips to the ball, sprint to the rim on the ball side of his defender,
      // staying in the passing window.
      const lane = V(clamp(hp.x * 0.25, -0.9, 0.9) + s * 0.25, 1.9);
      const why = action === 'slip' ? 'pnr-slip' : 'pnr-roll';
      c.O('SC', I(distToRim(sp) < 2.2 ? toward(RIM, hp, 1.0) : lane, { key: why, vars: { handler: name(w, P.roles.BH) } }, 'sprint', 'ball'));
    }
  }
}

function pnrChoices(c: Ctx, action: string): Choice[] {
  const { w, P } = c;
  const bh = w.byId[P.roles.BH];
  const sc = P.roles.SC;
  const B = defBoard(w);
  const mis = B.mismatch && B.mismatch.big === sc;
  const bias: Record<string, number> = { hold: -0.12, [`pass-${sc}`]: action === 'short' ? 0.15 : mis ? 0.12 : 0.05 };
  // Against a switch, the handler has a big on him: attack him.
  if (P.data.swapped && P.droles.SD && w.byId[P.droles.SD].def.attrs.speed < bh.def.attrs.speed - 10) bias.drive = 0.04;
  const opts = handlerOptions(w, bh, bias) as RawOpt[];
  const tag = P.droles.TAG;
  const tagMan = tag ? c.M.rel[tag]?.man : undefined;
  return toChoices(w, P.roles.BH, opts, (o) => {
    if (o.kind === 'pass' && o.to === sc) {
      const sp = posA(w, sc);
      if (action === 'pop') return { label: { en: `Pass to the popper ${name(w, sc)}`, fr: `Passe au poseur écarté ${name(w, sc)}` }, pass: 'chest' };
      if (action === 'short') return { label: { en: `Short roll to ${name(w, sc)} (4 on 3)`, fr: `Short roll vers ${name(w, sc)} (4 contre 3)` }, pass: 'bounce' };
      if (mis) return { label: { en: `Feed the mismatch: ${name(w, sc)} in the post`, fr: `Servir le mismatch : ${name(w, sc)} au poste` }, pass: 'bounce', detail: { en: 'A smaller defender is on him: post entry and finish over the top.', fr: 'Un défenseur plus petit est sur lui : entrée au poste et finition par-dessus.' } };
      const lob = distToRim(sp) < 2.6 && o.ev > 1.1;
      return lob ? { label: { en: `Lob to the roller ${name(w, sc)}`, fr: `Lob au rouleur ${name(w, sc)}` }, pass: 'lob' } : { label: { en: `Pocket pass to the roller ${name(w, sc)}`, fr: `Passe à terre au rouleur ${name(w, sc)}` }, pass: 'pocket' };
    }
    if (o.kind === 'pass' && o.to === tagMan) return { label: { en: `Skip to ${name(w, o.to!)}: the low man left him`, fr: `Passe croisée à ${name(w, o.to!)} : le dernier défenseur l’a quitté` }, pass: 'skip' };
    if (o.kind === 'shoot') {
      const drop = P.coverage === 'drop' && !P.data.swapped;
      if (drop) return { label: { en: 'Pull-up over the drop', fr: 'Tir arrêté au-dessus du drop' } };
    }
    if (o.kind === 'drive' && P.data.swapped) return { label: { en: `Attack the switch (${o.side})`, fr: `Attaquer le changement (${o.side})` } };
    return {};
  });
}

function readText(c: Ctx, action: string): Bi {
  const { w, P } = c;
  const nav = P.data.nav as string | undefined;
  const parts: Bi[] = [];
  if (P.coverage === 'ice') parts.push({ en: 'They iced it: the screen was taken away and the big waits low.', fr: 'Ils ont joué ICE : l’écran est refusé et l’intérieur attend en bas.' });
  else if (nav === 'stuck') parts.push({ en: 'His man got stuck on the screen: late switch, a guard is on the big.', fr: 'Son défenseur est resté bloqué : changement tardif, un arrière est sur l’intérieur.' });
  else if (nav === 'switch') parts.push({ en: 'They switched: a big is on the handler and a guard on the screener.', fr: 'Ils ont changé : un grand sur le porteur, un arrière sur le poseur.' });
  else if (P.coverage === 'drop') parts.push({ en: 'Drop: the big sits back in the paint and the guard chases from behind.', fr: 'Drop : l’intérieur reste dans la raquette et l’arrière poursuit par derrière.' });
  else if (P.coverage === 'hedge') parts.push({ en: 'Hedge: the big jumped out high; the roller is behind him.', fr: 'Hedge : l’intérieur est sorti haut ; le rouleur est dans son dos.' });
  else if (P.coverage === 'zone') parts.push({ en: 'Against the zone, the screen moves the zone: find the gap it opens.', fr: 'Contre la zone, l’écran fait bouger la zone : trouver l’espace qu’il ouvre.' });
  else if (P.coverage === 'blitz') parts.push({ en: 'Blitz: two defenders on the ball. Someone is open behind the trap.', fr: 'Prise à deux : deux défenseurs sur le ballon. Quelqu’un est libre derrière.' });
  if (P.data.tagged) parts.push({ en: 'The low man stepped in to tag the roller: his corner is open.', fr: 'Le dernier défenseur est venu toucher le rouleur : son corner est libre.' });
  if (action === 'pop') parts.push({ en: `${name(w, P.roles.SC)} popped behind the arc.`, fr: `${name(w, P.roles.SC)} s’est écarté derrière l’arc.` });
  return { en: parts.map((p) => p.en).join(' '), fr: parts.map((p) => p.fr).join(' ') };
}

/** Execute the handler's choice through the engine (shot, pass, drive or hold). */
function runChoice(c: Ctx, pick: Choice) {
  const { w, r, P } = c;
  const bh = w.byId[P.roles.BH];
  const opts = handlerOptions(w, bh) as RawOpt[];
  const raw: RawOpt = { kind: pick.kind === 'move' ? 'hold' : pick.kind, ev: pick.ev, to: pick.to, side: pick.side, why: { key: pick.kind === 'pass' ? 'pass' : pick.kind, vars: {} } };
  const match = opts.find((o) => o.kind === raw.kind && o.to === raw.to && o.side === raw.side);
  execute(w, r, bh, (match ?? raw) as never, opts as never, pick.pass);
}

/** The extra roles of the richer plays: the second big (Horns, twist, double drag), the back screener (Spain), the ram screener. */
function extras(c: Ctx, phase: 'setup' | 'use' | 'read') {
  const { w, P } = c;
  const s = P.side;
  const v = P.variant;
  const sd = P.droles.SD;
  const H = P.roles.BH;
  if (P.roles.SC2 && holder(w) !== P.roles.SC2) {
    const sc2 = P.roles.SC2;
    if (P.data.twisted) {
      // He set the first screen: now he rolls while the second one is used.
      c.O(sc2, I(V(clamp(c.pos('BH').x * 0.2, -0.8, 0.8), 1.9), { key: 'pnr-roll', vars: { handler: name(w, H) } }, 'sprint', 'ball'));
    } else if (v === 'doubleDrag') {
      const first = (P.data.screen as Vec2) ?? c.pos('SC');
      c.O(sc2, I(add(first, V(s * 1.6, -0.7)), { key: 'pnr-second-screen', vars: { for: name(w, H) } }, 'run', 'ball', 'screen'));
    } else if (phase === 'setup') c.O(sc2, I(V(-s * 2.2, 6.4), { key: 'horns-elbow', vars: { handler: name(w, H) } }, 'jog'));
    else if (v === 'horns') c.O(sc2, I(V(-s * 2.6, 8.8), { key: 'horns-pop', vars: { handler: name(w, H) } }, 'run'));
    else c.O(sc2, I(V(-s * 2.2, 6.4), { key: 'horns-elbow', vars: { handler: name(w, H) } }, 'walk'));
  }
  if (P.roles.BACK && holder(w) !== P.roles.BACK) {
    const back = P.roles.BACK;
    if (phase === 'setup' || !sd) c.O(back, I(V(0, 4.5), { key: 'spain-wait', vars: { screener: name(w, P.roles.SC) } }, 'jog'));
    else {
      const backAt = P.data.backAt as number | undefined;
      const sdp = posA(w, sd);
      if (backAt === undefined) {
        // Into the back of the big's defender, between him and the rim.
        const at = add(sdp, norm(sub(RIM, sdp)), 0.65);
        c.O(back, I(at, { key: 'spain-back-screen', vars: { man: name(w, sd), screener: name(w, P.roles.SC) } }, 'run', sdp, 'screen'));
        if (dist(c.pos(back), at) < 0.6) {
          P.data.backAt = w.t;
          c.say(back, { en: 'Spain', fr: 'Spain' });
        }
      } else if (w.t - backAt < 0.7) {
        c.O(back, I(c.pos(back), { key: 'spain-back-screen', vars: { man: name(w, sd), screener: name(w, P.roles.SC) } }, 'walk', sdp, 'screen'));
        if (!P.data.swapped) c.D(sd, I(sdp, { key: 'spain-screened', vars: { man: name(w, back) } }, 'walk'));
      } else c.O(back, I(V(-s * 0.4, 8.9), { key: 'spain-pop', vars: { handler: name(w, H) } }, 'run'));
    }
  }
  if (P.roles.RAM && P.data.ramDone) {
    const since = w.t - Number(P.data.ramAt);
    const rs = P.data.ramSpot as Vec2;
    if (since < 0.9) {
      c.O('RAM', I(rs, { key: 'ram-screen', vars: { for: name(w, P.roles.SC) } }, 'walk', 'ball', 'screen'));
      if (sd) c.D(sd, I(add(rs, norm(sub(RIM, rs)), 0.7), { key: 'ram-screened', vars: { man: name(w, P.roles.RAM) } }, 'walk'));
    } else delete P.roles.RAM; // back to spacing
  }
}
