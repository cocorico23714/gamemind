/**
 * Read families. Each family is one basketball situation written once, then played
 * out with different personnel, sides of the floor and help structures. The engine
 * grades every variation from positions and numbers, so the right answer genuinely
 * changes from one variation to the next: that is the lesson.
 */
import type { Bi, DecisionOption, Model, PlayerDef, Scenario, SpotRef, Vec2 } from '@/engine/types';
import { spot } from '@/engine/court';
import { P, ROLE, b, driveSplits, type PArgs } from '../kit';

/* ---------------- shared helpers ---------------- */

const FIRST = ['Amadou', 'Bastien', 'Caleb', 'Dario', 'Elijah', 'Fodé', 'Gaspard', 'Hugo', 'Idris', 'Jonas', 'Kofi', 'Luca', 'Malik', 'Nathan', 'Omar', 'Pierre', 'Quentin', 'Rayan', 'Samuel', 'Tariq', 'Ugo', 'Victor', 'Wilfried', 'Xavier', 'Yann', 'Zack', 'Aleks', 'Bilal', 'Cédric', 'Diego', 'Enzo', 'Felix', 'Gabin', 'Hamid', 'Isaac', 'Jules', 'Kylian', 'Léon', 'Marius', 'Noah', 'Oscar', 'Paolo', 'Rémi', 'Sékou', 'Théo', 'Uriel', 'Vadim', 'Wesley', 'Yanis', 'Ziad'];
const LAST = ['Abena', 'Bouchard', 'Camara', 'Delacroix', 'Ekwueme', 'Fofana', 'Gueye', 'Hartmann', 'Ilunga', 'Jovanović', 'Kanté', 'Lindqvist', 'Mbeki', 'Nkosi', 'Okonjo', 'Pereira', 'Quaresma', 'Roussel', 'Sangaré', 'Tchoumi', 'Umeh', 'Valdés', 'Wagner', 'Yeboah', 'Zidi', 'Achterberg', 'Bamba', 'Coulibaly', 'Dembélé', 'Etoundi', 'Ferreira', 'Garnier', 'Haidara', 'Ibekwe', 'Jallow', 'Kouassi', 'Lefort', 'Mendy', 'Ndongo', 'Ouattara', 'Petrov', 'Rossi', 'Sissoko', 'Traoré', 'Ulloa', 'Vidal', 'Woods', 'Yao', 'Zeller', 'Ekotto'];

function namer(seed: number) {
  let i = seed * 7;
  const used = new Set<string>();
  return () => {
    for (;;) {
      const n = `${FIRST[(i * 13 + 5) % FIRST.length]} ${LAST[(i * 17 + 3) % LAST.length]}`;
      i++;
      if (!used.has(n)) {
        used.add(n);
        return n;
      }
    }
  };
}

const flip = (ref: SpotRef, side: 'left' | 'right'): Vec2 => {
  const p = spot(ref);
  return side === 'right' ? p : { x: -p.x, z: p.z };
};
const pct = (p: number) => `${Math.round(p * 100)}%`;
type Side = 'left' | 'right';
const SIDE_NAME: Record<Side, Bi> = { left: b('left', 'gauche'), right: b('right', 'droite') };

function roster(seed: number, o: Partial<Record<'o1' | 'o2' | 'o3' | 'o4' | 'o5' | 'd1' | 'd2' | 'd3' | 'd4' | 'd5', Partial<PArgs>>>, user: string): PlayerDef[] {
  const next = namer(seed);
  const base: PArgs[] = [
    { id: 'o1', team: 'O', pos: 'PG', name: '', number: 3, role: ROLE.handler },
    { id: 'o2', team: 'O', pos: 'SG', name: '', number: 11, role: ROLE.wingShooter, model: { catchShoot3: 0.36 } },
    { id: 'o3', team: 'O', pos: 'SF', name: '', number: 7, role: ROLE.cornerShooter, model: { catchShoot3: 0.36 } },
    { id: 'o4', team: 'O', pos: 'PF', name: '', number: 24, role: ROLE.cornerShooter, model: { catchShoot3: 0.34 } },
    { id: 'o5', team: 'O', pos: 'C', name: '', number: 15, role: ROLE.roller },
    { id: 'd1', team: 'D', pos: 'PG', name: '', number: 4, role: ROLE.onball, guards: 'o1' },
    { id: 'd2', team: 'D', pos: 'SG', name: '', number: 2, role: ROLE.wingD, guards: 'o2' },
    { id: 'd3', team: 'D', pos: 'SF', name: '', number: 21, role: ROLE.wingD, guards: 'o3' },
    { id: 'd4', team: 'D', pos: 'PF', name: '', number: 32, role: ROLE.low, guards: 'o4' },
    { id: 'd5', team: 'D', pos: 'C', name: '', number: 50, role: ROLE.rim, guards: 'o5' },
  ];
  return base.map((p) => {
    const over = o[p.id as keyof typeof o] ?? {};
    return P({ ...p, ...over, name: over.name ?? (p.id === user && p.team === 'D' ? 'You' : next()), role: p.id === user ? ROLE.you : over.role ?? p.role, a: { ...(over.a ?? {}) }, model: over.model ?? p.model } as PArgs);
  });
}

function opt(id: string, en: string, fr: string, action: DecisionOption['action'], insEn: string, insFr: string, concepts: string[] = [], next?: string): DecisionOption {
  return { id, label: b(en, fr), action, insight: b(insEn, insFr), concepts, next };
}

/* ======================= DEFENSE ======================= */

/* ---------- Closeouts: shooter archetypes × spots ---------- */

const ARCH = {
  sniper: { en: 'sniper', fr: 'sniper', a: { three: 92, handle: 42, finishing: 52, iq: 72 }, m: { catchShoot3: 0.44 }, tEn: '44% catch-and-shoot, rarely puts it on the floor', tFr: '44 % en catch-and-shoot, met rarement la balle au sol' },
  slasher: { en: 'slasher', fr: 'pénétrateur', a: { three: 56, handle: 86, finishing: 84, iq: 70 }, m: { catchShoot3: 0.31 }, tEn: '31% from three, attacks every closeout', tFr: '31 % à 3 points, attaque chaque closeout' },
  twoWay: { en: 'shooter-driver', fr: 'shooteur-pénétrateur', a: { three: 84, handle: 78, finishing: 74, iq: 76 }, m: { catchShoot3: 0.4 }, tEn: '40% from three and a strong first step', tFr: '40 % à 3 points et un premier pas rapide' },
  reluctant: { en: 'reluctant shooter', fr: 'shooteur hésitant', a: { three: 40, handle: 50, finishing: 62, iq: 58 }, m: { catchShoot3: 0.27 }, tEn: '27% from three, hesitates on the catch', tFr: '27 % à 3 points, hésite à la réception' },
  faker: { en: 'pump-faker', fr: 'spécialiste de la feinte', a: { three: 76, handle: 70, finishing: 70, iq: 92 }, m: { catchShoot3: 0.38 }, tEn: '38% from three, lives on the pump fake', tFr: '38 % à 3 points, vit de la feinte de tir' },
} as const;
type Arch = keyof typeof ARCH;

const CLOSE_SPOTS: { key: string; ref: SpotRef; side: Side; en: string; fr: string; from: Vec2; passer: SpotRef }[] = [
  { key: 'rc', ref: 'rightCorner', side: 'right', en: 'right corner', fr: 'corner droit', from: { x: 3.2, z: 2.4 }, passer: 'leftWing' },
  { key: 'lc', ref: 'leftCorner', side: 'left', en: 'left corner', fr: 'corner gauche', from: { x: -3.2, z: 2.4 }, passer: 'rightWing' },
  { key: 'rw', ref: 'rightWing', side: 'right', en: 'right wing', fr: 'aile droite', from: { x: 2.4, z: 4.2 }, passer: 'leftSlot' },
  { key: 'lw', ref: 'leftWing', side: 'left', en: 'left wing', fr: 'aile gauche', from: { x: -2.4, z: 4.2 }, passer: 'rightSlot' },
  { key: 'rs', ref: 'rightSlot', side: 'right', en: 'right slot', fr: 'slot droit', from: { x: 1.2, z: 5.4 }, passer: 'leftCorner' },
  { key: 'ls', ref: 'leftSlot', side: 'left', en: 'left slot', fr: 'slot gauche', from: { x: -1.2, z: 5.4 }, passer: 'rightCorner' },
];

function closeout(arch: Arch, sp: (typeof CLOSE_SPOTS)[number], i: number): Scenario {
  const A = ARCH[arch];
  const tier = arch === 'sniper' || arch === 'slasher' ? 3 : arch === 'faker' ? 7 : 6;
  const mir = (r: SpotRef) => flip(r, sp.side);
  const players = roster(100 + i, {
    o1: { a: { passing: 80 } },
    o3: { role: ROLE.cornerShooter, a: A.a, model: A.m, tendencies: [b(A.tEn, A.tFr)] },
    d5: { a: { rimProtect: 82 } },
  }, 'd3');
  const s: Scenario = {
    id: `gen-closeout-${arch.toLowerCase()}-${sp.key}`,
    mode: 'defense',
    tier,
    title: b(`Close out on a ${A.en}: ${sp.en}`, `Closeout sur un ${A.fr} : ${sp.fr}`),
    summary: b(`The ball swings to the ${sp.en} while you help in the lane. Read his profile before you run at him.`, `La balle part vers le ${sp.fr} pendant que vous aidez dans la raquette. Lisez son profil avant de sortir sur lui.`),
    situation: b('Ball reversal after a paint touch.', 'Renversement après une entrée dans la raquette.'),
    clock: { quarter: 2, game: '4:40', shot: 11, score: [41, 43] },
    user: 'd3',
    players,
    start: { o1: sp.passer, d3: sp.from },
    startBall: 'o1',
    setup: [{ op: 'pass', from: 'o1', to: 'o3', pass: 'skip' }],
    first: 'catch',
    decisions: {
      catch: {
        id: 'catch',
        prompt: b(`The pass is in the air to the ${sp.en}. How do you close out?`, `La passe part vers le ${sp.fr}. Comment faites-vous votre closeout ?`),
        ball: 'o3',
        offense: { o1: sp.passer, o2: mir('top'), o3: sp.ref, o4: mir(sp.key.endsWith('c') ? 'leftCorner' : 'leftWing'), o5: mir('leftDunker') },
        defense: {
          d1: { role: 'onball' },
          d2: { role: 'help', help: mir({ x: 1.4, z: 7.0 }) },
          d3: { role: 'help', at: sp.from },
          d4: { role: 'help', help: mir({ x: -2.4, z: 2.6 }) },
          d5: { role: 'rim', help: mir({ x: 0.4, z: 1.9 }) },
        },
        options: [
          opt('hard', 'Sprint, high hands, take away the shot', 'Sprint, mains hautes, enlever le tir', { kind: 'closeout', style: 'hard' }, `He shoots ${pct(A.m.catchShoot3)} on the catch. A hard closeout takes the shot away and gives him a driving lane (handle ${A.a.handle}).`, `Il tire à ${pct(A.m.catchShoot3)} à la réception. Un closeout agressif enlève le tir et ouvre la pénétration (dribble ${A.a.handle}).`, ['closeouts', 'shot-contests']),
          opt('short', 'Short, choppy closeout', 'Closeout court, petits pas', { kind: 'closeout', style: 'short' }, 'Arrive balanced with a hand up: you give some space on the shot and keep him in front.', 'Arrivez équilibré, une main levée : vous laissez un peu d’espace au tir et le gardez devant vous.', ['closeouts', 'defensive-footwork']),
          opt('flyby', 'Fly by to block it', 'Fly-by pour contrer', { kind: 'closeout', style: 'flyby' }, `A fly-by beats a hesitant shooter and loses to a smart one: his IQ rating is ${A.a.iq}.`, `Un fly-by bat un shooteur hésitant et perd contre un joueur malin : son QI est noté ${A.a.iq}.`, ['closeouts']),
          opt('stay', 'Stay in the lane', 'Rester dans la raquette', { kind: 'closeout', style: 'stay' }, 'Staying keeps the lane crowded and leaves the shot open.', 'Rester garde la raquette fermée et laisse le tir ouvert.', ['help-and-recover']),
        ],
      },
    },
    concepts: ['closeouts', 'help-and-recover', 'opponent-scouting'],
  };
  return s;
}

/* ---------- Force direction: drive splits × help structures ---------- */

const SPLITS = {
  leftStrong: { en: 'strong going left', fr: 'fort à gauche', drive: { left: { fg: 0.62, tov: 0.08, pullup: 0.45 }, right: { fg: 0.36, tov: 0.15, pullup: 0.3 } }, s: { ppgL: 8.5, ppgR: 3.2, fgL: 0.62, fgR: 0.36, puL: 0.45, puR: 0.3, toL: 0.08, toR: 0.15 } },
  rightStrong: { en: 'strong going right', fr: 'fort à droite', drive: { left: { fg: 0.38, tov: 0.14, pullup: 0.31 }, right: { fg: 0.6, tov: 0.07, pullup: 0.44 } }, s: { ppgL: 3.6, ppgR: 7.9, fgL: 0.38, fgR: 0.6, puL: 0.31, puR: 0.44, toL: 0.14, toR: 0.07 } },
  balanced: { en: 'balanced', fr: 'équilibré', drive: { left: { fg: 0.5, tov: 0.1, pullup: 0.4 }, right: { fg: 0.52, tov: 0.1, pullup: 0.39 } }, s: { ppgL: 5.6, ppgR: 6.0, fgL: 0.5, fgR: 0.52, puL: 0.4, puR: 0.39, toL: 0.1, toR: 0.1 } },
} as const;
type SplitKey = keyof typeof SPLITS;

const HELP = {
  rimRight: { en: 'rim protector on the right block', fr: 'protecteur du cercle au poste bas droit', o5: 'rightBlock' as SpotRef, d5help: { x: 1.6, z: 2.4 }, cornerShooter: 0.34 },
  rimLeft: { en: 'rim protector on the left block', fr: 'protecteur du cercle au poste bas gauche', o5: 'leftBlock' as SpotRef, d5help: { x: -0.6, z: 2.6 }, cornerShooter: 0.34 },
  eliteCorner: { en: 'rim protector left, 44% shooter in the right corner', fr: 'protecteur à gauche, shooteur à 44 % dans le corner droit', o5: 'leftBlock' as SpotRef, d5help: { x: 0.2, z: 3.2 }, cornerShooter: 0.44 },
  emptyPaint: { en: 'five-out: no rim protector', fr: 'five-out : pas de protecteur du cercle', o5: 'leftWing' as SpotRef, d5help: { x: -2.4, z: 4.6 }, cornerShooter: 0.37 },
} as const;
type HelpKey = keyof typeof HELP;

function forceRead(split: SplitKey, help: HelpKey, i: number): Scenario {
  const S = SPLITS[split];
  const H = HELP[help];
  const fiveOut = help === 'emptyPaint';
  const players = roster(200 + i, {
    o2: { role: ROLE.handler, a: { handle: 80, passing: 64 }, model: { drive: S.drive, catchShoot3: 0.35, pullup3: 0.31 }, scouting: driveSplits(S.s) },
    o3: { model: { catchShoot3: H.cornerShooter }, a: { three: H.cornerShooter > 0.4 ? 88 : 70 } },
    o5: fiveOut ? { a: { three: 70 }, model: { catchShoot3: 0.35 } } : { a: { three: 10 }, model: { catchShoot3: 0.12 } },
    d2: { a: { perimeterD: 70 }, model: { stopDrive: { left: 0.52, right: 0.56 } } },
    d5: { a: { rimProtect: fiveOut ? 60 : 92 } },
  }, 'd2');
  return {
    id: `gen-force-${split.toLowerCase()}-${help.toLowerCase()}`,
    mode: 'defense',
    tier: help === 'eliteCorner' || help === 'emptyPaint' ? 7 : 3,
    title: b(`Which way? ${S.en.replace(/^./, (c) => c.toUpperCase())}, ${H.en}`, `Quel côté ? ${S.fr.replace(/^./, (c) => c.toUpperCase())}, ${H.fr}`),
    summary: b(`You guard a scorer who is ${S.en}. The help is set up as: ${H.en}. Send him where the numbers and the help agree.`, `Vous défendez un marqueur ${S.fr}. L’aide est en place : ${H.fr}. Envoyez-le là où les chiffres et l’aide sont d’accord.`),
    situation: b('Isolation on the right wing.', 'Isolation sur l’aile droite.'),
    clock: { quarter: 4, game: '4:02', shot: 15, score: [77, 75] },
    user: 'd2',
    players,
    start: { o2: { x: 6.2, z: 8.0 } },
    startBall: 'o1',
    setup: [{ op: 'pass', from: 'o1', to: 'o2' }],
    first: 'iso',
    decisions: {
      iso: {
        id: 'iso',
        prompt: b('He squares up on the wing. Which way do you force him?', 'Il se met face au panier sur l’aile. De quel côté le forcez-vous ?'),
        ball: 'o2',
        offense: { o1: 'top', o2: 'rightWing', o3: 'rightCorner', o4: 'leftWing', o5: H.o5 },
        defense: {
          d1: { role: 'nail', help: { x: 0.8, z: 6.4 } },
          d2: { role: 'onball' },
          d3: { role: 'stay' },
          d4: { role: 'help', help: { x: -3.0, z: 5.0 } },
          d5: { role: 'rim', help: H.d5help },
        },
        driveTargets: { left: 'rightGap', right: { x: 4.4, z: 1.7 } },
        options: [
          opt('left', 'Force him left, to the middle', 'Le forcer à gauche, vers le milieu', { kind: 'force', side: 'left' }, `Going left he shoots ${pct(S.drive.left.fg)}. Check who is waiting in the middle before you give it to him.`, `À gauche il tire à ${pct(S.drive.left.fg)}. Vérifiez qui attend au milieu avant de lui donner ce côté.`, ['on-ball-defense', 'help-defense']),
          opt('right', 'Force him right, baseline', 'Le forcer à droite, ligne de fond', { kind: 'force', side: 'right' }, `Going right he shoots ${pct(S.drive.right.fg)}. Baseline help usually comes from the corner, which frees that shooter.`, `À droite il tire à ${pct(S.drive.right.fg)}. L’aide côté ligne de fond vient souvent du corner, ce qui libère ce shooteur.`, ['no-middle-defense', 'help-defense']),
          opt('straight', 'Play him straight up', 'Le défendre de face', { kind: 'force', side: 'straight' }, 'No shade lets him choose his better side.', 'Sans orientation, il choisit son meilleur côté.', ['defensive-stance']),
        ],
      },
    },
    concepts: ['on-ball-defense', 'help-defense', 'opponent-scouting', 'recognizing-offensive-tendencies'],
  };
}

/* ---------- Pick-and-roll coverage: handler × roller ---------- */

const HANDLERS = {
  pullup: { en: 'pull-up shooter', fr: 'shooteur après dribble', a: { three: 88, handle: 86, passing: 70 }, m: { pullup3: 0.4, pullup2: 0.47 } },
  driver: { en: 'downhill driver', fr: 'pénétrateur puissant', a: { three: 50, handle: 84, passing: 64, finishing: 84 }, m: { pullup3: 0.28, pullup2: 0.4 } },
  passer: { en: 'pass-first point guard', fr: 'meneur passeur', a: { three: 66, handle: 82, passing: 92 }, m: { pullup3: 0.33, pullup2: 0.42 } },
  nonShooter: { en: 'non-shooting handler', fr: 'porteur non-shooteur', a: { three: 30, handle: 76, passing: 72, mid: 40 }, m: { pullup3: 0.22, pullup2: 0.34 } },
} as const;
const ROLLERS = {
  lob: { en: 'lob finisher', fr: 'finisseur en alley-oop', a: { passing: 36, finishing: 88, three: 10 }, m: { rollFinish: 0.75, catchShoot3: 0.1 } },
  popper: { en: 'pick-and-pop big', fr: 'intérieur shooteur', a: { passing: 58, finishing: 70, three: 84 }, m: { rollFinish: 0.62, catchShoot3: 0.39 } },
  playmaker: { en: 'playmaking big', fr: 'intérieur passeur', a: { passing: 86, finishing: 72, three: 40 }, m: { rollFinish: 0.64, catchShoot3: 0.26 } },
} as const;

function coverageRead(h: keyof typeof HANDLERS, r: keyof typeof ROLLERS, i: number): Scenario {
  const H = HANDLERS[h];
  const R = ROLLERS[r];
  const mobile = i % 2 === 0;
  const players = roster(300 + i, {
    o1: { a: H.a, model: H.m, tendencies: [b(`${H.en.replace(/^./, (c) => c.toUpperCase())}: ${pct(H.m.pullup3)} pull-up threes`, `${H.fr.replace(/^./, (c) => c.toUpperCase())} : ${pct(H.m.pullup3)} à 3 pts après dribble`)] },
    o5: { a: R.a, model: R.m, tendencies: [b(`${R.en.replace(/^./, (c) => c.toUpperCase())}: passing ${R.a.passing}`, `${R.fr.replace(/^./, (c) => c.toUpperCase())} : passe ${R.a.passing}`)] },
    d1: { heightCm: 186 },
    d5: { a: mobile ? { perimeterD: 70, speed: 74, rimProtect: 74 } : { perimeterD: 46, speed: 54, rimProtect: 88 }, strengths: [mobile ? b('Mobile: comfortable in space', 'Mobile : à l’aise en espace') : b('Elite rim protector, slow feet', 'Protecteur d’élite, pieds lents')] },
  }, 'd5');
  return {
    id: `gen-coverage-${h.toLowerCase()}-${r}`,
    mode: 'defense',
    tier: 6,
    title: b(`Coverage call: ${H.en} with a ${R.en}`, `Choix de défense : ${H.fr} avec un ${R.fr}`),
    summary: b(`High pick-and-roll. You are the ${mobile ? 'mobile' : 'slow-footed'} center. Match the coverage to the two players in the action.`, `Pick-and-roll axial. Vous êtes le pivot ${mobile ? 'mobile' : 'lent'}. Adaptez la défense aux deux joueurs de l’action.`),
    situation: b('High pick-and-roll at the top of the key.', 'Pick-and-roll en haut de la raquette.'),
    clock: { quarter: 2, game: '6:15', shot: 17, score: [30, 28] },
    user: 'd5',
    players,
    start: { o5: 'highPost' },
    setup: [{ op: 'screen', id: 'o5', at: { x: 0.9, z: 8.2 } }],
    first: 'screen',
    decisions: {
      screen: {
        id: 'screen',
        prompt: b('The screen is coming. Your coverage?', 'L’écran arrive. Votre défense ?'),
        ball: 'o1',
        offense: { o1: 'top', o2: 'leftWing', o3: 'rightCorner', o4: 'leftCorner', o5: { x: 0.9, z: 8.2 } },
        defense: {
          d1: { role: 'onball' },
          d2: { role: 'help', help: { x: -3.6, z: 5.6 } },
          d3: { role: 'low', help: { x: 3.2, z: 2.0 } },
          d4: { role: 'low', help: { x: -2.6, z: 1.8 } },
          d5: { role: 'help', at: { x: 0.6, z: 7.0 } },
        },
        options: [
          opt('drop', 'Drop', 'Drop', { kind: 'coverage', coverage: 'drop' }, `Drop gives up the pull-up: ${pct(H.m.pullup3)} from three, ${pct(H.m.pullup2)} from mid-range.`, `Le drop concède le tir après dribble : ${pct(H.m.pullup3)} à 3 points, ${pct(H.m.pullup2)} à mi-distance.`, ['drop-coverage']),
          opt('hedge', 'Hedge and recover', 'Hedge puis retour', { kind: 'coverage', coverage: 'hedge' }, 'A hedge needs your feet to recover before the roller gets behind you.', 'Le hedge exige que vos appuis reviennent avant que le rouleur passe derrière vous.', ['hedging']),
          opt('blitz', 'Blitz', 'Blitz', { kind: 'coverage', coverage: 'blitz' }, `A blitz makes the roller decide in a 4-on-3. His passing: ${R.a.passing}.`, `Le blitz fait décider le rouleur en 4 contre 3. Sa passe : ${R.a.passing}.`, ['blitzing', 'short-rolls']),
          opt('switch', 'Switch', 'Changer', { kind: 'coverage', coverage: 'switch' }, 'Switching keeps the ball in front if you can guard him in space, and leaves a guard on the roller.', 'Changer garde la balle devant si vous tenez le porteur en espace, et laisse un arrière sur le rouleur.', ['switching', 'mismatches']),
        ],
      },
    },
    concepts: ['advanced-pick-and-roll-coverage', 'pick-and-roll', 'drop-coverage', 'blitzing'],
  };
}

/* ---------- Low man: roller × corner shooter × side ---------- */

function lowManRead(rollFinish: number, cs: number, side: Side, i: number): Scenario {
  const m = (r: SpotRef) => flip(r, side);
  const players = roster(400 + i, {
    o1: { a: { passing: 82, handle: 84 } },
    o4: { model: { catchShoot3: cs }, a: { three: Math.round(cs * 200) } },
    o5: { model: { rollFinish }, a: { finishing: Math.round(rollFinish * 115) } },
  }, 'd4');
  const ux = side === 'right' ? -1 : 1; // the action happens on the opposite side
  return {
    id: `gen-lowman-${Math.round(rollFinish * 100)}-${Math.round(cs * 100)}-${side}`,
    mode: 'defense',
    tier: 6,
    title: b(`Low man: ${pct(rollFinish)} roller, ${pct(cs)} corner shooter`, `Low man : rouleur à ${pct(rollFinish)}, shooteur du corner à ${pct(cs)}`),
    summary: b(`The handler turned the corner. The roller is diving. Your man shoots ${pct(cs)} from the ${SIDE_NAME[side].en} corner.`, `Le porteur a passé l’écran. Le rouleur plonge. Votre joueur tire à ${pct(cs)} depuis le corner ${SIDE_NAME[side].fr}.`),
    situation: b('Side pick-and-roll, weak-side low man.', 'Pick-and-roll latéral, low man côté faible.'),
    clock: { quarter: 3, game: '2:22', shot: 12, score: [64, 66] },
    user: 'd4',
    players,
    start: { o1: m('leftWing'), o5: { x: 3.4 * ux * -1, z: 6.8 }, d1: { x: 4.6 * -ux, z: 5.6 }, d5: { x: 2.8 * -ux, z: 5.6 } },
    setup: [{ op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 1.8 * -ux, z: 5.0 } }, { op: 'move', id: 'o5', to: { x: 0.5 * -ux, z: 3.1 }, anim: 'run' }] }],
    first: 'roll',
    decisions: {
      roll: {
        id: 'roll',
        prompt: b('The roller is free in the lane. What do you do?', 'Le rouleur est libre dans la raquette. Que faites-vous ?'),
        ball: 'o1',
        offense: { o1: { x: 1.8 * -ux, z: 5.0 }, o2: m('rightWing'), o3: m('leftCorner'), o4: m('rightCorner'), o5: { x: 0.4 * -ux, z: 3.0 } },
        defense: {
          d1: { role: 'onball', at: { x: 3.0 * -ux, z: 5.8 } },
          d2: { role: 'help', help: m({ x: 3.4, z: 4.6 }) },
          d3: { role: 'help', help: m({ x: -4.6, z: 2.4 }) },
          d4: { role: 'low', help: m({ x: 4.6, z: 1.4 }) },
          d5: { role: 'help', at: { x: 2.4 * -ux, z: 4.6 } },
        },
        options: [
          opt('tag', 'Tag the roller, then recover', 'Toucher le rouleur, puis revenir', { kind: 'lowman', action: 'tag' }, `The roller finishes ${pct(rollFinish)}. A tag slows him and buys time to get back to a ${pct(cs)} shooter.`, `Le rouleur finit à ${pct(rollFinish)}. Le tag le ralentit et vous laisse le temps de revenir sur un shooteur à ${pct(cs)}.`, ['tagging', 'low-man-responsibilities']),
          opt('stay', 'Stay home', 'Rester sur votre joueur', { kind: 'lowman', action: 'stay' }, 'Staying home bets that the handler cannot hit the roller.', 'Rester, c’est parier que le porteur ne trouvera pas le rouleur.', ['help-defense']),
          opt('sink', 'Sink fully to the rim', 'Fermer complètement le cercle', { kind: 'lowman', action: 'sink' }, `Sinking takes the roll away and leaves a ${pct(cs)} shooter alone.`, `Fermer enlève le roll et laisse seul un shooteur à ${pct(cs)}.`, ['help-and-recover']),
          opt('stunt', 'Stunt and stay attached', 'Feinter l’aide et rester', { kind: 'lowman', action: 'stunt' }, 'A stunt slows a dribbler, not a roller already moving.', 'Une feinte ralentit un dribbleur, pas un rouleur déjà lancé.', ['stunt']),
        ],
      },
    },
    concepts: ['low-man-responsibilities', 'tagging', 'x-out-rotations'],
  };
}

/* ---------- The open big at the top of the key ---------- */

function stretchRead(cs: number, handle: number, rimBehind: boolean, i: number): Scenario {
  const players = roster(500 + i, {
    o1: { a: { handle: 86, finishing: 80 }, model: { drive: { left: { fg: 0.6, tov: 0.08, pullup: 0.42 }, right: { fg: 0.58, tov: 0.08, pullup: 0.42 } } } },
    o5: { role: b('Pick-and-pop center', 'Pivot pick-and-pop'), a: { three: Math.round(cs * 210), handle, finishing: 74 }, model: { catchShoot3: cs }, tendencies: [b(`${pct(cs)} on catch-and-shoot threes`, `${pct(cs)} en catch-and-shoot à 3 points`)] },
    o4: rimBehind ? { pos: 'PF', a: { three: 30 }, model: { catchShoot3: 0.22 } } : { model: { catchShoot3: 0.36 } },
    d4: rimBehind ? { a: { rimProtect: 78, interiorD: 78 }, role: ROLE.rim } : { a: { rimProtect: 40 } },
    d5: { a: { rimProtect: 86, perimeterD: 50, speed: 60 } },
  }, 'd5');
  const tag = `${Math.round(cs * 100)}`;
  return {
    id: `gen-stretch-${tag}-${handle}-${rimBehind ? 'help' : 'nohelp'}`,
    mode: 'defense',
    tier: cs < 0.3 || cs > 0.4 ? 4 : 7,
    title: b(`Open center at the top: ${pct(cs)} shooter`, `Pivot ouvert en haut : shooteur à ${pct(cs)}`),
    summary: b(`Their center popped to the top of the key and is open. You are back protecting the rim. Contest him or stay home?`, `Leur pivot s’est écarté en haut de la raquette et il est seul. Vous protégez le cercle. Le contester ou rester ?`),
    situation: b(rimBehind ? 'A second rim protector stands behind you.' : 'Nobody else on your team protects the rim.', rimBehind ? 'Un second protecteur du cercle se tient derrière vous.' : 'Personne d’autre dans votre équipe ne protège le cercle.'),
    clock: { quarter: 3, game: '5:05', shot: 13, score: [58, 57] },
    user: 'd5',
    players,
    start: { o5: { x: 0.8, z: 8.0 }, d5: { x: 0.4, z: 5.2 } },
    startBall: 'o1',
    setup: [
      { op: 'screen', id: 'o5', at: { x: 0.8, z: 8.0 } },
      { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: 'rightSlot' }, { op: 'move', id: 'o5', to: { x: -0.4, z: 8.9 }, anim: 'jog' }] },
      { op: 'pass', from: 'o1', to: 'o5' },
    ],
    first: 'pop',
    decisions: {
      pop: {
        id: 'pop',
        prompt: b('The center catches at the top, five metres from you. Contest or stay?', 'Le pivot reçoit en haut, à cinq mètres de vous. Contester ou rester ?'),
        ball: 'o5',
        offense: { o1: 'rightSlot', o2: 'leftWing', o3: 'rightCorner', o4: rimBehind ? 'leftDunker' : 'leftCorner', o5: { x: -0.4, z: 8.9 } },
        defense: {
          d1: { role: 'onball', at: { x: 2.4, z: 7.4 } },
          d2: { role: 'help', help: { x: -3.6, z: 5.6 } },
          d3: { role: 'help', help: { x: 4.4, z: 2.4 } },
          d4: rimBehind ? { role: 'rim', at: { x: -1.6, z: 1.8 } } : { role: 'help', help: { x: -4.6, z: 2.2 } },
          d5: { role: 'help', at: { x: 0.2, z: 3.8 } },
        },
        options: [
          opt('contest', 'Close out and contest', 'Sortir et contester', { kind: 'stretch', style: 'contest' }, `He shoots ${pct(cs)} from three. Closing out takes that away and empties the paint behind you.`, `Il tire à ${pct(cs)} à 3 points. Sortir enlève ce tir et vide la raquette derrière vous.`, ['closeouts', 'rim-protection']),
          opt('show', 'Show high, then recover', 'Monter, puis revenir', { kind: 'stretch', style: 'show' }, 'Halfway: enough to bother the shot, close enough to get back to the paint.', 'À mi-chemin : assez pour gêner le tir, assez près pour revenir dans la raquette.', ['help-and-recover']),
          opt('stay', 'Leave him open, protect the rim', 'Le laisser seul, protéger le cercle', { kind: 'stretch', style: 'stay' }, `Sagging dares a ${pct(cs)} shooter and keeps your ${'rim protection'} where the most efficient shots happen.`, `Reculer met au défi un shooteur à ${pct(cs)} et garde votre protection là où se prennent les tirs les plus rentables.`, ['rim-protection', 'pack-line-defense']),
        ],
      },
    },
    concepts: ['rim-protection', 'closeouts', 'opponent-scouting', 'shot-selection'],
  };
}

/* ---------- Post defense: scorer × passer × help ---------- */

function postRead(ppp: number, passing: number, weakHelp: boolean, i: number): Scenario {
  const players = roster(600 + i, {
    o2: { a: { passing: 74 } },
    o5: { role: ROLE.post, a: { passing, finishing: 84 }, model: { postPPP: ppp }, scouting: { title: b('Post-up profile', 'Profil au poste bas'), columns: [b('Value', 'Valeur')], rows: [{ label: b('Points per post-up', 'Points par poste bas'), values: [ppp.toFixed(2)] }, { label: b('Passing out of doubles', 'Passe sur prise à deux'), values: [String(passing)] }] } },
    o4: { model: { catchShoot3: 0.37 } },
    d4: { a: { rimProtect: weakHelp ? 76 : 35 } },
  }, 'd5');
  return {
    id: `gen-post-${Math.round(ppp * 100)}-${passing}-${weakHelp ? 'h' : 'n'}`,
    mode: 'defense',
    tier: 3,
    title: b(`Post defense: ${ppp.toFixed(2)} points per post-up, passing ${passing}`, `Défense au poste : ${ppp.toFixed(2)} point par poste bas, passe ${passing}`),
    summary: b(`He seals you on the right block. ${weakHelp ? 'A rim protector waits on the weak side.' : 'Nobody waits on the weak side.'}`, `Il vous scelle au poste bas droit. ${weakHelp ? 'Un protecteur attend côté faible.' : 'Personne n’attend côté faible.'}`),
    situation: b('Ball on the right wing, post seal.', 'Balle sur l’aile droite, sceau au poste.'),
    clock: { quarter: 2, game: '3:30', shot: 14, score: [40, 37] },
    user: 'd5',
    players,
    start: { o5: { x: 1.4, z: 3.2 } },
    setup: [{ op: 'move', id: 'o5', to: 'rightBlock', anim: 'post' }],
    first: 'seal',
    decisions: {
      seal: {
        id: 'seal',
        prompt: b('He has the seal. How do you play him?', 'Il a pris position. Comment le défendez-vous ?'),
        ball: 'o2',
        offense: { o1: 'top', o2: 'rightWing', o3: 'leftWing', o4: 'leftCorner', o5: 'rightBlock' },
        defense: {
          d1: { role: 'nail', help: { x: 0.8, z: 6.0 } },
          d2: { role: 'onball' },
          d3: { role: 'help', help: { x: -2.6, z: 5.0 } },
          d4: weakHelp ? { role: 'low', help: { x: -0.8, z: 2.0 } } : { role: 'stay' },
          d5: { role: 'deny', at: { x: 2.2, z: 2.2 } },
        },
        options: [
          opt('double', 'Double on the catch', 'Prise à deux à la réception', { kind: 'post', style: 'double' }, `A double forces a passer rated ${passing} to find the open man.`, `La prise à deux oblige un passeur noté ${passing} à trouver le joueur libre.`, ['double-teaming']),
          opt('front', 'Front the post', 'Passer devant', { kind: 'post', style: 'front' }, weakHelp ? 'Fronting works when someone behind you takes the lob.' : 'Fronting with nobody behind you invites the lob.', weakHelp ? 'Passer devant marche quand quelqu’un derrière prend le lob.' : 'Passer devant sans personne derrière vous invite le lob.', ['post-defense']),
          opt('three-quarter', 'Three-quarter deny', 'Couverture trois-quarts', { kind: 'post', style: 'three-quarter' }, 'Harder entry, no lob. A solid default.', 'Entrée plus difficile, pas de lob. Un bon choix par défaut.', ['post-defense']),
          opt('behind', 'Play behind', 'Jouer derrière', { kind: 'post', style: 'behind' }, `Behind lets him catch where he scores ${ppp.toFixed(2)} per possession.`, `Derrière, il reçoit là où il marque ${ppp.toFixed(2)} point par possession.`, ['post-defense']),
        ],
      },
    },
    concepts: ['post-defense', 'double-teaming', 'weak-side-help'],
  };
}

/* ---------- Transition 2-on-1 ---------- */

function twoOneRead(pull3: number, wingFinish: number, trailer: boolean, i: number): Scenario {
  const players = roster(700 + i, {
    o1: { a: { three: Math.round(pull3 * 220) }, model: { pullup3: pull3, pullup2: pull3 + 0.1 } },
    o2: { role: ROLE.slasher, a: { finishing: Math.round(wingFinish * 110) } },
    d2: { a: { speed: trailer ? 92 : 70 } },
  }, 'd1');
  const d2at = trailer ? { x: 3.6, z: 8.4 } : { x: 3.6, z: 12.6 };
  return {
    id: `gen-twoone-${Math.round(pull3 * 100)}-${Math.round(wingFinish * 100)}-${trailer ? 't' : 'n'}`,
    mode: 'defense',
    tier: 1,
    title: b(`Two-on-one: ${pct(pull3)} pull-up shooter${trailer ? ', help coming' : ', no help'}`, `Deux contre un : shooteur à ${pct(pull3)}${trailer ? ', aide en route' : ', sans aide'}`),
    summary: b(`You are the last defender. ${trailer ? 'A teammate sprints back two steps behind.' : 'Nobody is coming back.'}`, `Vous êtes le dernier défenseur. ${trailer ? 'Un coéquipier revient en sprint, deux pas derrière.' : 'Personne ne revient.'}`),
    situation: b('Live-ball turnover.', 'Interception.'),
    clock: { quarter: 1, game: '2:50', shot: 22, score: [16, 18] },
    user: 'd1',
    players,
    start: { o1: { x: 0.4, z: 13.2 }, o2: { x: 4.8, z: 13.0 }, d1: { x: 0, z: 9.0 }, d2: { x: 3.4, z: 14.0 }, o3: { x: -5, z: 14 }, o4: { x: -2, z: 14 }, o5: { x: 1, z: 14 }, d3: { x: -4, z: 14 }, d4: { x: -1.5, z: 14 }, d5: { x: 2, z: 14 } },
    setup: [{ op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 0.2, z: 9.6 } }, { op: 'move', id: 'o2', to: { x: 4.4, z: 8.0 }, anim: 'run' }, { op: 'move', id: 'd1', to: { x: 0.4, z: 6.0 }, anim: 'run' }] }],
    first: 'twoone',
    decisions: {
      twoone: {
        id: 'twoone',
        prompt: b('Two attackers, one of you. Your plan?', 'Deux attaquants, vous seul. Votre plan ?'),
        ball: 'o1',
        offense: { o1: { x: 0.2, z: 8.4 }, o2: { x: 4.2, z: 5.8 }, o3: { x: -4.4, z: 12.6 }, o4: { x: -1.2, z: 12.8 }, o5: { x: 1.6, z: 13.2 } },
        defense: {
          d1: { role: 'help', at: { x: 0.8, z: 4.2 } },
          d2: { role: 'help', at: d2at },
          d3: { role: 'help', at: { x: -3.6, z: 11.6 } },
          d4: { role: 'help', at: { x: -0.6, z: 11.8 } },
          d5: { role: 'help', at: { x: 2.4, z: 12.2 } },
        },
        options: [
          opt('protect', 'Protect the rim, bluff at the ball', 'Protéger le cercle, feinter vers le porteur', { kind: 'transition', style: 'protect-rim' }, `Concede the jumper: he makes ${pct(pull3)} of pull-up threes.`, `Concédez le tir : il réussit ${pct(pull3)} de ses 3 points après dribble.`, ['transition-defense']),
          opt('stop', 'Stop the ball', 'Stopper le porteur', { kind: 'transition', style: 'stop-ball' }, 'Committing to the ball opens the lane behind you.', 'S’engager sur le porteur ouvre le couloir derrière vous.', ['transition-defense']),
          opt('split', 'Split the difference', 'Rester entre les deux', { kind: 'transition', style: 'split' }, 'Halfway covers neither threat.', 'À mi-chemin, vous ne couvrez aucune menace.', ['numerical-advantages']),
        ],
      },
    },
    concepts: ['transition-defense', 'transition-basketball', 'numerical-advantages'],
  };
}

/* ======================= OFFENSE ======================= */

/* ---------- You are the open big at the top ---------- */

function stretchOffense(cs: number, handle: number, i: number): Scenario {
  const players = roster(800 + i, {
    o5: { a: { three: Math.round(cs * 210), handle, finishing: 74, passing: 70 }, model: { catchShoot3: cs }, role: ROLE.you },
    o1: { a: { handle: 84 } },
    d5: { a: { rimProtect: 86, perimeterD: 48, speed: 58 }, tendencies: [b('Sags into the paint against bigs', 'Recule dans la raquette contre les intérieurs')] },
  }, 'o5');
  return {
    id: `gen-stretch-off-${Math.round(cs * 100)}-${handle}`,
    mode: 'offense',
    tier: 4,
    title: b(`You are the open center: ${pct(cs)} from three`, `Vous êtes le pivot seul : ${pct(cs)} à 3 points`),
    summary: b('You popped to the top of the key and caught it. Their center stayed in the paint. Take the shot, attack, or move it?', 'Vous vous êtes écarté en haut et vous avez reçu. Leur pivot est resté dans la raquette. Tirer, attaquer ou faire circuler ?'),
    situation: b('Pick-and-pop at the top.', 'Pick-and-pop en haut de la raquette.'),
    clock: { quarter: 3, game: '6:10', shot: 14, score: [55, 55] },
    user: 'o5',
    players,
    start: { o5: { x: 0.8, z: 8.0 }, d5: { x: 0.4, z: 5.2 } },
    startBall: 'o1',
    setup: [
      { op: 'screen', id: 'o5', at: { x: 0.8, z: 8.0 } },
      { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: 'rightSlot' }, { op: 'move', id: 'o5', to: { x: -0.4, z: 8.9 }, anim: 'jog' }] },
      { op: 'pass', from: 'o1', to: 'o5' },
    ],
    first: 'catch',
    decisions: {
      catch: {
        id: 'catch',
        prompt: b('You are open at the top. Your read?', 'Vous êtes seul en haut. Votre lecture ?'),
        ball: 'o5',
        offense: { o1: 'rightSlot', o2: 'leftWing', o3: 'rightCorner', o4: 'leftCorner', o5: { x: -0.4, z: 8.9 } },
        defense: {
          d1: { role: 'onball', at: { x: 2.4, z: 7.4 } },
          d2: { role: 'help', help: { x: -3.6, z: 5.6 } },
          d3: { role: 'help', help: { x: 4.4, z: 2.4 } },
          d4: { role: 'help', help: { x: -4.6, z: 2.2 } },
          d5: { role: 'help', at: { x: 0.2, z: 4.4 } },
        },
        driveTargets: { left: { x: -0.6, z: 4.6 } },
        options: [
          opt('shoot', 'Shoot it', 'Tirer', { kind: 'shoot', shot: 'three' }, `You shoot ${pct(cs)} on the catch and nobody is within four metres.`, `Vous tirez à ${pct(cs)} à la réception et personne n’est à moins de quatre mètres.`, ['shot-selection']),
          opt('attack', 'Attack the sagging big', 'Attaquer le pivot qui recule', { kind: 'drive', side: 'left', to: { x: -0.6, z: 4.6 } }, `Driving into a rim protector rated 86 with a handle of ${handle}.`, `Pénétrer face à un protecteur noté 86 avec un dribble à ${handle}.`, ['advantage-creation']),
          opt('swing', 'Swing to the left wing', 'Renverser sur l’aile gauche', { kind: 'pass', to: 'o2', pass: 'chest', then: 'shoot' }, 'Moves the ball, but gives back the space the defense handed you.', 'Fait circuler, mais rend l’espace que la défense vous offrait.', ['ball-movement']),
          opt('handoff', 'Hand-off back to the guard', 'Main à main avec le meneur', { kind: 'pass', to: 'o1', pass: 'chest', then: 'attack' }, 'A DHO restarts the action against a set defense.', 'Le main à main relance l’action contre une défense en place.', ['dho']),
        ],
      },
    },
    concepts: ['shot-selection', 'pick-and-pop', 'spatial-advantages'],
  };
}

/* ---------- Attack the closeout: spot × closer ---------- */

function attackCloseoutRead(closer: 'flyer' | 'controlled', you: 'shooter' | 'driver', sp: (typeof CLOSE_SPOTS)[number], i: number): Scenario {
  const flyer = closer === 'flyer';
  const players = roster(900 + i, {
    o3: { a: you === 'shooter' ? { three: 88, handle: 60, finishing: 64 } : { three: 60, handle: 86, finishing: 82 }, model: { catchShoot3: you === 'shooter' ? 0.42 : 0.32 }, role: ROLE.you },
    d3: { model: { stopDrive: flyer ? { left: 0.36, right: 0.4 } : { left: 0.66, right: 0.64 } }, a: { perimeterD: flyer ? 60 : 78 }, tendencies: [flyer ? b('Closes out flying, high hands', 'Fait des closeouts lancés, mains hautes') : b('Closes out short and balanced', 'Fait des closeouts courts et équilibrés')] },
    d5: { a: { rimProtect: 80 } },
  }, 'o3');
  const m = (r: SpotRef) => flip(r, sp.side);
  const gap = flyer ? 1.0 : 1.9;
  const atRef = spot(sp.ref);
  const d3at = { x: atRef.x - Math.sign(atRef.x) * gap * 0.7, z: atRef.z + gap * 0.5 };
  return {
    id: `gen-attackco-${closer}-${you}-${sp.key}`,
    mode: 'offense',
    tier: 2,
    title: b(`Attack the closeout: ${flyer ? 'flying' : 'controlled'} closer, ${sp.en}`, `Attaquer le closeout : défenseur ${flyer ? 'lancé' : 'contrôlé'}, ${sp.fr}`),
    summary: b(`You are a ${you === 'shooter' ? '42% shooter' : 'slashing wing'} catching in the ${sp.en}. Read how he is closing.`, `Vous êtes ${you === 'shooter' ? 'un shooteur à 42 %' : 'un ailier pénétrateur'} qui reçoit dans le ${sp.fr}. Lisez la manière dont il arrive.`),
    situation: b('Kick-out after a drive.', 'Ressortie après une pénétration.'),
    clock: { quarter: 1, game: '6:00', shot: 12, score: [8, 9] },
    user: 'o3',
    players,
    start: { o1: m({ x: -1.6, z: 4.6 }), d3: m({ x: 2.6, z: 3.0 }) },
    startBall: 'o1',
    setup: [{ op: 'pass', from: 'o1', to: 'o3', pass: 'kick' }, { op: 'move', id: 'o1', to: m('leftSlot'), anim: 'jog' }],
    first: 'catch',
    decisions: {
      catch: {
        id: 'catch',
        prompt: b('He is arriving. What do you do on the catch?', 'Il arrive. Que faites-vous à la réception ?'),
        ball: 'o3',
        offense: { o1: m('leftSlot'), o2: m(sp.key.endsWith('c') ? 'rightWing' : 'top'), o3: sp.ref, o4: m('leftCorner'), o5: m('rightDunker') },
        defense: {
          d1: { role: 'stay' },
          d2: { role: 'help', help: m({ x: 3.4, z: 5.2 }) },
          d3: { role: 'onball', at: d3at },
          d4: { role: 'help', help: m({ x: -3.0, z: 2.2 }) },
          d5: { role: 'rim', help: m({ x: 2.2, z: 1.4 }) },
        },
        options: [
          opt('shoot', 'Shoot it', 'Tirer', { kind: 'shoot', shot: 'three' }, flyer ? 'He will be on your release.' : 'He stopped short: you have space for the shot.', flyer ? 'Il sera sur votre tir.' : 'Il s’est arrêté court : vous avez de l’espace pour tirer.', ['shot-selection']),
          opt('middle', 'Rip through, attack middle', 'Rip-through, attaquer le milieu', { kind: 'drive', side: sp.side === 'right' ? 'left' : 'right', to: m({ x: 2.2, z: 4.4 }) }, flyer ? 'A flying closer cannot change direction.' : 'A balanced closer is ready for the drive.', flyer ? 'Un défenseur lancé ne peut pas changer de direction.' : 'Un défenseur équilibré est prêt pour la pénétration.', ['closeouts', 'advantage-creation']),
          opt('baseline', 'Drive baseline', 'Pénétrer ligne de fond', { kind: 'drive', side: sp.side, to: m('rightBaseline') }, 'Baseline runs toward the dunker spot help.', 'La ligne de fond mène vers l’aide du dunker spot.', ['closeouts']),
          opt('swing', 'Extra pass', 'Passe supplémentaire', { kind: 'pass', to: 'o2', pass: 'chest', then: 'shoot' }, 'The extra pass is right when the next man is more open than you.', 'La passe supplémentaire est juste quand le suivant est plus libre que vous.', ['advantage-preservation']),
        ],
      },
    },
    concepts: ['closeouts', 'advantage-creation', 'shot-selection'],
  };
}

/* ---------- Pick-and-roll handler vs drop depth ---------- */

function dropRead(depth: 'deep' | 'high', pull3: number, rollFinish: number, i: number): Scenario {
  const deep = depth === 'deep';
  const players = roster(1000 + i, {
    o1: { a: { three: Math.round(pull3 * 220), handle: 84 }, model: { pullup3: pull3, pullup2: 0.47 }, role: ROLE.you },
    o5: { model: { rollFinish } },
    d5: { a: { rimProtect: 88, speed: 50 }, tendencies: [deep ? b('Drops below the free-throw line', 'Recule sous la ligne des lancers francs') : b('Plays at the level of the screen', 'Défend au niveau de l’écran')] },
  }, 'o1');
  return {
    id: `gen-drop-${depth}-${Math.round(pull3 * 100)}-${Math.round(rollFinish * 100)}`,
    mode: 'offense',
    tier: 2,
    title: b(`Read the drop: ${deep ? 'deep' : 'high'} big, ${pct(pull3)} pull-up`, `Lire le drop : pivot ${deep ? 'bas' : 'haut'}, ${pct(pull3)} après dribble`),
    summary: b(`You come off a high screen. Their big plays ${deep ? 'deep' : 'high'}. Take what the coverage gives.`, `Vous sortez d’un écran axial. Leur pivot joue ${deep ? 'bas' : 'haut'}. Prenez ce que la défense donne.`),
    situation: b('High pick-and-roll.', 'Pick-and-roll axial.'),
    clock: { quarter: 2, game: '5:40', shot: 16, score: [33, 35] },
    user: 'o1',
    players,
    start: { o5: 'highPost' },
    setup: [{ op: 'screen', id: 'o5', at: { x: 0.8, z: 9.0 } }, { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 1.6, z: 8.5 } }, { op: 'move', id: 'o5', to: { x: -0.4, z: 6.0 }, anim: 'run' }] }],
    first: 'drop',
    decisions: {
      drop: {
        id: 'drop',
        prompt: b('You are off the screen. Your read?', 'Vous sortez de l’écran. Votre lecture ?'),
        ball: 'o1',
        offense: { o1: { x: 1.6, z: 8.5 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftCorner', o5: { x: -0.4, z: 6.0 } },
        defense: {
          d1: { role: 'onball', at: { x: 0.5, z: 9.8 } },
          d2: { role: 'help', help: { x: -3.4, z: 6.0 } },
          d3: { role: 'low', help: { x: 4.4, z: 2.0 } },
          d4: { role: 'low', help: { x: -3.6, z: 2.0 } },
          d5: { role: 'rim', at: deep ? { x: 0, z: 4.0 } : { x: 0.6, z: 6.8 } },
        },
        options: [
          opt('pullup3', 'Pull-up three', 'Tir à 3 points après dribble', { kind: 'shoot', shot: 'pullup3' }, `${pct(pull3)} pull-up shooter.`, `Shooteur à ${pct(pull3)} après dribble.`, ['drop-coverage', 'shot-selection']),
          opt('snake', 'Snake to the elbow', 'Serpenter jusqu’au coude', { kind: 'drive', side: 'left', to: 'rightElbow' }, 'Keep the defender on your back and attack the space in front of the big.', 'Gardez le défenseur dans le dos et attaquez l’espace devant le pivot.', ['pick-and-roll']),
          opt('pocket', 'Pocket pass to the roller', 'Pocket pass au rouleur', { kind: 'pass', to: 'o5', pass: 'pocket', then: 'finish' }, `The roller finishes ${pct(rollFinish)}. Is the big between him and the rim?`, `Le rouleur finit à ${pct(rollFinish)}. Le pivot est-il entre lui et le cercle ?`, ['pocket-passes']),
          opt('reset', 'Reset', 'Relancer', { kind: 'reset' }, 'Turning down what the coverage gives.', 'Refuser ce que la défense donne.', ['possession-management']),
        ],
      },
    },
    concepts: ['pick-and-roll', 'drop-coverage', 'shot-selection'],
  };
}

/* ---------- Three-on-two: back defender shade ---------- */

function threeTwoRead(shade: Side, csL: number, csR: number, i: number): Scenario {
  const players = roster(1100 + i, {
    o1: { role: ROLE.you, a: { passing: 84 }, model: { pullup3: 0.32 } },
    o2: { model: { catchShoot3: csR }, a: { three: Math.round(csR * 220) } },
    o3: { model: { catchShoot3: csL }, a: { three: Math.round(csL * 220) } },
  }, 'o1');
  const back = shade === 'right' ? { x: 1.6, z: 3.4 } : { x: -1.6, z: 3.4 };
  return {
    id: `gen-threetwo-${shade}-${Math.round(csL * 100)}-${Math.round(csR * 100)}`,
    mode: 'offense',
    tier: 1,
    title: b(`Three-on-two: back defender shades ${SIDE_NAME[shade].en}`, `Trois contre deux : dernier défenseur décalé à ${SIDE_NAME[shade].fr}`),
    summary: b(`Wings shoot ${pct(csL)} (left) and ${pct(csR)} (right). Read the back defender.`, `Les ailiers tirent à ${pct(csL)} (gauche) et ${pct(csR)} (droite). Lisez le dernier défenseur.`),
    situation: b('Long rebound, numbers advantage.', 'Long rebond, surnombre.'),
    clock: { quarter: 2, game: '1:50', shot: 21, score: [45, 47] },
    user: 'o1',
    players,
    start: { o1: { x: 0, z: 13.2 }, o2: { x: 5.2, z: 12.8 }, o3: { x: -5.2, z: 12.6 }, d1: { x: 0, z: 9.0 }, d2: { x: 0.4, z: 4.0 }, d3: { x: -4, z: 14 }, o4: { x: -1, z: 14 }, o5: { x: 1.5, z: 14 }, d4: { x: -1.6, z: 14 }, d5: { x: 2.2, z: 14 } },
    setup: [{ op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 0, z: 9.4 } }, { op: 'move', id: 'o2', to: { x: 5.0, z: 7.6 }, anim: 'run' }, { op: 'move', id: 'o3', to: { x: -5.0, z: 7.6 }, anim: 'run' }] }],
    first: 'push',
    decisions: {
      push: {
        id: 'push',
        prompt: b('The top defender steps up. Your read?', 'Le défenseur du haut monte. Votre lecture ?'),
        ball: 'o1',
        offense: { o1: { x: 0, z: 8.8 }, o2: 'rightWing', o3: 'leftWing', o4: { x: -1.0, z: 12.8 }, o5: { x: 1.4, z: 13.2 } },
        defense: {
          d1: { role: 'onball', at: { x: 0.3, z: 7.6 } },
          d2: { role: 'rim', at: back },
          d3: { role: 'help', at: { x: -3.4, z: 11.0 } },
          d4: { role: 'help', at: { x: -1.4, z: 12.0 } },
          d5: { role: 'help', at: { x: 2.0, z: 12.4 } },
        },
        options: [
          opt('left', 'Hit the left wing', 'Servir l’aile gauche', { kind: 'pass', to: 'o3', pass: 'chest', then: 'shoot' }, `Left wing: ${pct(csL)} shooter.`, `Aile gauche : shooteur à ${pct(csL)}.`, ['transition-offense']),
          opt('right', 'Hit the right wing', 'Servir l’aile droite', { kind: 'pass', to: 'o2', pass: 'chest', then: 'shoot' }, `Right wing: ${pct(csR)} shooter.`, `Aile droite : shooteur à ${pct(csR)}.`, ['transition-offense']),
          opt('pullup', 'Pull up', 'Tirer après dribble', { kind: 'shoot', shot: 'pullup3' }, 'A contested pull-up wastes the numbers.', 'Un tir contesté gâche le surnombre.', ['shot-selection']),
          opt('attack', 'Attack the top defender', 'Attaquer le défenseur du haut', { kind: 'drive', side: 'left', to: { x: -0.6, z: 4.6 } }, 'Driving into two defenders.', 'Pénétrer sur deux défenseurs.', ['numerical-advantages']),
        ],
      },
    },
    concepts: ['transition-offense', 'numerical-advantages'],
  };
}

/* ---------- Post mismatch after a switch ---------- */

function switchRead(gap: number, ppp: number, i: number): Scenario {
  const players = roster(1200 + i, {
    o1: { role: ROLE.you, a: { handle: 82, passing: 82 }, model: { pullup3: 0.34 } },
    o5: { heightCm: 185 + gap, model: { postPPP: ppp }, role: ROLE.post },
    d1: { heightCm: 185, guards: 'o5' },
    d5: { guards: 'o1', a: { perimeterD: 66, speed: 64 } },
  }, 'o1');
  return {
    id: `gen-switch-${gap}-${Math.round(ppp * 100)}`,
    mode: 'offense',
    tier: 4,
    title: b(`After the switch: +${gap} cm on the block`, `Après le changement : +${gap} cm au poste bas`),
    summary: b(`Their guard is on your center, ${gap} cm shorter. Your center scores ${ppp.toFixed(2)} per post-up.`, `Leur meneur défend sur votre pivot, ${gap} cm plus petit. Votre pivot marque ${ppp.toFixed(2)} point par poste bas.`),
    situation: b('Switched pick-and-roll.', 'Pick-and-roll en changement.'),
    clock: { quarter: 4, game: '2:00', shot: 15, score: [88, 89] },
    user: 'o1',
    players,
    start: { o5: { x: 1.0, z: 8.4 }, d1: { x: 0.4, z: 8.0 }, d5: { x: 1.6, z: 7.6 } },
    setup: [{ op: 'together', ops: [{ op: 'move', id: 'o5', to: 'rightBlock', anim: 'run' }, { op: 'move', id: 'd1', to: { x: 2.3, z: 1.9 }, anim: 'run' }] }],
    first: 'switch',
    decisions: {
      switch: {
        id: 'switch',
        prompt: b('Your center has the seal. Your move?', 'Votre pivot a pris position. Votre choix ?'),
        ball: 'o1',
        offense: { o1: 'rightSlot', o2: 'leftWing', o3: 'leftCorner', o4: 'rightCorner', o5: 'rightBlock' },
        defense: {
          d1: { role: 'deny', at: { x: 2.3, z: 1.9 } },
          d2: { role: 'help', help: { x: -3.4, z: 5.4 } },
          d3: { role: 'help', help: { x: -4.4, z: 2.0 } },
          d4: { role: 'help', help: { x: 5.2, z: 2.0 } },
          d5: { role: 'onball' },
        },
        options: [
          opt('post', 'Feed the post', 'Servir le poste', { kind: 'pass', to: 'o5', pass: 'bounce', then: 'post' }, `${gap} cm advantage, ${ppp.toFixed(2)} per post-up.`, `${gap} cm d’avantage, ${ppp.toFixed(2)} point par poste bas.`, ['mismatch-exploitation']),
          opt('iso', 'Isolate their center', 'Isoler leur pivot', { kind: 'drive', side: 'left', to: 'rightLane' }, 'Their big is comfortable in space.', 'Leur pivot est à l’aise en espace.', ['isolation']),
          opt('three', 'Pull-up three', 'Tir à 3 points après dribble', { kind: 'shoot', shot: 'pullup3' }, 'A 34% pull-up three.', 'Un 3 points à 34 % après dribble.', ['shot-selection']),
          opt('swing', 'Swing it', 'Renverser', { kind: 'pass', to: 'o2', pass: 'skip', then: 'shoot' }, 'Gives the defense time to fix the mismatch.', 'Laisse à la défense le temps de corriger le mismatch.', ['ball-movement']),
        ],
      },
    },
    concepts: ['mismatch-exploitation', 'mismatches', 'post-ups'],
  };
}

/* ---------- Beat your man, read the low man ---------- */

function lowManOffense(weak: Side, cs: number, rim: number, i: number): Scenario {
  const strongSide: Side = weak === 'left' ? 'right' : 'left';
  const players = roster(1300 + i, {
    o2: { role: ROLE.you, a: { handle: 82, finishing: 72, passing: 72 }, model: { catchShoot3: 0.36 } },
    o4: { model: { catchShoot3: cs }, a: { three: Math.round(cs * 210) } },
    d2: { model: { stopDrive: weak === 'left' ? { left: 0.44, right: 0.8 } : { left: 0.8, right: 0.44 } }, a: { perimeterD: 72 }, weaknesses: [b(`Beaten on ${SIDE_NAME[weak].en}-hand drives`, `Battu sur les pénétrations à ${SIDE_NAME[weak].fr}`)] },
    d5: { a: { rimProtect: rim } },
  }, 'o2');
  // Mirror the floor so the weak-hand drive always goes to the middle.
  const m = (r: SpotRef) => flip(r, weak === 'left' ? 'right' : 'left');
  const driveTo: Vec2 = m({ x: 1.1, z: 4.0 });
  const strongTo: Vec2 = m({ x: 3.6, z: 2.0 });
  return {
    id: `gen-readlow-${weak}-${Math.round(cs * 100)}-${rim}`,
    mode: 'offense',
    tier: 6,
    title: b(`Beat him ${SIDE_NAME[weak].en}, then read the help (${pct(cs)} corner)`, `Le battre à ${SIDE_NAME[weak].fr}, puis lire l’aide (corner à ${pct(cs)})`),
    summary: b(`Your defender struggles on ${SIDE_NAME[weak].en}-hand drives. Their rim protector rates ${rim}. Two decisions.`, `Votre défenseur souffre sur les pénétrations à ${SIDE_NAME[weak].fr}. Leur protecteur est noté ${rim}. Deux décisions.`),
    situation: b('Wing catch, weak-side corner shooter.', 'Réception sur l’aile, shooteur dans le corner côté faible.'),
    clock: { quarter: 3, game: '4:10', shot: 15, score: [60, 61] },
    user: 'o2',
    players,
    start: { o1: 'top', o2: m({ x: 6.2, z: 4.4 }), d2: m({ x: 5.2, z: 4.6 }) },
    startBall: 'o1',
    setup: [{ op: 'move', id: 'o2', to: m('rightWing'), anim: 'run' }, { op: 'pass', from: 'o1', to: 'o2' }],
    first: 'catch',
    decisions: {
      catch: {
        id: 'catch',
        prompt: b('You caught it. What do you attack?', 'Vous avez reçu. Qu’attaquez-vous ?'),
        ball: 'o2',
        offense: { o1: 'top', o2: m('rightWing'), o3: m('leftWing'), o4: m('leftCorner'), o5: m('rightDunker') },
        defense: {
          d1: { role: 'nail', help: m({ x: 0.6, z: 6.2 }) },
          d2: { role: 'onball', shade: weak === 'left' ? 0.4 : -0.4 },
          d3: { role: 'help', help: m({ x: -3.0, z: 4.8 }) },
          d4: { role: 'low', help: m({ x: -2.2, z: 1.8 }) },
          d5: { role: 'rim', help: m({ x: 1.4, z: 1.6 }) },
        },
        options: [
          opt('weak', `Drive ${SIDE_NAME[weak].en}`, `Pénétrer à ${SIDE_NAME[weak].fr}`, { kind: 'drive', side: weak, to: driveTo, next: 'paint' }, 'Attack the side the scouting gives you.', 'Attaquez le côté que le scouting vous donne.', ['exploiting-defensive-weaknesses']),
          opt('strong', `Drive ${SIDE_NAME[strongSide].en}`, `Pénétrer à ${SIDE_NAME[strongSide].fr}`, { kind: 'drive', side: strongSide, to: strongTo }, 'Attacking his strength.', 'Attaquer sa force.', ['isolation']),
          opt('shoot', 'Shoot the three', 'Tirer à 3 points', { kind: 'shoot', shot: 'three' }, 'Contested early in the clock.', 'Contesté, tôt dans la possession.', ['shot-selection']),
          opt('swing', 'Swing it back', 'Ressortir', { kind: 'pass', to: 'o1', pass: 'chest', then: 'attack' }, 'Gives back the advantage.', 'Rend l’avantage.', ['ball-movement']),
        ],
      },
      paint: {
        id: 'paint',
        prompt: b('You are past him. Read the help.', 'Vous l’avez passé. Lisez l’aide.'),
        ball: 'o2',
        offense: { o1: 'top', o2: driveTo, o3: m('leftWing'), o4: m('leftCorner'), o5: m('rightDunker') },
        defense: {
          d1: { role: 'nail', help: m({ x: 0.2, z: 6.0 }) },
          d2: { role: 'onball', at: m({ x: 2.3, z: 5.1 }) },
          d3: { role: 'help', help: m({ x: -3.6, z: 4.2 }) },
          d4: { role: 'low', help: m({ x: 1.4, z: 0.9 }) },
          d5: { role: 'rim', help: m({ x: 0.55, z: 2.6 }) },
        },
        options: [
          opt('rim', 'Finish at the rim', 'Finir au cercle', { kind: 'shoot', shot: 'rim' }, `Rim protector rated ${rim}.`, `Protecteur du cercle noté ${rim}.`, ['shot-selection']),
          opt('dunker', 'Dump to the dunker', 'Donner au dunker spot', { kind: 'pass', to: 'o5', pass: 'dump', then: 'finish' }, 'If the big stepped up, his man is behind him.', 'Si le pivot est monté, son joueur est derrière lui.', ['low-man-responsibilities']),
          opt('corner', 'Kick to the corner', 'Ressortir dans le corner', { kind: 'pass', to: 'o4', pass: 'skip', then: 'shoot' }, `${pct(cs)} corner shooter, guarded by the low man.`, `Shooteur à ${pct(cs)} dans le corner, défendu par le low man.`, ['skip-passes']),
          opt('floater', 'Floater', 'Floater', { kind: 'shoot', shot: 'floater' }, 'Over a big who stays deep.', 'Au-dessus d’un pivot resté bas.', ['shot-selection']),
        ],
      },
    },
    concepts: ['low-man-responsibilities', 'exploiting-defensive-weaknesses', 'advantage-creation'],
  };
}


/* ---------- Pin-down chase: shooter × curl × big ---------- */

function chaseRead(cs: number, finish: number, bigRim: number, i: number): Scenario {
  const players = roster(1400 + i, {
    o1: { a: { passing: 82 } },
    o2: { role: ROLE.wingShooter, a: { three: Math.round(cs * 210), finishing: finish, mid: finish, iq: 66 }, model: { catchShoot3: cs } },
    o4: { heightCm: 208, model: { postPPP: 0.9 }, role: ROLE.roller },
    d2: { heightCm: 193 },
    d4: { a: { rimProtect: bigRim, perimeterD: 60 }, role: ROLE.rim },
  }, 'd2');
  return {
    id: `gen-chase-${Math.round(cs * 100)}-${finish}-${bigRim}`,
    mode: 'defense',
    tier: 6,
    title: b(`Chase a ${pct(cs)} shooter off a pin-down`, `Suivre un shooteur à ${pct(cs)} sur un pin-down`),
    summary: b(`He comes off a pin-down to the right wing. Curl finishing ${finish}; the screener’s defender protects the rim at ${bigRim}.`, `Il sort d’un pin-down vers l’aile droite. Finition en curl ${finish} ; le défenseur du poseur protège le cercle à ${bigRim}.`),
    situation: b('Pin-down from the right block.', 'Pin-down depuis le poste bas droit.'),
    clock: { quarter: 4, game: '1:10', shot: 18, score: [96, 94] },
    user: 'd2',
    players,
    start: { o2: 'rightBlock', d2: { x: 2.0, z: 2.2 }, o4: 'rightMidPost' },
    setup: [{ op: 'screen', id: 'o4', at: { x: 3.6, z: 3.6 } }],
    first: 'pindown',
    decisions: {
      pindown: {
        id: 'pindown',
        prompt: b('He comes off the screen. How do you chase?', 'Il sort de l’écran. Comment le suivez-vous ?'),
        ball: 'o1',
        offense: { o1: 'top', o2: { x: 3.4, z: 2.6 }, o3: 'leftWing', o4: { x: 3.6, z: 3.6 }, o5: 'leftDunker' },
        defense: {
          d1: { role: 'onball' },
          d2: { role: 'deny', at: { x: 2.8, z: 2.3 } },
          d3: { role: 'help', help: { x: -2.4, z: 5.4 } },
          d4: { role: 'help', at: { x: 2.8, z: 4.2 } },
          d5: { role: 'rim', help: { x: -1.4, z: 1.8 } },
        },
        options: [
          opt('toplock', 'Top-lock', 'Top-lock', { kind: 'chase', style: 'top-lock' }, `Force the curl into a big rated ${bigRim} at the rim.`, `Forcez la coupe curl vers un intérieur noté ${bigRim} au cercle.`, ['screen-navigation']),
          opt('trail', 'Lock and trail', 'Suivre dans son dos', { kind: 'chase', style: 'trail' }, 'Stay attached and contest the catch.', 'Restez collé et contestez la réception.', ['screen-navigation']),
          opt('under', 'Go under', 'Passer sous l’écran', { kind: 'chase', style: 'under' }, `Under concedes a ${pct(cs)} three.`, `Passer dessous concède un 3 points à ${pct(cs)}.`, ['screen-navigation']),
          opt('switch', 'Switch', 'Changer', { kind: 'chase', style: 'switch' }, 'Leaves you on a 208 cm screener.', 'Vous laisse sur un poseur d’2,08 m.', ['switching']),
        ],
      },
    },
    concepts: ['screen-navigation', 'pin-down-screens', 'off-ball-defense'],
  };
}

/* ---------- Short roll 4-on-3: low man behaviour × shooters ---------- */

function shortRollRead(lowUp: boolean, cs: number, dunk: number, i: number): Scenario {
  const players = roster(1500 + i, {
    o5: { role: ROLE.you, a: { passing: 74, finishing: 74 } },
    o3: { model: { catchShoot3: cs }, a: { three: Math.round(cs * 210) } },
    o4: { role: ROLE.dunker, model: { rollFinish: dunk } },
    d4: { a: { rimProtect: 66 } },
  }, 'o5');
  return {
    id: `gen-shortroll-${lowUp ? 'up' : 'home'}-${Math.round(cs * 100)}-${Math.round(dunk * 100)}`,
    mode: 'offense',
    tier: 6,
    title: b(`Short roll: low man ${lowUp ? 'steps up' : 'stays home'}`, `Short roll : le low man ${lowUp ? 'monte' : 'reste'}`),
    summary: b(`They trapped the ball. You catch at the free-throw line, four on three. Corner shooter ${pct(cs)}, dunker finishes ${pct(dunk)}.`, `Ils ont trappé le porteur. Vous recevez sur la ligne des lancers, à 4 contre 3. Shooteur du corner ${pct(cs)}, dunker ${pct(dunk)}.`),
    situation: b('Blitz on the high pick-and-roll.', 'Blitz sur le pick-and-roll axial.'),
    clock: { quarter: 3, game: '3:00', shot: 13, score: [66, 66] },
    user: 'o5',
    players,
    start: { o5: { x: 0.8, z: 9.2 }, d5: { x: 1.6, z: 8.6 } },
    startBall: 'o1',
    setup: [{ op: 'together', ops: [{ op: 'move', id: 'd5', to: { x: 1.2, z: 9.6 }, anim: 'run' }, { op: 'move', id: 'o5', to: { x: 0.2, z: 6.2 }, anim: 'run' }] }, { op: 'pass', from: 'o1', to: 'o5', pass: 'bounce' }],
    first: 'catch',
    decisions: {
      catch: {
        id: 'catch',
        prompt: b('Four on three. Your read?', 'Quatre contre trois. Votre lecture ?'),
        ball: 'o5',
        offense: { o1: { x: 0.8, z: 10.2 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftDunker', o5: { x: 0.2, z: 6.2 } },
        defense: {
          d1: { role: 'trap', at: { x: 1.4, z: 10.6 } },
          d2: { role: 'stay' },
          d3: { role: 'help', help: { x: 2.4, z: 1.6 } },
          d4: lowUp ? { role: 'low', at: { x: -0.4, z: 4.4 } } : { role: 'stay' },
          d5: { role: 'trap', at: { x: 0.6, z: 9.6 } },
        },
        options: [
          opt('dunker', 'Hit the dunker', 'Servir le dunker', { kind: 'pass', to: 'o4', pass: 'bounce', then: 'finish' }, 'Open if the low man steps up to you.', 'Libre si le low man monte sur vous.', ['short-rolls']),
          opt('corner', 'Skip to the corner', 'Transversale au corner', { kind: 'pass', to: 'o3', pass: 'skip', then: 'shoot' }, 'Open if the corner defender sinks.', 'Libre si le défenseur du corner resserre.', ['skip-passes']),
          opt('floater', 'Floater', 'Floater', { kind: 'shoot', shot: 'floater' }, 'Right if nobody steps up.', 'Juste si personne ne monte.', ['short-rolls']),
          opt('back', 'Back to the handler', 'Redonner au porteur', { kind: 'pass', to: 'o1', pass: 'chest', then: 'attack' }, 'Two defenders are still with him.', 'Deux défenseurs sont encore sur lui.', ['advantage-preservation']),
        ],
      },
    },
    concepts: ['short-rolls', 'numerical-advantages'],
  };
}

/* ---------- 2-3 zone: high post vs corners ---------- */

function zoneRead(hpMid: number, cs: number, flash: boolean, i: number): Scenario {
  const players = roster(1600 + i, {
    o1: { role: ROLE.you, model: { catchShoot3: 0.34 } },
    o4: { model: { catchShoot3: cs }, a: { three: Math.round(cs * 210) } },
    o5: { a: { mid: hpMid, passing: 72 }, role: ROLE.post },
    d5: { role: ROLE.zoneMiddle, a: { rimProtect: 84 } },
    d1: { role: ROLE.zoneTop },
    d2: { role: ROLE.zoneTop },
    d3: { role: ROLE.zoneWing },
    d4: { role: ROLE.zoneWing },
  }, 'o1');
  return {
    id: `gen-zone-${hpMid}-${Math.round(cs * 100)}-${flash ? 'f' : 's'}`,
    mode: 'offense',
    tier: 5,
    title: b(`Attack the 2-3: ${flash ? 'high-post flash' : 'short-corner big'}, ${pct(cs)} corner`, `Attaquer la 2-3 : ${flash ? 'appel au poste haut' : 'intérieur au short corner'}, corner à ${pct(cs)}`),
    summary: b(`Zone defense. Your big ${flash ? 'flashes to the high post' : 'sits in the short corner'}; corner shooter ${pct(cs)}.`, `Défense de zone. Votre intérieur ${flash ? 'monte au poste haut' : 'reste au short corner'} ; shooteur du corner ${pct(cs)}.`),
    situation: b('They switched to a 2-3 zone.', 'Ils sont passés en zone 2-3.'),
    clock: { quarter: 2, game: '2:40', shot: 18, score: [36, 40] },
    user: 'o1',
    players,
    start: { o5: 'rightBlock' },
    setup: [{ op: 'move', id: 'o5', to: flash ? 'highPost' : 'rightShortCorner', anim: 'run' }],
    first: 'zone',
    decisions: {
      zone: {
        id: 'zone',
        prompt: b('Where does the ball go?', 'Où va la balle ?'),
        ball: 'o1',
        offense: { o1: 'top', o2: 'leftWing', o3: 'rightWing', o4: 'rightCorner', o5: flash ? 'highPost' : 'rightShortCorner' },
        defense: {
          d1: { role: 'zone', at: { x: -0.8, z: 8.0 } },
          d2: { role: 'zone', at: { x: 1.3, z: 7.7 } },
          d3: { role: 'zone', at: { x: -3.6, z: 3.4 } },
          d4: { role: 'zone', at: { x: 3.8, z: 3.2 } },
          d5: { role: 'zone', at: { x: 0, z: 3.0 } },
        },
        options: [
          opt('big', flash ? 'Hit the high post' : 'Hit the short corner', flash ? 'Servir le poste haut' : 'Servir le short corner', { kind: 'pass', to: 'o5', pass: 'chest', then: 'shoot', next: 'inside' }, `Your big shoots ${hpMid} from mid-range.`, `Votre intérieur est noté ${hpMid} à mi-distance.`, ['2-3-zone', 'high-low-actions']),
          opt('corner', 'Skip to the corner', 'Transversale au corner', { kind: 'pass', to: 'o4', pass: 'skip', then: 'shoot' }, `${pct(cs)} corner shooter; the back-line wing slides out.`, `Shooteur à ${pct(cs)} ; l’ailier arrière glisse vers lui.`, ['skip-passes']),
          opt('gap', 'Drive the gap', 'Pénétrer l’intervalle', { kind: 'drive', side: 'right', to: { x: 0.4, z: 5.4 } }, 'Splitting the top two draws both.', 'Passer entre les deux arrières les attire tous les deux.', ['2-3-zone']),
          opt('three', 'Shoot the three', 'Tirer à 3 points', { kind: 'shoot', shot: 'three' }, 'Zones invite this shot.', 'La zone invite ce tir.', ['shot-selection']),
        ],
      },
      inside: {
        id: 'inside',
        actor: 'o5',
        prompt: flash ? b('Your big caught it at the high post. The middle defender steps up. His read?', 'Votre intérieur a reçu au poste haut. Le défenseur central monte. Sa lecture ?') : b('Your big caught it in the short corner. The back-line wing closes out. His read?', 'Votre intérieur a reçu au short corner. L’ailier arrière sort sur lui. Sa lecture ?'),
        ball: 'o5',
        offense: flash ? { o1: 'leftSlot', o2: 'leftWing', o3: 'rightWing', o4: 'rightDunker', o5: 'highPost' } : { o1: 'top', o2: 'leftWing', o3: 'rightWing', o4: 'rightCorner', o5: 'rightShortCorner' },
        defense: flash
          ? { d1: { role: 'zone', at: { x: -1.4, z: 7.2 } }, d2: { role: 'zone', at: { x: 3.4, z: 6.8 } }, d3: { role: 'zone', at: { x: -3.4, z: 3.4 } }, d4: { role: 'zone', at: { x: 3.9, z: 3.4 } }, d5: { role: 'zone', at: { x: -0.4, z: 5.2 } } }
          : { d1: { role: 'zone', at: { x: -1.6, z: 7.4 } }, d2: { role: 'zone', at: { x: 2.4, z: 6.8 } }, d3: { role: 'zone', at: { x: -2.6, z: 2.8 } }, d4: { role: 'zone', at: { x: 4.2, z: 1.9 } }, d5: { role: 'zone', at: { x: 1.0, z: 2.4 } } },
        options: flash
          ? [
              opt('dunker', 'High-low to the dunker spot', 'High-low vers le dunker spot', { kind: 'pass', to: 'o4', pass: 'bounce', then: 'finish' }, 'The middle left the rim.', 'Le centre a quitté le cercle.', ['high-low-actions']),
              opt('jumper', 'Face up and shoot', 'Se retourner et tirer', { kind: 'shoot', shot: 'mid' }, `Mid-range rating ${hpMid}.`, `Mi-distance noté ${hpMid}.`, ['shot-selection']),
              opt('wing', 'Kick to the wing', 'Ressortir sur l’aile', { kind: 'pass', to: 'o3', pass: 'chest', then: 'shoot' }, 'The top guard is sliding there.', 'L’arrière haut glisse vers lui.', ['ball-movement']),
            ]
          : [
              opt('corner', 'Kick to the corner', 'Ressortir dans le corner', { kind: 'pass', to: 'o4', pass: 'chest', then: 'shoot' }, `The wing left a ${pct(cs)} shooter.`, `L’ailier a lâché un shooteur à ${pct(cs)}.`, ['2-3-zone']),
              opt('jumper', 'Baseline jumper', 'Tir le long de la ligne de fond', { kind: 'shoot', shot: 'mid' }, `Mid-range rating ${hpMid}, with a closeout coming.`, `Mi-distance noté ${hpMid}, avec un closeout qui arrive.`, ['shot-selection']),
              opt('rim', 'Drive baseline', 'Pénétrer ligne de fond', { kind: 'shoot', shot: 'rim' }, 'The middle defender waits at the rim.', 'Le défenseur central attend au cercle.', ['rim-protection']),
            ],
      },
    },
    concepts: ['2-3-zone', 'ball-movement', 'high-low-actions'],
  };
}

/* ======================= BUILD ======================= */

function build(): Scenario[] {
  const out: Scenario[] = [];
  let i = 0;
  (Object.keys(ARCH) as Arch[]).forEach((a) => CLOSE_SPOTS.forEach((sp) => out.push(closeout(a, sp, i++))));
  (Object.keys(SPLITS) as SplitKey[]).forEach((s) => (Object.keys(HELP) as HelpKey[]).forEach((h) => out.push(forceRead(s, h, i++))));
  (Object.keys(HANDLERS) as (keyof typeof HANDLERS)[]).forEach((h) => (Object.keys(ROLLERS) as (keyof typeof ROLLERS)[]).forEach((r) => out.push(coverageRead(h, r, i++))));
  for (const rf of [0.66, 0.76]) for (const cs of [0.28, 0.35, 0.42]) for (const side of ['left', 'right'] as Side[]) out.push(lowManRead(rf, cs, side, i++));
  for (const cs of [0.22, 0.27, 0.31, 0.34, 0.37, 0.41]) for (const rimBehind of [false, true]) out.push(stretchRead(cs, cs > 0.33 ? 58 : 44, rimBehind, i++));
  for (const cs of [0.24, 0.29, 0.33, 0.36, 0.39, 0.42]) out.push(stretchOffense(cs, cs > 0.34 ? 60 : 46, i++));
  for (const ppp of [0.86, 1.0, 1.12]) for (const pass of [32, 78]) for (const wh of [true, false]) out.push(postRead(ppp, pass, wh, i++));
  for (const p3 of [0.27, 0.37]) for (const wf of [0.62, 0.78]) for (const tr of [true, false]) out.push(twoOneRead(p3, wf, tr, i++));
  for (const closer of ['flyer', 'controlled'] as const) for (const you of ['shooter', 'driver'] as const) for (const sp of [CLOSE_SPOTS[0], CLOSE_SPOTS[3]]) out.push(attackCloseoutRead(closer, you, sp, i++));
  for (const depth of ['deep', 'high'] as const) for (const p3 of [0.31, 0.39]) for (const rf of [0.62, 0.74]) out.push(dropRead(depth, p3, rf, i++));
  for (const shade of ['left', 'right'] as Side[]) for (const [l, r] of [[0.39, 0.33], [0.33, 0.39], [0.36, 0.36], [0.42, 0.3], [0.3, 0.42]]) out.push(threeTwoRead(shade, l, r, i++));
  for (const gap of [14, 24, 32]) for (const ppp of [0.92, 1.12]) out.push(switchRead(gap, ppp, i++));
  for (const weak of ['left', 'right'] as Side[]) for (const cs of [0.33, 0.38, 0.42]) for (const rim of [62, 90]) out.push(lowManOffense(weak, cs, rim, i++));
  for (const cs of [0.35, 0.43]) for (const fin of [60, 82]) for (const rim of [45, 80]) out.push(chaseRead(cs, fin, rim, i++));
  for (const up of [true, false]) for (const cs of [0.34, 0.41]) for (const dunk of [0.64, 0.76]) out.push(shortRollRead(up, cs, dunk, i++));
  for (const mid of [58, 80]) for (const cs of [0.32, 0.4]) for (const flash of [true, false]) out.push(zoneRead(mid, cs, flash, i++));
  return out;
}

export const GENERATED: Scenario[] = build();
export type { Model };
