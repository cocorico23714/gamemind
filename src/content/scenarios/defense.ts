import type { Scenario } from '@/engine/types';
import { P, ROLE, b, driveSplits } from '../kit';

const SPLITS = driveSplits({ ppgL: 8.5, ppgR: 3.2, fgL: 0.62, fgR: 0.34, puL: 0.45, puR: 0.29, toL: 0.08, toR: 0.16 });
const guardModel = { drive: { left: { fg: 0.62, tov: 0.08, pullup: 0.45 }, right: { fg: 0.34, tov: 0.16, pullup: 0.29 } }, catchShoot3: 0.35, pullup3: 0.31 };

/* ------------------------------------------------------------------ */
/* D-1  Shade the drive                                                */
/* ------------------------------------------------------------------ */
export const shadeTheDrive: Scenario = {
  id: 'shade-the-drive',
  mode: 'defense',
  tier: 3,
  title: b('Shade the drive', 'Orienter la pénétration'),
  summary: b(
    'You guard a shooting guard who is far better going left. Your rim protector is on the right side of the floor. Which way do you send him?',
    'Vous défendez sur un arrière bien meilleur à gauche. Votre protecteur du cercle est du côté droit. De quel côté l’envoyez-vous ?',
  ),
  situation: b('Second quarter, up 4. He has the ball on the right slot, isolation.', 'Deuxième quart-temps, +4. Il a la balle sur le slot droit, en isolation.'),
  clock: { quarter: 2, game: '7:30', shot: 16, score: [34, 30] },
  user: 'd2',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Rafael Costa', number: 2, role: ROLE.wingShooter, model: { catchShoot3: 0.34 } }),
    P({
      id: 'o2', team: 'O', pos: 'SG', name: 'Darius Kemp', number: 9, role: ROLE.handler, a: { handle: 78, passing: 58 },
      model: guardModel, scouting: SPLITS,
      tendencies: [b('Goes left on 71% of his drives', 'Part à gauche sur 71 % de ses pénétrations'), b('Spins back to his left hand when cut off', 'Fait un spin pour revenir main gauche quand on lui coupe la route')],
      strengths: [b('Left-hand finishing through contact', 'Finition main gauche au contact')],
      weaknesses: [b('Right hand: 34% and a 16% turnover rate', 'Main droite : 34 % et 16 % de pertes de balle')],
    }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Nico Ferraro', number: 8, role: ROLE.cornerShooter, model: { catchShoot3: 0.36 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Tomás Rivera', number: 31, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Abdou Ndiaye', number: 44, role: ROLE.post, a: { three: 10 }, model: { catchShoot3: 0.15 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Kenji Arai', number: 4, role: ROLE.nail, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'You', number: 12, role: ROLE.you, guards: 'o2', a: { perimeterD: 70 }, model: { stopDrive: { left: 0.5, right: 0.62 } } }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Eli Brandt', number: 23, role: ROLE.wingD, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Hugo Lambert', number: 32, role: ROLE.low, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Ade Okonkwo', number: 55, role: ROLE.rim, guards: 'o5', a: { rimProtect: 92 }, strengths: [b('Elite rim protector on the right block', 'Protecteur du cercle d’élite sur le poste bas droit')] }),
  ],
  setup: [{ op: 'pass', from: 'o1', to: 'o2' }],
  start: { o2: { x: 3.6, z: 9.4 } },
  startBall: 'o1',
  first: 'iso',
  decisions: {
    iso: {
      id: 'iso',
      prompt: b('He squares up. Which way do you force him?', 'Il se met face au panier. De quel côté le forcez-vous ?'),
      ball: 'o2',
      offense: { o1: 'leftSlot', o2: 'rightSlot', o3: 'rightCorner', o4: 'leftWing', o5: 'rightBlock' },
      defense: {
        d1: { role: 'nail', help: { x: -0.6, z: 6.6 } },
        d2: { role: 'onball' },
        d3: { role: 'stay' },
        d4: { role: 'low', help: { x: -1.6, z: 2.8 } },
        d5: { role: 'rim', help: { x: 1.8, z: 2.2 } },
      },
      driveTargets: { left: 'leftGap', right: 'rightLane' },
      options: [
        { id: 'right', label: b('Force him right', 'Le forcer à droite'), action: { kind: 'force', side: 'right' }, insight: b('His weak hand, and it leads straight into Okonkwo on the right block. Weakness plus help: the textbook answer.', 'Sa main faible, et elle le mène droit sur Okonkwo au poste bas droit. Faiblesse plus aide : la réponse de manuel.'), concepts: ['on-ball-defense', 'help-defense', 'opponent-scouting'] },
        { id: 'left', label: b('Force him left', 'Le forcer à gauche'), action: { kind: 'force', side: 'left' }, insight: b('You hand a 62% finisher his strong hand, away from your rim protector.', 'Vous offrez sa main forte à un finisseur à 62 %, loin de votre protecteur du cercle.'), concepts: ['on-ball-defense'] },
        { id: 'straight', label: b('Play him straight up', 'Le défendre de face'), action: { kind: 'force', side: 'straight' }, insight: b('Without a shade, he chooses. Good players choose their strong hand.', 'Sans orientation, c’est lui qui choisit. Les bons joueurs choisissent leur main forte.'), concepts: ['defensive-stance'] },
      ],
    },
  },
  concepts: ['on-ball-defense', 'help-defense', 'opponent-scouting', 'defensive-positioning'],
};

/* ------------------------------------------------------------------ */
/* D-2  When the weak hand is the wrong answer                         */
/* ------------------------------------------------------------------ */
export const weakHandTrap: Scenario = {
  ...shadeTheDrive,
  id: 'weak-hand-trap',
  tier: 7,
  title: b('When the weak hand is the wrong answer', 'Quand la main faible est la mauvaise réponse'),
  summary: b(
    'Same scorer, same splits. This time your rim protector is on the left, and the only help on the right is the man guarding a 44% corner shooter.',
    'Même marqueur, mêmes statistiques. Cette fois votre protecteur du cercle est à gauche, et la seule aide à droite est le défenseur d’un shooteur à 44 % dans le corner.',
  ),
  situation: b('Fourth quarter, up 2. He has it on the right wing.', 'Quatrième quart-temps, +2. Il a la balle sur l’aile droite.'),
  clock: { quarter: 4, game: '3:12', shot: 14, score: [88, 86] },
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Rafael Costa', number: 2, role: ROLE.wingShooter, model: { catchShoot3: 0.34 } }),
    P({
      id: 'o2', team: 'O', pos: 'SG', name: 'Darius Kemp', number: 9, role: ROLE.handler, a: { handle: 78, passing: 64 },
      model: guardModel, scouting: SPLITS,
      tendencies: [b('Goes left on 71% of his drives', 'Part à gauche sur 71 % de ses pénétrations'), b('Finds the corner shooter on baseline drives', 'Trouve le shooteur du corner sur ses pénétrations côté ligne de fond')],
      strengths: [b('Left-hand finishing through contact', 'Finition main gauche au contact')],
      weaknesses: [b('Right hand: 34% and a 16% turnover rate', 'Main droite : 34 % et 16 % de pertes de balle')],
    }),
    P({
      id: 'o3', team: 'O', pos: 'SF', name: 'Nico Ferraro', number: 8, role: ROLE.cornerShooter, a: { three: 86 }, model: { catchShoot3: 0.44 },
      tendencies: [b('44% on corner threes, the best mark on the team', '44 % sur les tirs à 3 points dans le corner, meilleure marque de l’équipe')],
    }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Tomás Rivera', number: 31, role: ROLE.wingShooter, model: { catchShoot3: 0.34 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Abdou Ndiaye', number: 44, role: ROLE.post, a: { three: 10, finishing: 70 }, model: { catchShoot3: 0.12 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Kenji Arai', number: 4, role: ROLE.nail, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'You', number: 12, role: ROLE.you, guards: 'o2', a: { perimeterD: 70 }, model: { stopDrive: { left: 0.5, right: 0.62 } } }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Eli Brandt', number: 23, role: ROLE.wingD, guards: 'o3', a: { rimProtect: 30, interiorD: 45 } }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Hugo Lambert', number: 32, role: ROLE.stunt, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Ade Okonkwo', number: 55, role: ROLE.rim, guards: 'o5', a: { rimProtect: 95 }, strengths: [b('Elite rim protector, lives in the left side of the lane', 'Protecteur du cercle d’élite, vit côté gauche de la raquette')] }),
  ],
  start: { o2: { x: 6.2, z: 8.0 } },
  first: 'iso',
  decisions: {
    iso: {
      id: 'iso',
      prompt: b('Same splits. Different help. Which way do you force him?', 'Mêmes statistiques. Aide différente. De quel côté le forcez-vous ?'),
      ball: 'o2',
      offense: { o1: 'top', o2: 'rightWing', o3: 'rightCorner', o4: 'leftWing', o5: 'leftBlock' },
      defense: {
        d1: { role: 'nail', help: { x: 0.8, z: 6.4 } },
        d2: { role: 'onball' },
        d3: { role: 'stay' },
        d4: { role: 'help', help: { x: -3.2, z: 5.0 } },
        d5: { role: 'rim', help: { x: 0.2, z: 3.4 } },
      },
      driveTargets: { left: 'rightGap', right: { x: 4.6, z: 1.6 } },
      variation: b('Coaches call this "force into help". The weak hand is a tendency; help is a structure. When they disagree, structure usually wins.', 'Les coachs appellent ça « forcer vers l’aide ». La main faible est une tendance ; l’aide est une structure. Quand elles s’opposent, la structure gagne souvent.'),
      options: [
        { id: 'left', label: b('Force him left, into Okonkwo', 'Le forcer à gauche, vers Okonkwo'), action: { kind: 'force', side: 'left' }, insight: b('His strong hand, but the drive ends at a 95-rated rim protector, and the man Okonkwo leaves cannot shoot.', 'Sa main forte, mais la pénétration finit sur un protecteur noté 95, et le joueur qu’Okonkwo lâche ne tire pas.'), concepts: ['help-defense', 'no-middle-defense', 'opponent-scouting'] },
        { id: 'right', label: b('Force him right, baseline', 'Le forcer à droite, ligne de fond'), action: { kind: 'force', side: 'right' }, insight: b('His weak hand, but nobody protects the baseline. Brandt must leave a 44% corner shooter to help.', 'Sa main faible, mais personne ne protège la ligne de fond. Brandt doit lâcher un shooteur à 44 % pour aider.'), concepts: ['help-defense'] },
        { id: 'straight', label: b('Play him straight up', 'Le défendre de face'), action: { kind: 'force', side: 'straight' }, insight: b('He goes left 71% of the time anyway. Without a plan you get his strength with none of your help prepared.', 'Il part à gauche 71 % du temps. Sans plan, vous subissez sa force sans que votre aide soit prête.'), concepts: ['defensive-communication'] },
      ],
    },
  },
  concepts: ['help-defense', 'opponent-scouting', 'no-middle-defense', 'recognizing-offensive-tendencies'],
};

/* ------------------------------------------------------------------ */
/* D-3  Choose the pick-and-roll coverage                              */
/* ------------------------------------------------------------------ */
export const pickCoverage: Scenario = {
  id: 'pick-coverage',
  mode: 'defense',
  tier: 3,
  title: b('Choose the pick-and-roll coverage', 'Choisir la défense sur pick-and-roll'),
  summary: b(
    'A pull-up shooting point guard and a lob-catching center run a high pick-and-roll. You are the center. Call the coverage.',
    'Un meneur shooteur après dribble et un pivot finisseur en alley-oop jouent un pick-and-roll axial. Vous êtes le pivot. Annoncez la défense.',
  ),
  situation: b('First quarter. High pick-and-roll at the top of the key.', 'Premier quart-temps. Pick-and-roll axial en haut de la raquette.'),
  clock: { quarter: 1, game: '8:44', shot: 17, score: [6, 4] },
  user: 'd5',
  players: [
    P({
      id: 'o1', team: 'O', pos: 'PG', name: 'Jalen Price', number: 0, role: ROLE.handler, a: { three: 86, handle: 86, passing: 74 },
      model: { pullup3: 0.39, pullup2: 0.47 },
      tendencies: [b('39% on pull-up threes, 7 attempts per game', '39 % sur tirs à 3 points après dribble, 7 tentatives par match')],
      scouting: {
        title: b('Pick-and-roll profile', 'Profil pick-and-roll'),
        columns: [b('Price (handler)', 'Price (porteur)'), b('Mensah (roller)', 'Mensah (rouleur)')],
        rows: [
          { label: b('Points per possession vs drop', 'Points par possession contre drop'), values: ['1.14', '1.21'] },
          { label: b('Pull-up 3P%', '3 pts après dribble'), values: ['39%', '—'] },
          { label: b('Assists per game out of a trap', 'Passes décisives hors prise à deux'), values: ['—', '0.8'] },
          { label: b('Short-roll turnover rate', 'Pertes en short roll'), values: ['—', '19%'] },
        ],
      },
    }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Pierre Duval', number: 13, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Kofi Mensah-Boateng', number: 22, role: ROLE.cornerShooter, model: { catchShoot3: 0.36 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Ryan Calloway', number: 34, role: ROLE.cornerShooter, model: { catchShoot3: 0.35 } }),
    P({
      id: 'o5', team: 'O', pos: 'C', name: 'Isaac Mensah', number: 21, role: ROLE.roller, a: { passing: 36, finishing: 86 },
      model: { rollFinish: 0.74, catchShoot3: 0.1, postPPP: 0.95 },
      strengths: [b('74% finishing on rolls, elite lob target', '74 % de réussite en roll, cible d’alley-oop d’élite')],
      weaknesses: [b('Struggles to make decisions on the short roll', 'En difficulté pour décider en short roll')],
    }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Tyrese Cole', number: 10, role: ROLE.onball, guards: 'o1', heightCm: 185 }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Bastien Roux', number: 14, role: ROLE.wingD, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Owen Clarke', number: 30, role: ROLE.low, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Mateo Ruiz', number: 42, role: ROLE.low, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'You', number: 40, role: ROLE.you, guards: 'o5', a: { perimeterD: 52, speed: 62, rimProtect: 82 } }),
  ],
  start: { o5: 'highPost' },
  setup: [{ op: 'screen', id: 'o5', at: { x: 0.9, z: 8.2 } }],
  first: 'screen',
  decisions: {
    screen: {
      id: 'screen',
      prompt: b('Mensah sets the screen. What is your coverage?', 'Mensah pose l’écran. Quelle est votre défense ?'),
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
        { id: 'blitz', label: b('Blitz: trap the ball', 'Blitz : prise à deux sur le porteur'), action: { kind: 'coverage', coverage: 'blitz' }, insight: b('Take the ball out of the hands of a 39% pull-up shooter and make the worst decision-maker on the floor beat you in a four-on-three.', 'Retirez la balle des mains d’un shooteur à 39 % et obligez le pire décideur du terrain à vous battre en 4 contre 3.'), concepts: ['blitzing', 'advanced-pick-and-roll-coverage'] },
        { id: 'drop', label: b('Drop to the rim', 'Drop vers le cercle'), action: { kind: 'coverage', coverage: 'drop' }, insight: b('Drop protects the rim and concedes the pull-up. That pull-up is a 39% three.', 'Le drop protège le cercle et concède le tir après dribble. Ce tir-là, c’est un 3 points à 39 %.'), concepts: ['drop-coverage'] },
        { id: 'hedge', label: b('Hedge and recover', 'Hedge puis retour'), action: { kind: 'coverage', coverage: 'hedge' }, insight: b('A hard show slows him down, but your recovery speed decides whether Mensah gets a lob.', 'Un show agressif le ralentit, mais votre vitesse de retour décide si Mensah reçoit un alley-oop.'), concepts: ['hedging'] },
        { id: 'switch', label: b('Switch', 'Changer'), action: { kind: 'coverage', coverage: 'switch' }, insight: b('You end up on a quick guard in space, and a 185 cm guard ends up on Mensah.', 'Vous vous retrouvez sur un meneur rapide en espace, et un arrière d’1,85 m se retrouve sur Mensah.'), concepts: ['switching', 'mismatches'] },
        { id: 'ice', label: b('Ice it', 'Ice'), action: { kind: 'coverage', coverage: 'ice' }, insight: b('Ice only works on a side pick-and-roll. At the top of the key there is no sideline to push him toward.', 'L’ice ne fonctionne que sur un pick-and-roll latéral. En haut de la raquette, il n’y a pas de ligne de touche vers laquelle le pousser.'), concepts: ['advanced-pick-and-roll-coverage'] },
      ],
    },
  },
  concepts: ['pick-and-roll', 'drop-coverage', 'blitzing', 'hedging', 'switching'],
};

/* ------------------------------------------------------------------ */
/* D-4  You are the low man                                            */
/* ------------------------------------------------------------------ */
export const lowManTag: Scenario = {
  id: 'low-man-tag',
  mode: 'defense',
  tier: 6,
  title: b('You are the low man', 'Vous êtes le low man'),
  summary: b(
    'The ball handler turned the corner on the left. The roller is diving. You guard a shooter in the right corner. Tag, stay, sink or stunt?',
    'Le porteur a passé l’écran à gauche. Le rouleur plonge. Vous défendez un shooteur dans le corner droit. Toucher, rester, fermer ou feinter ?',
  ),
  situation: b('Fourth quarter, down 1. Side pick-and-roll on the left wing.', 'Quatrième quart-temps, -1. Pick-and-roll latéral sur l’aile gauche.'),
  clock: { quarter: 4, game: '1:58', shot: 12, score: [97, 98] },
  user: 'd4',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Marco Bellini', number: 6, role: ROLE.handler, a: { passing: 82, handle: 84 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Yannick Mbappé-Lo', number: 17, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Chris Odom', number: 25, role: ROLE.wingShooter, model: { catchShoot3: 0.35 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Felix Schäfer', number: 35, role: ROLE.cornerShooter, a: { three: 80 }, model: { catchShoot3: 0.39 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Moussa Traoré', number: 14, role: ROLE.roller, a: { finishing: 84 }, model: { rollFinish: 0.72 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Sam Whitaker', number: 3, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Léo Martin', number: 7, role: ROLE.stunt, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Ismaël Koné', number: 19, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'You', number: 41, role: ROLE.you, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Arno De Vries', number: 52, role: ROLE.rim, guards: 'o5', a: { speed: 50 } }),
  ],
  start: { o1: 'leftWing', o5: { x: -3.4, z: 6.8 }, d1: { x: -4.6, z: 5.6 }, d5: { x: -2.8, z: 5.6 } },
  setup: [
    { op: 'screen', id: 'o5', at: { x: -4.4, z: 6.6 } },
    { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: -1.8, z: 5.0 } }, { op: 'move', id: 'o5', to: { x: -0.6, z: 3.2 }, anim: 'run' }] },
  ],
  first: 'roll',
  decisions: {
    roll: {
      id: 'roll',
      prompt: b('Traoré is rolling free down the lane. What do you do?', 'Traoré roule libre dans la raquette. Que faites-vous ?'),
      ball: 'o1',
      offense: { o1: { x: -1.8, z: 5.0 }, o2: 'rightWing', o3: 'leftCorner', o4: 'rightCorner', o5: { x: -0.4, z: 3.0 } },
      defense: {
        d1: { role: 'onball', at: { x: -3.0, z: 5.8 } },
        d2: { role: 'help', help: { x: 3.4, z: 4.6 } },
        d3: { role: 'help', help: { x: -4.6, z: 2.4 } },
        d4: { role: 'low', help: { x: 4.6, z: 1.4 } },
        d5: { role: 'help', at: { x: -2.4, z: 4.6 } },
      },
      variation: b('The x-out: when you tag the roller, the weak-side wing defender drops to your shooter and you sprint out to his. Two rotations, one advantage erased.', 'L’x-out : quand vous touchez le rouleur, le défenseur de l’aile côté faible descend sur votre shooteur et vous ressortez sur le sien. Deux rotations, un avantage effacé.'),
      options: [
        { id: 'tag', label: b('Tag the roller, then recover', 'Toucher le rouleur, puis revenir'), action: { kind: 'lowman', action: 'tag' }, insight: b('Low-man rule: the roller is the biggest threat. Bump him off his line, then recover or x-out to the shooters.', 'Règle du low man : le rouleur est la menace principale. Déviez sa course, puis revenez ou faites l’x-out vers les shooteurs.'), concepts: ['low-man-responsibilities', 'tagging', 'x-out-rotations'] },
        { id: 'stay', label: b('Stay home on the shooter', 'Rester sur le shooteur'), action: { kind: 'lowman', action: 'stay' }, insight: b('Nobody stops a 72% finisher catching in stride at the rim.', 'Personne n’arrête un finisseur à 72 % qui reçoit lancé vers le cercle.'), concepts: ['help-defense'] },
        { id: 'sink', label: b('Sink fully to the rim', 'Fermer complètement le cercle'), action: { kind: 'lowman', action: 'sink' }, insight: b('You stop the roll, but a 39% corner shooter is now alone. Smart passers punish this every time.', 'Vous stoppez le roll, mais un shooteur à 39 % dans le corner est seul. Les bons passeurs sanctionnent à chaque fois.'), concepts: ['help-and-recover'] },
        { id: 'stunt', label: b('Stunt and stay attached', 'Feinter l’aide et rester'), action: { kind: 'lowman', action: 'stunt' }, insight: b('A stunt slows a drive. It does not slow a roller who already has a step on everyone.', 'Une feinte ralentit une pénétration. Elle ne ralentit pas un rouleur qui a déjà un pas d’avance.'), concepts: ['help-defense'] },
      ],
    },
  },
  concepts: ['low-man-responsibilities', 'tagging', 'x-out-rotations', 'defensive-rotations'],
};

/* ------------------------------------------------------------------ */
/* D-5 / D-6  Closeouts: the shooter and the slasher                   */
/* ------------------------------------------------------------------ */
const closeoutBase = (o3: Parameters<typeof P>[0]): Omit<Scenario, 'id' | 'title' | 'summary' | 'tier'> => ({
  mode: 'defense',
  situation: b('The ball is skipped from the left slot to the right corner while you help in the lane.', 'La balle est envoyée du slot gauche au corner droit pendant que vous aidez dans la raquette.'),
  clock: { quarter: 2, game: '2:10', shot: 9, score: [44, 47] },
  user: 'd3',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Arthur Benoît', number: 5, role: ROLE.handler, a: { passing: 80 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Zion Adeyemi', number: 1, role: ROLE.wingShooter, model: { catchShoot3: 0.36 } }),
    P(o3),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Henrik Dahl', number: 33, role: ROLE.wingShooter, model: { catchShoot3: 0.33 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Emeka Obi', number: 12, role: ROLE.dunker }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Rui Tavares', number: 9, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Noah Baptiste', number: 15, role: ROLE.wingD, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'You', number: 8, role: ROLE.you, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Gabriel Sousa', number: 20, role: ROLE.stunt, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Kwame Asare', number: 45, role: ROLE.rim, guards: 'o5', a: { rimProtect: 84 } }),
  ],
  start: { o1: 'leftWing', d3: { x: 2.4, z: 3.2 } },
  startBall: 'o1',
  setup: [{ op: 'pass', from: 'o1', to: 'o3', pass: 'skip' }],
  first: 'catch',
  decisions: {
    catch: {
      id: 'catch',
      prompt: b('The skip pass is in the air. How do you close out?', 'La passe transversale est en l’air. Comment faites-vous votre closeout ?'),
      ball: 'o3',
      offense: { o1: 'leftWing', o2: 'top', o3: 'rightCorner', o4: 'leftCorner', o5: 'leftDunker' },
      defense: {
        d1: { role: 'onball' },
        d2: { role: 'help', help: { x: 1.6, z: 7.0 } },
        d3: { role: 'help', at: { x: 3.4, z: 2.6 } },
        d4: { role: 'help', help: { x: -2.6, z: 2.4 } },
        d5: { role: 'rim', help: { x: 0.4, z: 1.9 } },
      },
      options: [
        { id: 'hard', label: b('Sprint, high hands, take away the shot', 'Sprint, mains hautes, enlever le tir'), action: { kind: 'closeout', style: 'hard' }, insight: b('Run him off the line. Against a shooter who cannot punish you off the bounce, you live with the drive.', 'Faites-le sortir de sa ligne. Contre un shooteur qui ne sanctionne pas en dribble, vous acceptez la pénétration.'), concepts: ['closeouts', 'shot-contests'] },
        { id: 'short', label: b('Short, choppy closeout', 'Closeout court, petits pas'), action: { kind: 'closeout', style: 'short' }, insight: b('Arrive under control with a hand up. It concedes some space for the shot but keeps you between him and the rim.', 'Arrivez contrôlé, une main levée. Vous concédez un peu d’espace au tir mais restez entre lui et le cercle.'), concepts: ['closeouts', 'defensive-footwork'] },
        { id: 'flyby', label: b('Fly by to block it', 'Fly-by pour contrer'), action: { kind: 'closeout', style: 'flyby' }, insight: b('A fly-by turns a smart player’s pump fake into an open jumper or a free run at the rim.', 'Un fly-by transforme la feinte de tir d’un joueur intelligent en tir ouvert ou en accès libre au cercle.'), concepts: ['closeouts'] },
        { id: 'stay', label: b('Stay in the lane', 'Rester dans la raquette'), action: { kind: 'closeout', style: 'stay' }, insight: b('The help is no longer needed. Staying gives a wide-open corner three.', 'L’aide n’est plus nécessaire. Rester, c’est offrir un 3 points grand ouvert dans le corner.'), concepts: ['help-and-recover'] },
      ],
    },
  },
  concepts: ['closeouts', 'help-and-recover', 'shot-contests', 'opponent-scouting'],
});

export const closeoutShooter: Scenario = {
  ...closeoutBase({
    id: 'o3', team: 'O', pos: 'SF', name: 'Lars Eriksen', number: 3, role: ROLE.cornerShooter, a: { three: 90, handle: 40, finishing: 52, iq: 70 }, model: { catchShoot3: 0.45 },
    tendencies: [b('45% catch-and-shoot from the corner', '45 % en catch-and-shoot depuis le corner'), b('Drives on fewer than one closeout in ten', 'Pénètre sur moins d’un closeout sur dix')],
    weaknesses: [b('Below-average handle, rarely finishes in traffic', 'Dribble en dessous de la moyenne, finit rarement dans le trafic')],
  }),
  id: 'closeout-shooter',
  tier: 3,
  title: b('Close out on a shooter', 'Closeout sur un shooteur'),
  summary: b('A 45% corner shooter who almost never drives catches the skip pass. How do you close out?', 'Un shooteur à 45 % dans le corner, qui ne pénètre presque jamais, reçoit la passe transversale. Comment faites-vous le closeout ?'),
};

export const closeoutSlasher: Scenario = {
  ...closeoutBase({
    id: 'o3', team: 'O', pos: 'SF', name: 'Jordan Ellis', number: 3, role: ROLE.slasher, a: { three: 58, handle: 86, finishing: 82, iq: 72 }, model: { catchShoot3: 0.32 },
    tendencies: [b('Attacks 6 closeouts per game, 1.18 points per drive', 'Attaque 6 closeouts par match, 1,18 point par pénétration'), b('32% catch-and-shoot threes', '32 % en catch-and-shoot à 3 points')],
    strengths: [b('Explosive first step off the catch', 'Premier pas explosif à la réception')],
  }),
  id: 'closeout-slasher',
  tier: 6,
  title: b('Close out on a slasher', 'Closeout sur un pénétrateur'),
  summary: b('Same skip pass, different player: a 32% shooter who attacks closeouts. Does your closeout change?', 'Même passe, autre joueur : un shooteur à 32 % qui attaque les closeouts. Votre closeout change-t-il ?'),
};

/* ------------------------------------------------------------------ */
/* D-7  Post defense                                                   */
/* ------------------------------------------------------------------ */
export const postDefense: Scenario = {
  id: 'post-defense',
  mode: 'defense',
  tier: 3,
  title: b('Defend the post scorer', 'Défendre le marqueur au poste'),
  summary: b('An efficient low-post scorer seals you on the right block. He is a poor passer out of double teams.', 'Un marqueur efficace au poste bas vous scelle sur le poste bas droit. Il passe mal face aux prises à deux.'),
  situation: b('Third quarter, up 6. Ball on the right wing.', 'Troisième quart-temps, +6. Balle sur l’aile droite.'),
  clock: { quarter: 3, game: '4:05', shot: 14, score: [66, 60] },
  user: 'd5',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Dimitri Petrov', number: 4, role: ROLE.handler }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Kelvin Asante', number: 23, role: ROLE.handler, a: { passing: 72 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Paolo Greco', number: 18, role: ROLE.wingShooter, model: { catchShoot3: 0.35 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Bruno Alves', number: 30, role: ROLE.cornerShooter, model: { catchShoot3: 0.33 } }),
    P({
      id: 'o5', team: 'O', pos: 'C', name: 'Cheikh Fall', number: 11, role: ROLE.post, a: { passing: 34, finishing: 84 }, model: { postPPP: 1.08 },
      tendencies: [b('1.08 points per post-up, top 10% in the league', '1,08 point par poste bas, top 10 % de la ligue'), b('Turns over 22% of double teams', 'Perd 22 % des balles sur prise à deux')],
      scouting: {
        title: b('Post-up profile', 'Profil au poste bas'),
        columns: [b('Single coverage', 'Un contre un'), b('Doubled', 'Prise à deux')],
        rows: [
          { label: b('Points per possession', 'Points par possession'), values: ['1.08', '0.71'] },
          { label: b('Turnover rate', 'Taux de pertes'), values: ['8%', '22%'] },
          { label: b('Passes out of the post per game', 'Passes depuis le poste par match'), values: ['1.4', '—'] },
        ],
      },
    }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Simon Leclerc', number: 2, role: ROLE.nail, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Amadou Diallo', number: 6, role: ROLE.onball, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Ryan Walsh', number: 16, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Jonas Weber', number: 43, role: ROLE.low, guards: 'o4', a: { rimProtect: 70 } }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'You', number: 25, role: ROLE.you, guards: 'o5' }),
  ],
  start: { o5: { x: 1.4, z: 3.2 } },
  setup: [{ op: 'move', id: 'o5', to: 'rightBlock', anim: 'post' }],
  first: 'seal',
  decisions: {
    seal: {
      id: 'seal',
      prompt: b('Fall seals on the block. How do you play him?', 'Fall vous scelle au poste bas. Comment le défendez-vous ?'),
      ball: 'o2',
      offense: { o1: 'top', o2: 'rightWing', o3: 'leftWing', o4: 'leftCorner', o5: 'rightBlock' },
      defense: {
        d1: { role: 'nail', help: { x: 0.8, z: 6.0 } },
        d2: { role: 'onball' },
        d3: { role: 'help', help: { x: -2.6, z: 5.0 } },
        d4: { role: 'low', help: { x: -0.8, z: 2.0 } },
        d5: { role: 'deny', at: { x: 2.2, z: 2.2 } },
      },
      options: [
        { id: 'double', label: b('Bring the double on the catch', 'Prise à deux à la réception'), action: { kind: 'post', style: 'double' }, insight: b('His efficiency falls from 1.08 to 0.71 when doubled, and he turns it over 22% of the time.', 'Son efficacité tombe de 1,08 à 0,71 sur prise à deux, avec 22 % de pertes.'), concepts: ['double-teaming', 'opponent-scouting'] },
        { id: 'front', label: b('Front the post', 'Passer devant (fronter)'), action: { kind: 'post', style: 'front' }, insight: b('Fronting denies the entry, but only works with a weak-side defender ready to take away the lob.', 'Passer devant empêche l’entrée, mais seulement avec un défenseur côté faible prêt à couper le lob.'), concepts: ['post-defense'] },
        { id: 'three-quarter', label: b('Three-quarter deny', 'Couverture trois-quarts'), action: { kind: 'post', style: 'three-quarter' }, insight: b('Makes the entry harder without giving up the lob. A solid default.', 'Complique l’entrée sans offrir le lob. Un bon choix par défaut.'), concepts: ['post-defense'] },
        { id: 'behind', label: b('Play behind', 'Jouer derrière'), action: { kind: 'post', style: 'behind' }, insight: b('You let a top-10% post scorer catch where he wants. That is his best possession.', 'Vous laissez un marqueur du top 10 % recevoir où il veut. C’est sa meilleure possession.'), concepts: ['post-defense'] },
      ],
    },
  },
  concepts: ['post-defense', 'double-teaming', 'weak-side-help'],
};

/* ------------------------------------------------------------------ */
/* D-8  Transition: alone against two                                  */
/* ------------------------------------------------------------------ */
export const twoOnOne: Scenario = {
  id: 'two-on-one',
  mode: 'defense',
  tier: 3,
  title: b('Alone against two in transition', 'Seul contre deux en transition'),
  summary: b('A turnover leaves you as the last defender against a 2-on-1. A teammate is sprinting back two steps behind.', 'Une perte de balle vous laisse dernier défenseur sur un 2 contre 1. Un coéquipier sprinte en repli, deux pas derrière.'),
  situation: b('First quarter, tied. Live-ball turnover at half court.', 'Premier quart-temps, égalité. Interception à mi-terrain.'),
  clock: { quarter: 1, game: '3:20', shot: 22, score: [14, 14] },
  user: 'd1',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Victor Hugues', number: 1, role: ROLE.handler, a: { three: 52 }, model: { pullup3: 0.27, pullup2: 0.38 }, weaknesses: [b('27% on pull-up threes', '27 % sur tirs à 3 points après dribble')] }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Seydou Keita', number: 21, role: ROLE.slasher, a: { finishing: 82 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Anton Novak', number: 13, role: ROLE.wingShooter }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Florian Petit', number: 32, role: ROLE.roller }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Osei Mensah', number: 50, role: ROLE.roller }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'You', number: 5, role: ROLE.you, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Theo Grant', number: 2, role: ROLE.wingD, guards: 'o2', a: { speed: 90 } }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Lukas Hofer', number: 9, role: ROLE.wingD, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Mehdi Benali', number: 27, role: ROLE.stunt, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Craig Dunn', number: 34, role: ROLE.rim, guards: 'o5' }),
  ],
  start: { o1: { x: 0.4, z: 13.2 }, o2: { x: 4.8, z: 13.0 }, d1: { x: 0, z: 9.0 }, d2: { x: 3.4, z: 14.0 }, o3: { x: -5, z: 14 }, o4: { x: -2, z: 14 }, o5: { x: 1, z: 14 }, d3: { x: -4, z: 14 }, d4: { x: -1.5, z: 14 }, d5: { x: 2, z: 14 } },
  setup: [
    { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 0.2, z: 9.6 } }, { op: 'move', id: 'o2', to: { x: 4.4, z: 8.0 }, anim: 'run' }, { op: 'move', id: 'd1', to: { x: 0.4, z: 6.0 }, anim: 'run' }] },
  ],
  first: 'twoone',
  decisions: {
    twoone: {
      id: 'twoone',
      prompt: b('He is coming at you with a wing filling the lane. What is your plan?', 'Il arrive sur vous avec un ailier dans le couloir. Quel est votre plan ?'),
      ball: 'o1',
      offense: { o1: { x: 0.2, z: 8.4 }, o2: { x: 4.2, z: 5.8 }, o3: { x: -4.4, z: 12.6 }, o4: { x: -1.2, z: 12.8 }, o5: { x: 1.6, z: 13.2 } },
      defense: {
        d1: { role: 'help', at: { x: 0.8, z: 4.2 } },
        d2: { role: 'help', at: { x: 3.6, z: 8.6 } },
        d3: { role: 'help', at: { x: -3.6, z: 11.6 } },
        d4: { role: 'help', at: { x: -0.6, z: 11.8 } },
        d5: { role: 'help', at: { x: 2.4, z: 12.2 } },
      },
      options: [
        { id: 'protect', label: b('Protect the rim, bluff at the ball', 'Protéger le cercle, feinter vers le porteur'), action: { kind: 'transition', style: 'protect-rim' }, insight: b('Take away the layup and the lob. Make a 27% pull-up shooter take a jumper while Grant sprints back.', 'Retirez le lay-up et le lob. Obligez un shooteur à 27 % à prendre un tir pendant que Grant revient.'), concepts: ['transition-defense', 'possession-management'] },
        { id: 'stop', label: b('Stop the ball at the top', 'Stopper le porteur en haut'), action: { kind: 'transition', style: 'stop-ball' }, insight: b('Committing to the ball leaves the runner a free lane to the rim behind you.', 'S’engager sur le porteur laisse au coureur un couloir libre vers le cercle derrière vous.'), concepts: ['transition-defense'] },
        { id: 'split', label: b('Split the difference', 'Rester entre les deux'), action: { kind: 'transition', style: 'split' }, insight: b('Halfway guards nobody. Both the drive and the pass stay available.', 'À mi-chemin, vous ne défendez personne. La pénétration et la passe restent disponibles.'), concepts: ['transition-defense'] },
      ],
    },
  },
  concepts: ['transition-basketball', 'transition-defense', 'numerical-advantages'],
};

/* ------------------------------------------------------------------ */
/* D-9  Chase a shooter off a pin-down                                 */
/* ------------------------------------------------------------------ */
export const pinDownChase: Scenario = {
  id: 'pin-down-chase',
  mode: 'defense',
  tier: 6,
  title: b('Chase the shooter off a pin-down', 'Suivre le shooteur sur un pin-down'),
  summary: b('An elite shooter comes off a pin-down toward the right wing. Your big is a strong rim protector. How do you defend the screen?', 'Un shooteur d’élite sort d’un pin-down vers l’aile droite. Votre pivot protège bien le cercle. Comment défendez-vous l’écran ?'),
  situation: b('Fourth quarter, up 3. Ball at the top of the key.', 'Quatrième quart-temps, +3. Balle en haut de la raquette.'),
  clock: { quarter: 4, game: '0:52', shot: 18, score: [101, 98] },
  user: 'd2',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Antoine Girard', number: 7, role: ROLE.handler, a: { passing: 82 } }),
    P({
      id: 'o2', team: 'O', pos: 'SG', name: 'Caleb Wright', number: 30, role: ROLE.wingShooter, a: { three: 94, finishing: 58, mid: 70, iq: 60 }, model: { catchShoot3: 0.43 },
      tendencies: [b('43% on threes off screens', '43 % à 3 points en sortie d’écran'), b('Rarely back-cuts', 'Coupe rarement en backdoor')],
    }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Mathis Robert', number: 4, role: ROLE.wingShooter }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Dejan Ilić', number: 41, role: ROLE.roller, heightCm: 208, model: { postPPP: 0.92 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Femi Adebayo', number: 13, role: ROLE.dunker }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Ethan Moore', number: 11, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'You', number: 22, role: ROLE.you, guards: 'o2', heightCm: 193 }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Julien Blanc', number: 17, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Patrick Nwosu', number: 35, role: ROLE.rim, guards: 'o4', a: { rimProtect: 78, perimeterD: 60 } }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Sven Larsen', number: 54, role: ROLE.rim, guards: 'o5' }),
  ],
  start: { o2: 'rightBlock', d2: { x: 2.0, z: 2.2 }, o4: 'rightMidPost' },
  setup: [{ op: 'screen', id: 'o4', at: { x: 3.6, z: 3.6 } }],
  first: 'pindown',
  decisions: {
    pindown: {
      id: 'pindown',
      prompt: b('Wright comes off the pin-down. How do you chase?', 'Wright sort du pin-down. Comment le suivez-vous ?'),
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
        { id: 'toplock', label: b('Top-lock: take away the wing', 'Top-lock : fermer l’aile'), action: { kind: 'chase', style: 'top-lock' }, insight: b('Sit on his top shoulder and force him to curl into Nwosu, a strong rim protector. He rarely back-cuts.', 'Collez son épaule haute et forcez-le à couper vers Nwosu, solide protecteur. Il coupe rarement en backdoor.'), concepts: ['screen-navigation', 'pin-down-screens'] },
        { id: 'trail', label: b('Lock and trail', 'Suivre dans son dos'), action: { kind: 'chase', style: 'trail' }, insight: b('Trailing keeps you attached, but a 43% shooter still gets a look at the catch.', 'Suivre vous garde au contact, mais un shooteur à 43 % a encore un tir à la réception.'), concepts: ['screen-navigation'] },
        { id: 'under', label: b('Go under the screen', 'Passer sous l’écran'), action: { kind: 'chase', style: 'under' }, insight: b('Under against a 43% shooter is a wide-open three.', 'Passer sous l’écran contre un shooteur à 43 %, c’est un 3 points ouvert.'), concepts: ['screen-navigation'] },
        { id: 'switch', label: b('Switch with Nwosu', 'Changer avec Nwosu'), action: { kind: 'chase', style: 'switch' }, insight: b('A switch puts a 193 cm guard on a 208 cm forward in the post.', 'Le changement met un arrière d’1,93 m sur un ailier fort d’2,08 m au poste.'), concepts: ['switching', 'mismatches'] },
      ],
    },
  },
  concepts: ['screen-navigation', 'pin-down-screens', 'off-ball-defense'],
};
