/**
 * Full possessions: several decisions in a row. The user follows the ball (offense)
 * or stays with one defender through the rotation (defense).
 */
import type { Scenario } from '@/engine/types';
import { P, ROLE, b } from '../kit';

/* ------------------------------------------------------------------ */
/* Offense: hedge → short roll → corner closeout (three decisions)     */
/* ------------------------------------------------------------------ */
export const possessionHedge: Scenario = {
  id: 'possession-hedge',
  mode: 'offense',
  tier: 8,
  title: b('Full possession: beat the hedge', 'Possession complète : battre le hedge'),
  summary: b('Three reads in a row. You start with the ball, then make the read for the roller, then for the corner shooter.', 'Trois lectures d’affilée. Vous commencez avec la balle, puis vous lisez pour le rouleur, puis pour le shooteur du corner.'),
  situation: b('Fourth quarter, tied. High pick-and-roll against a hard hedge.', 'Quatrième quart-temps, égalité. Pick-and-roll axial contre un hedge agressif.'),
  clock: { quarter: 4, game: '2:44', shot: 18, score: [90, 90] },
  user: 'o1',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Noah Mbemba', number: 1, role: ROLE.handler, a: { passing: 86, handle: 86 }, model: { pullup3: 0.35 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Lucien Ferrand', number: 13, role: ROLE.wingShooter, model: { catchShoot3: 0.38 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Ikenna Obi', number: 9, role: ROLE.cornerShooter, a: { three: 84, handle: 74, finishing: 76 }, model: { catchShoot3: 0.41 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Bram de Wit', number: 34, role: ROLE.dunker, model: { rollFinish: 0.7 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Ousmane Keita', number: 15, role: ROLE.roller, a: { passing: 74, finishing: 78 }, model: { rollFinish: 0.68 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Ryan Kessler', number: 3, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Matteo Bianchi', number: 8, role: ROLE.wingD, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Kwabena Owusu', number: 21, role: ROLE.wingD, guards: 'o3', a: { perimeterD: 70 }, model: { stopDrive: { left: 0.42, right: 0.62 } }, tendencies: [b('Flies at shooters on closeouts', 'Sort lancé sur les shooteurs')] }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Henrik Olsen', number: 44, role: ROLE.low, guards: 'o4', a: { rimProtect: 66 } }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Pape Diouf', number: 50, role: ROLE.rim, guards: 'o5', a: { speed: 62, rimProtect: 84 }, tendencies: [b('Hedges hard above the screen', 'Fait des hedges agressifs au-dessus de l’écran')] }),
  ],
  start: { o5: 'highPost' },
  setup: [{ op: 'screen', id: 'o5', at: { x: 0.8, z: 9.0 } }, { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 1.8, z: 9.2 } }, { op: 'move', id: 'o5', to: { x: 0.2, z: 6.6 }, anim: 'run' }] }],
  first: 'hedge',
  decisions: {
    hedge: {
      id: 'hedge',
      prompt: b('Their big jumps out high and the roller slips behind him. Your read?', 'Leur pivot sort haut et le rouleur glisse derrière lui. Votre lecture ?'),
      ball: 'o1',
      offense: { o1: { x: 1.8, z: 9.2 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftDunker', o5: { x: 0.2, z: 6.6 } },
      defense: {
        d1: { role: 'onball', at: { x: 0.4, z: 9.9 } },
        d2: { role: 'help', help: { x: -3.6, z: 5.8 } },
        d3: { role: 'help', help: { x: 4.6, z: 2.6 } },
        d4: { role: 'low', help: { x: -1.6, z: 2.8 } },
        d5: { role: 'trap', at: { x: 2.4, z: 8.4 } },
      },
      options: [
        { id: 'pocket', label: b('Hit the roller behind the hedge', 'Servir le rouleur derrière le hedge'), action: { kind: 'pass', to: 'o5', pass: 'bounce', then: 'attack', next: 'shortroll' }, insight: b('Two defenders are on you. The roller is the open man and he passes well.', 'Deux défenseurs sont sur vous. Le rouleur est libre et il passe bien.'), concepts: ['short-rolls', 'hedging'] },
        { id: 'split', label: b('Split the two defenders', 'Passer entre les deux défenseurs'), action: { kind: 'drive', side: 'left', to: { x: 0.8, z: 6.0 } }, insight: b('Splitting a hedge works only if the gap is wide. Here it is not.', 'Passer entre les deux ne marche que si l’espace est large. Ici, il ne l’est pas.'), concepts: ['hedging'] },
        { id: 'pullup', label: b('Pull-up three over the hedge', 'Tir à 3 points au-dessus du hedge'), action: { kind: 'shoot', shot: 'pullup3' }, insight: b('The hedging big is right in your face.', 'Le pivot qui sort est juste devant vous.'), concepts: ['shot-selection'] },
        { id: 'retreat', label: b('Retreat dribble and reset', 'Dribble arrière et relancer'), action: { kind: 'reset' }, insight: b('Safe, but you leave a 4-on-3 on the table.', 'Sûr, mais vous laissez passer un 4 contre 3.'), concepts: ['advantage-preservation'] },
      ],
    },
    shortroll: {
      id: 'shortroll',
      actor: 'o5',
      prompt: b('Now you are the roller, catching at the nail. The low man steps up. Your read?', 'Vous êtes maintenant le rouleur, au nail. Le low man monte. Votre lecture ?'),
      ball: 'o5',
      offense: { o1: { x: 1.8, z: 9.6 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftDunker', o5: { x: 0.2, z: 6.0 } },
      defense: {
        d1: { role: 'trap', at: { x: 1.2, z: 9.0 } },
        d2: { role: 'help', help: { x: -3.6, z: 5.4 } },
        d3: { role: 'help', help: { x: 2.6, z: 1.6 } },
        d4: { role: 'low', help: { x: -0.4, z: 4.4 } },
        d5: { role: 'trap', at: { x: 1.4, z: 7.6 } },
      },
      options: [
        { id: 'corner', label: b('Skip to the right corner', 'Transversale au corner droit'), action: { kind: 'pass', to: 'o3', pass: 'skip', then: 'shoot', next: 'corner' }, insight: b('Owusu sank to the dunker. Obi is open in the corner.', 'Owusu a resserré sur le dunker. Obi est seul dans le corner.'), concepts: ['skip-passes', 'short-rolls'] },
        { id: 'dunker', label: b('Dump to the dunker', 'Donner au dunker'), action: { kind: 'pass', to: 'o4', pass: 'bounce', then: 'finish' }, insight: b('The low man stepped up, but the corner defender sank behind him.', 'Le low man est monté, mais le défenseur du corner a resserré derrière lui.'), concepts: ['low-man-responsibilities'] },
        { id: 'floater', label: b('Floater', 'Floater'), action: { kind: 'shoot', shot: 'floater' }, insight: b('Shooting over a defender who stepped up to you.', 'Tirer au-dessus d’un défenseur monté sur vous.'), concepts: ['shot-selection'] },
      ],
    },
    corner: {
      id: 'corner',
      actor: 'o3',
      prompt: b('Now you are the corner shooter. Owusu is flying at you. Your read?', 'Vous êtes maintenant le shooteur du corner. Owusu arrive lancé. Votre lecture ?'),
      ball: 'o3',
      offense: { o1: { x: 1.8, z: 9.6 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftDunker', o5: { x: 0.2, z: 6.0 } },
      defense: {
        d1: { role: 'help', at: { x: 1.2, z: 8.6 } },
        d2: { role: 'help', help: { x: -3.2, z: 5.2 } },
        d3: { role: 'onball', at: { x: 5.8, z: 1.7 } },
        d4: { role: 'help', at: { x: -0.4, z: 4.0 } },
        d5: { role: 'help', at: { x: 1.0, z: 6.4 } },
      },
      driveTargets: { left: { x: 3.2, z: 3.2 } },
      options: [
        { id: 'drive', label: b('Attack the flying closeout', 'Attaquer le closeout lancé'), action: { kind: 'drive', side: 'left', to: { x: 3.2, z: 3.2 } }, insight: b('He stops only 42% of drives going to his left, and nobody protects the rim behind him.', 'Il ne stoppe que 42 % des pénétrations vers sa gauche, et personne ne protège le cercle derrière lui.'), concepts: ['closeouts', 'advantage-preservation'] },
        { id: 'shoot', label: b('Shoot it', 'Tirer'), action: { kind: 'shoot', shot: 'three' }, insight: b('A 41% shooter, but he will be on your release.', 'Un shooteur à 41 %, mais il sera sur votre tir.'), concepts: ['shot-selection'] },
        { id: 'swing', label: b('Extra pass to the wing', 'Passe supplémentaire à l’aile'), action: { kind: 'pass', to: 'o2', pass: 'skip', then: 'shoot' }, insight: b('The wing is guarded; the extra pass resets the defense.', 'L’aile est défendue ; la passe supplémentaire laisse la défense se replacer.'), concepts: ['ball-movement'] },
      ],
    },
  },
  concepts: ['hedging', 'short-rolls', 'skip-passes', 'closeouts', 'complete-possession-analysis'],
};

/* ------------------------------------------------------------------ */
/* Defense: the open center, then the drive                            */
/* ------------------------------------------------------------------ */
export const possessionStretch: Scenario = {
  id: 'possession-stretch',
  mode: 'defense',
  tier: 7,
  title: b('Full possession: the open center, then the drive', 'Possession complète : le pivot ouvert, puis la pénétration'),
  summary: b('Their center pops to the top and catches. Make your call, then read what their guard does next.', 'Leur pivot s’écarte en haut et reçoit. Faites votre choix, puis lisez ce que fait leur meneur ensuite.'),
  situation: b('Third quarter, up 2. Pick-and-pop.', 'Troisième quart-temps, +2. Pick-and-pop.'),
  clock: { quarter: 3, game: '3:40', shot: 15, score: [62, 60] },
  user: 'd5',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Kevin Asamoah', number: 0, role: ROLE.handler, a: { handle: 86, finishing: 82 }, model: { drive: { left: { fg: 0.6, tov: 0.08, pullup: 0.42 }, right: { fg: 0.57, tov: 0.09, pullup: 0.4 } } } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Florian Weiss', number: 5, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Abdoulaye Ba', number: 7, role: ROLE.cornerShooter, model: { catchShoot3: 0.36 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Rui Almeida', number: 30, role: ROLE.cornerShooter, model: { catchShoot3: 0.35 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Dmitri Volkov', number: 12, role: b('Pick-and-pop center', 'Pivot pick-and-pop'), a: { three: 72, handle: 50, passing: 70 }, model: { catchShoot3: 0.34 }, tendencies: [b('34% on catch-and-shoot threes, 4 attempts per game', '34 % en catch-and-shoot à 3 points, 4 tentatives par match'), b('Swings it to the guard when he is closed out', 'Redonne au meneur quand on sort sur lui')] }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Tom Fischer', number: 2, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Yaw Mensah', number: 11, role: ROLE.wingD, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Léo Garcia', number: 23, role: ROLE.wingD, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Ali Demir', number: 33, role: ROLE.stunt, guards: 'o4', a: { rimProtect: 40 } }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'You', number: 55, role: ROLE.you, guards: 'o5', a: { rimProtect: 86, perimeterD: 52, speed: 62 } }),
  ],
  start: { o5: { x: 0.8, z: 8.0 }, d5: { x: 0.4, z: 5.2 } },
  startBall: 'o1',
  setup: [{ op: 'screen', id: 'o5', at: { x: 0.8, z: 8.0 } }, { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: 'rightSlot' }, { op: 'move', id: 'o5', to: { x: -0.4, z: 8.9 }, anim: 'jog' }] }, { op: 'pass', from: 'o1', to: 'o5' }],
  first: 'pop',
  decisions: {
    pop: {
      id: 'pop',
      prompt: b('Volkov catches at the top. You are in the paint. Your call?', 'Volkov reçoit en haut. Vous êtes dans la raquette. Votre choix ?'),
      ball: 'o5',
      offense: { o1: 'rightSlot', o2: 'leftWing', o3: 'rightCorner', o4: 'leftCorner', o5: { x: -0.4, z: 8.9 } },
      defense: {
        d1: { role: 'onball', at: { x: 2.4, z: 7.4 } },
        d2: { role: 'help', help: { x: -3.6, z: 5.6 } },
        d3: { role: 'help', help: { x: 4.4, z: 2.4 } },
        d4: { role: 'help', help: { x: -4.6, z: 2.2 } },
        d5: { role: 'help', at: { x: 0.2, z: 3.8 } },
      },
      options: [
        { id: 'contest', label: b('Close out to the top', 'Sortir en haut'), action: { kind: 'stretch', style: 'contest' }, insight: b('34% is right at the line. Closing out leaves no rim protection behind you.', '34 %, c’est pile la limite. Sortir ne laisse aucune protection du cercle derrière vous.'), concepts: ['closeouts', 'rim-protection'], next: 'drive' },
        { id: 'show', label: b('Show, then get back', 'Monter, puis revenir'), action: { kind: 'stretch', style: 'show' }, insight: b('Bother the shot without giving up the paint.', 'Gêner le tir sans abandonner la raquette.'), concepts: ['help-and-recover'], next: 'drive' },
        { id: 'stay', label: b('Leave him, guard the rim', 'Le laisser, protéger le cercle'), action: { kind: 'stretch', style: 'stay' }, insight: b('Dares a 34% shooter and keeps Asamoah out of the paint.', 'Met au défi un shooteur à 34 % et garde Asamoah hors de la raquette.'), concepts: ['rim-protection'], next: 'drive' },
      ],
    },
    drive: {
      id: 'drive',
      prompt: b('Volkov swings it back. Asamoah drives middle. Help or recover to Volkov?', 'Volkov redonne la balle. Asamoah pénètre au milieu. Aider ou revenir sur Volkov ?'),
      ball: 'o1',
      offense: { o1: { x: 1.2, z: 5.0 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftCorner', o5: { x: -0.6, z: 9.0 } },
      defense: {
        d1: { role: 'onball', at: { x: 2.2, z: 5.8 } },
        d2: { role: 'help', help: { x: -3.2, z: 5.0 } },
        d3: { role: 'help', help: { x: 4.4, z: 2.2 } },
        d4: { role: 'help', help: { x: -4.4, z: 2.2 } },
        d5: { role: 'help', at: { x: 0.0, z: 6.2 } },
      },
      options: [
        { id: 'stay', label: b('Wall up at the rim', 'Fermer le cercle'), action: { kind: 'stretch', style: 'stay' }, insight: b('He is already past his man. The rim is the bigger threat than a 34% three.', 'Il a déjà passé son défenseur. Le cercle est une plus grande menace qu’un 3 points à 34 %.'), concepts: ['rim-protection', 'help-defense'] },
        { id: 'show', label: b('Stunt at the ball, then recover', 'Feinter vers le porteur, puis revenir'), action: { kind: 'stretch', style: 'show' }, insight: b('A stunt slows a dribbler who is not yet at the rim.', 'Une feinte ralentit un dribbleur qui n’est pas encore au cercle.'), concepts: ['stunt'] },
        { id: 'contest', label: b('Recover to Volkov', 'Revenir sur Volkov'), action: { kind: 'stretch', style: 'contest' }, insight: b('Chasing the shooter opens a layup.', 'Courir après le shooteur ouvre un lay-up.'), concepts: ['closeouts'] },
      ],
    },
  },
  concepts: ['rim-protection', 'closeouts', 'help-defense', 'complete-possession-analysis'],
};

/* ------------------------------------------------------------------ */
/* Defense: low man, then the closeout                                 */
/* ------------------------------------------------------------------ */
export const possessionLowMan: Scenario = {
  id: 'possession-lowman',
  mode: 'defense',
  tier: 6,
  title: b('Full possession: tag, then close out', 'Possession complète : tag, puis closeout'),
  summary: b('You are the weak-side low man. Stop the roller, then recover to your shooter when the ball is kicked out.', 'Vous êtes le low man côté faible. Stoppez le rouleur, puis revenez sur votre shooteur quand la balle ressort.'),
  situation: b('Fourth quarter, down 1. Side pick-and-roll.', 'Quatrième quart-temps, -1. Pick-and-roll latéral.'),
  clock: { quarter: 4, game: '0:58', shot: 14, score: [99, 100] },
  user: 'd4',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Jérémie Bonnet', number: 6, role: ROLE.handler, a: { passing: 84, handle: 84 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Kemal Arslan', number: 17, role: ROLE.wingShooter, model: { catchShoot3: 0.36 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Simon Petit', number: 25, role: ROLE.wingShooter, model: { catchShoot3: 0.35 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Nnamdi Eze', number: 35, role: ROLE.cornerShooter, a: { three: 86, handle: 56, finishing: 64 }, model: { catchShoot3: 0.41 }, tendencies: [b('41% from the corner, drives only on bad closeouts', '41 % dans le corner, ne pénètre que sur les mauvais closeouts')] }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Cheick Sylla', number: 14, role: ROLE.roller, a: { finishing: 86 }, model: { rollFinish: 0.73 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Pablo Ortega', number: 3, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Lars Nilsen', number: 7, role: ROLE.stunt, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Bakary Diallo', number: 19, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'You', number: 41, role: ROLE.you, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Jan Novak', number: 52, role: ROLE.rim, guards: 'o5', a: { speed: 52 } }),
  ],
  start: { o1: 'leftWing', o5: { x: -3.4, z: 6.8 }, d1: { x: -4.6, z: 5.6 }, d5: { x: -2.8, z: 5.6 } },
  setup: [{ op: 'screen', id: 'o5', at: { x: -4.4, z: 6.6 } }, { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: -1.8, z: 5.0 } }, { op: 'move', id: 'o5', to: { x: -0.6, z: 3.2 }, anim: 'run' }] }],
  first: 'roll',
  decisions: {
    roll: {
      id: 'roll',
      prompt: b('Sylla is rolling free. Your move?', 'Sylla roule libre. Votre choix ?'),
      ball: 'o1',
      offense: { o1: { x: -1.8, z: 5.0 }, o2: 'rightWing', o3: 'leftCorner', o4: 'rightCorner', o5: { x: -0.4, z: 3.0 } },
      defense: {
        d1: { role: 'onball', at: { x: -3.0, z: 5.8 } },
        d2: { role: 'help', help: { x: 3.4, z: 4.6 } },
        d3: { role: 'help', help: { x: -4.6, z: 2.4 } },
        d4: { role: 'low', help: { x: 4.6, z: 1.4 } },
        d5: { role: 'help', at: { x: -2.4, z: 4.6 } },
      },
      options: [
        { id: 'tag', label: b('Tag the roller', 'Toucher le rouleur'), action: { kind: 'lowman', action: 'tag' }, insight: b('Stop the 73% finisher first.', 'Stoppez d’abord le finisseur à 73 %.'), concepts: ['tagging'], next: 'closeout' },
        { id: 'stay', label: b('Stay with Eze', 'Rester sur Eze'), action: { kind: 'lowman', action: 'stay' }, insight: b('Leaves a lob to a 73% finisher.', 'Laisse un lob à un finisseur à 73 %.'), concepts: ['help-defense'], next: 'closeout' },
        { id: 'sink', label: b('Sink to the rim', 'Fermer le cercle'), action: { kind: 'lowman', action: 'sink' }, insight: b('Leaves a 41% shooter wide open.', 'Laisse seul un shooteur à 41 %.'), concepts: ['help-and-recover'], next: 'closeout' },
      ],
    },
    closeout: {
      id: 'closeout',
      prompt: b('Bonnet kicks it to Eze in the corner. Close out.', 'Bonnet ressort vers Eze dans le corner. Faites votre closeout.'),
      ball: 'o4',
      offense: { o1: { x: -1.2, z: 4.4 }, o2: 'rightWing', o3: 'leftCorner', o4: 'rightCorner', o5: { x: -0.4, z: 2.4 } },
      defense: {
        d1: { role: 'help', at: { x: -2.0, z: 5.2 } },
        d2: { role: 'help', at: { x: 3.6, z: 5.2 } },
        d3: { role: 'help', at: { x: -4.4, z: 2.2 } },
        d4: { role: 'help', at: { x: 2.6, z: 2.0 } },
        d5: { role: 'rim', at: { x: -0.6, z: 1.8 } },
      },
      options: [
        { id: 'hard', label: b('Sprint and high hands', 'Sprint, mains hautes'), action: { kind: 'closeout', style: 'hard' }, insight: b('He shoots 41% and rarely drives: take the shot away.', 'Il tire à 41 % et pénètre rarement : enlevez le tir.'), concepts: ['closeouts'] },
        { id: 'short', label: b('Short, under control', 'Court, contrôlé'), action: { kind: 'closeout', style: 'short' }, insight: b('Controlled, but gives a shooter space.', 'Contrôlé, mais laisse de l’espace à un shooteur.'), concepts: ['closeouts'] },
        { id: 'flyby', label: b('Fly by', 'Fly-by'), action: { kind: 'closeout', style: 'flyby' }, insight: b('Gambles on a block.', 'Parie sur un contre.'), concepts: ['closeouts'] },
      ],
    },
  },
  concepts: ['low-man-responsibilities', 'tagging', 'closeouts', 'complete-possession-analysis'],
};

export const CHAINS: Scenario[] = [possessionHedge, possessionStretch, possessionLowMan];
