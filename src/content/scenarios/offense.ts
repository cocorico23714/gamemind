import type { Scenario } from '@/engine/types';
import { P, ROLE, b } from '../kit';

/* ------------------------------------------------------------------ */
/* O-1  Beat your man, then read the low man                           */
/* ------------------------------------------------------------------ */
export const readTheLowMan: Scenario = {
  id: 'read-the-low-man',
  mode: 'offense',
  tier: 6,
  title: b('Beat your man, then read the low man', 'Battre son défenseur, puis lire le low man'),
  summary: b(
    'You catch on the right wing against a defender who guards right-hand drives well. Choose your attack, then read the rim protector and the low man.',
    'Vous recevez sur l’aile droite face à un défenseur solide sur les pénétrations à droite. Choisissez votre attaque, puis lisez le protecteur du cercle et le low man.',
  ),
  situation: b('Third quarter, tied. Weak-side spacing with a shooter in the left corner.', 'Troisième quart-temps, égalité. Écartement côté faible avec un shooteur dans le corner gauche.'),
  clock: { quarter: 3, game: '5:48', shot: 15, score: [61, 61] },
  user: 'o2',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Malik Diarra', number: 3, role: ROLE.handler, a: { passing: 84 } }),
    P({
      id: 'o2', team: 'O', pos: 'SG', name: 'Théo Laurent', number: 11, role: ROLE.you,
      a: { handle: 82, finishing: 70, three: 70, passing: 70, iq: 74 },
      model: { drive: { left: { fg: 0.58, tov: 0.07, pullup: 0.44 }, right: { fg: 0.47, tov: 0.11, pullup: 0.38 } }, catchShoot3: 0.37, pullup3: 0.33 },
    }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Ibrahim Sow', number: 7, role: ROLE.wingShooter, model: { catchShoot3: 0.36 } }),
    P({
      id: 'o4', team: 'O', pos: 'PF', name: 'Lucas Moreau', number: 24, role: ROLE.cornerShooter,
      a: { three: 80 }, model: { catchShoot3: 0.42 },
      tendencies: [b('42% on corner threes this season', '42 % sur les tirs à 3 points dans le corner cette saison')],
    }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Samuel Okafor', number: 15, role: ROLE.dunker, model: { rollFinish: 0.7 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Andre Vasquez', number: 1, role: ROLE.nail, guards: 'o1' }),
    P({
      id: 'd2', team: 'D', pos: 'SG', name: 'Jonah Pike', number: 5, role: ROLE.onball, guards: 'o2',
      a: { perimeterD: 72 }, model: { stopDrive: { left: 0.46, right: 0.82 } },
      strengths: [b('Mirrors right-hand drives and beats you to the baseline', 'Suit parfaitement les pénétrations main droite et coupe la ligne de fond')],
      weaknesses: [b('Slow to open his hips when you go left, toward the middle', 'Lent à ouvrir les hanches quand vous partez à gauche, vers le milieu')],
      scouting: {
        title: b('Defending drives', 'Défense sur pénétrations'),
        columns: [b('Your left', 'Votre gauche'), b('Your right', 'Votre droite')],
        rows: [
          { label: b('Drives stopped', 'Pénétrations stoppées'), values: ['46%', '82%'] },
          { label: b('Points allowed per drive', 'Points concédés par pénétration'), values: ['1.08', '0.71'] },
          { label: b('Fouls per 36 min', 'Fautes par 36 min'), values: ['3.9', '2.1'] },
        ],
      },
    }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Marcus Hale', number: 21, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Viktor Berg', number: 33, role: ROLE.low, guards: 'o4', a: { speed: 66 } }),
    P({
      id: 'd5', team: 'D', pos: 'C', name: 'Olu Bamidele', number: 50, role: ROLE.rim, guards: 'o5', a: { rimProtect: 88 },
      strengths: [b('2.4 blocks per game, steps up early', '2,4 contres par match, monte tôt en aide')],
    }),
  ],
  start: { o1: 'top', o2: { x: 6.2, z: 4.4 }, o3: 'leftWing', o4: 'leftCorner', o5: 'rightBlock', d1: { x: 0, z: 7.8 }, d2: { x: 5.2, z: 4.6 }, d3: { x: -4.4, z: 5.6 }, d4: { x: -5.6, z: 1.6 }, d5: { x: 1.6, z: 2.4 } },
  startBall: 'o1',
  setup: [
    { op: 'together', ops: [{ op: 'move', id: 'o2', to: 'rightWing', anim: 'run' }, { op: 'move', id: 'o5', to: 'rightDunker', anim: 'jog' }] },
    { op: 'pass', from: 'o1', to: 'o2' },
  ],
  first: 'catch',
  decisions: {
    catch: {
      id: 'catch',
      prompt: b('You caught it on the right wing. What do you attack?', 'Vous avez reçu sur l’aile droite. Qu’attaquez-vous ?'),
      ball: 'o2',
      offense: { o1: 'top', o2: 'rightWing', o3: 'leftWing', o4: 'leftCorner', o5: 'rightDunker' },
      defense: {
        d1: { role: 'nail', help: { x: 0.6, z: 6.2 } },
        d2: { role: 'onball', shade: 0.45 },
        d3: { role: 'help', help: { x: -3.0, z: 4.8 } },
        d4: { role: 'low', help: { x: -2.2, z: 1.8 } },
        d5: { role: 'rim', help: { x: 1.4, z: 1.6 } },
      },
      driveTargets: { left: { x: 1.1, z: 4.0 }, right: 'rightBaseline' },
      options: [
        { id: 'left', label: b('Drive left, to the middle', 'Pénétrer à gauche, vers le milieu'), action: { kind: 'drive', side: 'left', to: { x: 1.1, z: 4.0 }, next: 'paint' }, insight: b('Attack the side the scouting report gives you. Pike stops 82% of right-hand drives but only 46% going left.', 'Attaquez le côté que le scouting vous offre. Pike stoppe 82 % des pénétrations à droite, mais seulement 46 % à gauche.'), concepts: ['exploiting-defensive-weaknesses', 'advantage-creation'] },
        { id: 'right', label: b('Drive right, to the baseline', 'Pénétrer à droite, vers la ligne de fond'), action: { kind: 'drive', side: 'right', to: 'rightBaseline' }, insight: b('Going right runs into his strength, and the baseline drive ends next to the rim protector.', 'Partir à droite, c’est attaquer sa force, et la pénétration côté ligne de fond finit sur le protecteur du cercle.'), concepts: ['isolation'] },
        { id: 'shoot', label: b('Shoot the catch-and-shoot three', 'Tirer à 3 points en catch-and-shoot'), action: { kind: 'shoot', shot: 'three' }, insight: b('He is on your shooting hand within a metre. A contested 37% shooter is a below-average shot this early in the clock.', 'Il est sur votre main de tir à moins d’un mètre. Un tir contesté d’un shooteur à 37 % est en dessous de la moyenne avec autant de temps.'), concepts: ['shot-selection'] },
        { id: 'swing', label: b('Swing it back to the top', 'Ressortir la balle en haut'), action: { kind: 'pass', to: 'o1', pass: 'chest', then: 'attack' }, insight: b('Safe, but it gives back an advantage the scouting report handed you.', 'Sûr, mais vous rendez un avantage que le scouting vous offrait.'), concepts: ['ball-movement'] },
      ],
    },
    paint: {
      id: 'paint',
      prompt: b('You are past him. The rim protector steps up. What now?', 'Vous l’avez passé. Le protecteur du cercle monte. Et maintenant ?'),
      ball: 'o2',
      offense: { o1: 'top', o2: { x: 1.0, z: 4.1 }, o3: 'leftWing', o4: 'leftCorner', o5: 'rightDunker' },
      defense: {
        d1: { role: 'nail', help: { x: 0.2, z: 6.0 } },
        d2: { role: 'onball', at: { x: 2.4, z: 5.2 } },
        d3: { role: 'help', help: { x: -3.6, z: 4.2 } },
        d4: { role: 'low', help: { x: 1.4, z: 0.9 } },
        d5: { role: 'rim', help: { x: 0.7, z: 2.8 } },
      },
      variation: b('Hall of Fame defenses pre-rotate: the opposite wing defender drops to the corner before you pass. Watch his feet, then hit the man he left.', 'Les défenses Hall of Fame pré-rotent : le défenseur de l’aile opposée descend vers le corner avant votre passe. Regardez ses appuis, puis servez le joueur qu’il a lâché.'),
      options: [
        { id: 'rim', label: b('Finish at the rim', 'Finir au cercle'), action: { kind: 'shoot', shot: 'rim' }, insight: b('Only right if the rim protector stayed home. When he steps up, you are finishing over a 2.4-block shot-blocker.', 'Seulement si le protecteur est resté chez lui. S’il monte, vous finissez face à un contreur à 2,4 contres par match.'), concepts: ['shot-selection'] },
        { id: 'floater', label: b('Floater', 'Floater'), action: { kind: 'shoot', shot: 'floater' }, insight: b('The floater beats a big who sits deep. It is a counter, not a first choice, when he has already stepped up to you.', 'Le floater bat un pivot resté bas. C’est une réponse, pas un premier choix, quand il est déjà monté sur vous.'), concepts: ['shot-selection'] },
        { id: 'pullup', label: b('Pull up', 'Tir après dribble'), action: { kind: 'shoot', shot: 'pullup2' }, insight: b('A pull-up two from the lane is the lowest-value shot in basketball unless you are wide open.', 'Un tir à mi-distance dans la raquette est le tir le moins rentable, sauf si vous êtes totalement seul.'), concepts: ['shot-selection'] },
        { id: 'roller', label: b('Dump it to the dunker spot', 'Donner sur la ligne de fond (dunker spot)'), action: { kind: 'pass', to: 'o5', pass: 'dump', then: 'finish' }, insight: b('When the rim protector steps up, his man is behind him. The low man must tag that player, which opens the corner.', 'Quand le protecteur monte, son joueur est derrière lui. Le low man doit le toucher, ce qui ouvre le corner.'), concepts: ['low-man-responsibilities'] },
        { id: 'corner', label: b('Kick to the left corner', 'Ressortir dans le corner gauche'), action: { kind: 'pass', to: 'o4', pass: 'skip', then: 'shoot' }, insight: b('The low man came over to tag the dunker. Moreau shoots 42% from that corner.', 'Le low man est venu toucher le joueur sur la ligne de fond. Moreau tire à 42 % dans ce corner.'), concepts: ['skip-passes', 'low-man-responsibilities'] },
        { id: 'wing', label: b('Kick to the opposite wing', 'Ressortir sur l’aile opposée'), action: { kind: 'pass', to: 'o3', pass: 'kick', then: 'shoot' }, insight: b('The opposite wing defender sinks to the gap but is still close. It is a pass, not an advantage.', 'Le défenseur de l’aile opposée resserre mais reste proche. C’est une passe, pas un avantage.'), concepts: ['ball-movement'] },
        { id: 'reset', label: b('Reset the offense', 'Relancer l’attaque'), action: { kind: 'reset' }, insight: b('You gave up a two-on-one. A reset is safe, but it wastes the advantage you created.', 'Vous abandonnez un deux-contre-un. Relancer est sûr, mais l’avantage créé est perdu.'), concepts: ['advantage-preservation'] },
      ],
    },
  },
  concepts: ['low-man-responsibilities', 'exploiting-defensive-weaknesses', 'advantage-creation', 'skip-passes', 'rim-protection'],
};

/* ------------------------------------------------------------------ */
/* O-2  Punish the drop                                                */
/* ------------------------------------------------------------------ */
export const punishTheDrop: Scenario = {
  id: 'punish-the-drop',
  mode: 'offense',
  tier: 2,
  title: b('Punish the drop', 'Sanctionner le drop'),
  summary: b('You run a high pick-and-roll. Their center drops deep to protect the rim. Read his depth and take what he gives you.', 'Vous jouez un pick-and-roll axial. Leur pivot recule pour protéger le cercle. Lisez sa profondeur et prenez ce qu’il vous donne.'),
  situation: b('Second quarter, down 3. High pick-and-roll.', 'Deuxième quart-temps, -3. Pick-and-roll axial.'),
  clock: { quarter: 2, game: '6:02', shot: 16, score: [29, 32] },
  user: 'o1',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Noé Garnier', number: 10, role: ROLE.you, a: { three: 80, mid: 80, handle: 84, passing: 78 }, model: { pullup3: 0.37, pullup2: 0.48 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Idris Bakayoko', number: 2, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Ethan Clarke', number: 12, role: ROLE.cornerShooter, model: { catchShoot3: 0.38 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Rémi Fontaine', number: 20, role: ROLE.cornerShooter, model: { catchShoot3: 0.35 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Kofi Annan-Ware', number: 32, role: ROLE.roller, model: { rollFinish: 0.68 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Lionel Brun', number: 3, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Aaron Stokes', number: 1, role: ROLE.wingD, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Bilal Haddad', number: 23, role: ROLE.low, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Carl Jansen', number: 40, role: ROLE.low, guards: 'o4' }),
    P({
      id: 'd5', team: 'D', pos: 'C', name: 'Goran Petrović', number: 15, role: ROLE.rim, guards: 'o5', a: { rimProtect: 90, speed: 48, perimeterD: 40 },
      tendencies: [b('Drops to the free-throw line on every pick-and-roll', 'Recule jusqu’à la ligne des lancers francs sur chaque pick-and-roll')],
      weaknesses: [b('Slow to step up to the level of the screen', 'Lent à remonter au niveau de l’écran')],
    }),
  ],
  start: { o5: 'highPost' },
  setup: [
    { op: 'screen', id: 'o5', at: { x: 0.8, z: 9.0 } },
    { op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 1.6, z: 8.4 } }, { op: 'move', id: 'o5', to: { x: -0.4, z: 6.0 }, anim: 'run' }] },
  ],
  first: 'drop',
  decisions: {
    drop: {
      id: 'drop',
      prompt: b('You come off the screen. Petrović is sitting deep. Your read?', 'Vous sortez de l’écran. Petrović reste bas. Votre lecture ?'),
      ball: 'o1',
      offense: { o1: { x: 1.6, z: 8.5 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftCorner', o5: { x: -0.4, z: 6.0 } },
      defense: {
        d1: { role: 'onball', at: { x: 0.5, z: 9.8 } },
        d2: { role: 'help', help: { x: -3.4, z: 6.0 } },
        d3: { role: 'low', help: { x: 4.4, z: 2.0 } },
        d4: { role: 'low', help: { x: -3.6, z: 2.0 } },
        d5: { role: 'rim', at: { x: 0.0, z: 4.5 } },
      },
      options: [
        { id: 'pullup3', label: b('Pull-up three', 'Tir à 3 points après dribble'), action: { kind: 'shoot', shot: 'pullup3' }, insight: b('Your defender is trailing over the screen and the big is four metres away. A 37% pull-up three with nobody in your face is a quality shot.', 'Votre défenseur suit derrière l’écran et le pivot est à quatre mètres. Un 3 points après dribble à 37 % sans opposition est un bon tir.'), concepts: ['drop-coverage', 'shot-selection'] },
        { id: 'snake', label: b('Snake to the elbow pull-up', 'Serpenter jusqu’au tir au coude'), action: { kind: 'drive', side: 'left', to: 'rightElbow' }, insight: b('Keep your defender on your back and pull up in front of the drop. 48% from there.', 'Gardez votre défenseur dans le dos et tirez devant le pivot en drop. 48 % depuis là.'), concepts: ['drop-coverage', 'pick-and-roll'] },
        { id: 'pocket', label: b('Pocket pass to the roller', 'Passe à terre au rouleur (pocket pass)'), action: { kind: 'pass', to: 'o5', pass: 'pocket', then: 'finish' }, insight: b('The drop exists to stop exactly this pass. The big is between the roller and the rim.', 'Le drop existe pour empêcher exactement cette passe. Le pivot est entre le rouleur et le cercle.'), concepts: ['pocket-passes'] },
        { id: 'reject', label: b('Reject the screen, drive right', 'Refuser l’écran, pénétrer à droite'), action: { kind: 'drive', side: 'right', to: 'rightLane' }, insight: b('Rejecting works against a defender who jumps the screen. He did not; he is trailing.', 'Refuser l’écran marche contre un défenseur qui le passe par-dessus trop tôt. Il ne l’a pas fait ; il suit derrière.'), concepts: ['screens'] },
        { id: 'reset', label: b('Reset', 'Relancer'), action: { kind: 'reset' }, insight: b('The drop hands you a shot on purpose. Turning it down plays into their plan.', 'Le drop vous offre volontairement un tir. Le refuser, c’est jouer leur plan.'), concepts: ['possession-management'] },
      ],
    },
  },
  concepts: ['pick-and-roll', 'drop-coverage', 'shot-selection'],
};

/* ------------------------------------------------------------------ */
/* O-3  The short roll 4-on-3                                          */
/* ------------------------------------------------------------------ */
export const shortRoll: Scenario = {
  id: 'short-roll',
  mode: 'offense',
  tier: 6,
  title: b('Play the short roll 4-on-3', 'Jouer le short roll en 4 contre 3'),
  summary: b('They blitzed your guard. You are the screener and you just caught it at the free-throw line with four teammates against three defenders.', 'Ils ont fait une prise à deux sur votre meneur. Vous êtes le poseur d’écran et vous recevez sur la ligne des lancers francs, à quatre contre trois.'),
  situation: b('Third quarter, tied. Blitz on the high pick-and-roll.', 'Troisième quart-temps, égalité. Prise à deux sur le pick-and-roll axial.'),
  clock: { quarter: 3, game: '2:40', shot: 13, score: [70, 70] },
  user: 'o5',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Mateus Silva', number: 5, role: ROLE.handler }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Jamal Okoro', number: 3, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Bruno Lefèvre', number: 6, role: ROLE.cornerShooter, a: { three: 82 }, model: { catchShoot3: 0.4 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Wes Turner', number: 34, role: ROLE.dunker, a: { finishing: 80 }, model: { rollFinish: 0.7 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Amir Haddadi', number: 0, role: ROLE.you, a: { passing: 72, finishing: 74, mid: 60 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Colin Reyes', number: 8, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Darnell Hughes', number: 24, role: ROLE.nail, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Jakob Huber', number: 19, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Ola Lindqvist', number: 22, role: ROLE.low, guards: 'o4', a: { rimProtect: 64 } }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Tariq Mansour', number: 11, role: ROLE.rim, guards: 'o5' }),
  ],
  start: { o5: { x: 0.8, z: 9.2 }, d5: { x: 1.6, z: 8.6 } },
  startBall: 'o1',
  setup: [
    { op: 'together', ops: [{ op: 'move', id: 'd5', to: { x: 1.2, z: 9.6 }, anim: 'run' }, { op: 'move', id: 'o5', to: { x: 0.2, z: 6.2 }, anim: 'run' }] },
    { op: 'pass', from: 'o1', to: 'o5', pass: 'bounce' },
  ],
  first: 'catch',
  decisions: {
    catch: {
      id: 'catch',
      prompt: b('You caught it in the middle. Lindqvist must choose. What is your read?', 'Vous recevez au milieu. Lindqvist doit choisir. Votre lecture ?'),
      ball: 'o5',
      offense: { o1: { x: 0.8, z: 10.2 }, o2: 'leftWing', o3: 'rightCorner', o4: 'leftDunker', o5: { x: 0.2, z: 6.2 } },
      defense: {
        d1: { role: 'trap', at: { x: 1.4, z: 10.6 } },
        d2: { role: 'stay' },
        d3: { role: 'help', help: { x: 2.4, z: 1.6 } },
        d4: { role: 'low', help: { x: -0.6, z: 3.2 } },
        d5: { role: 'trap', at: { x: 0.6, z: 9.6 } },
      },
      options: [
        { id: 'dunker', label: b('Hit the dunker', 'Servir le joueur sur la ligne de fond'), action: { kind: 'pass', to: 'o4', pass: 'bounce', then: 'finish' }, insight: b('If Lindqvist steps up to you, his man is alone under the rim.', 'Si Lindqvist monte sur vous, son joueur est seul sous le cercle.'), concepts: ['short-rolls', 'numerical-advantages'] },
        { id: 'corner', label: b('Skip to the right corner', 'Passe transversale au corner droit'), action: { kind: 'pass', to: 'o3', pass: 'skip', then: 'shoot' }, insight: b('Huber sinks to help on the dunker. Lefèvre shoots 40% from that corner.', 'Huber resserre pour aider sur la ligne de fond. Lefèvre tire à 40 % dans ce corner.'), concepts: ['skip-passes', 'short-rolls'] },
        { id: 'floater', label: b('Floater', 'Floater'), action: { kind: 'shoot', shot: 'floater' }, insight: b('The floater is for when nobody steps up. Here someone always does.', 'Le floater, c’est quand personne ne monte. Ici, quelqu’un monte toujours.'), concepts: ['short-rolls'] },
        { id: 'wing', label: b('Pass to the left wing', 'Passer sur l’aile gauche'), action: { kind: 'pass', to: 'o2', pass: 'chest', then: 'shoot' }, insight: b('Hughes never left Okoro. This pass goes to the one defender who is not stretched.', 'Hughes n’a jamais lâché Okoro. Cette passe va vers le seul défenseur qui n’est pas en difficulté.'), concepts: ['ball-movement'] },
        { id: 'back', label: b('Give it back to Silva', 'Redonner la balle à Silva'), action: { kind: 'pass', to: 'o1', pass: 'chest', then: 'attack' }, insight: b('Two defenders are still with Silva. Passing back undoes the whole advantage.', 'Deux défenseurs sont encore sur Silva. Redonner la balle annule tout l’avantage.'), concepts: ['advantage-preservation'] },
      ],
    },
  },
  concepts: ['short-rolls', 'numerical-advantages', 'blitzing', 'skip-passes'],
};

/* ------------------------------------------------------------------ */
/* O-4  Attack the closeout                                            */
/* ------------------------------------------------------------------ */
export const attackCloseout: Scenario = {
  id: 'attack-closeout',
  mode: 'offense',
  tier: 2,
  title: b('Attack the closeout', 'Attaquer le closeout'),
  summary: b('You catch a kick-out in the right corner. Your defender is flying at you from the paint.', 'Vous recevez une ressortie dans le corner droit. Votre défenseur arrive lancé depuis la raquette.'),
  situation: b('First quarter. Drive and kick from the left side.', 'Premier quart-temps. Pénétration et ressortie côté gauche.'),
  clock: { quarter: 1, game: '5:15', shot: 10, score: [10, 12] },
  user: 'o3',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Kai Nakamura', number: 1, role: ROLE.handler }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Hamza Benali', number: 14, role: ROLE.wingShooter, model: { catchShoot3: 0.38 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Adrien Morel', number: 7, role: ROLE.you, a: { handle: 72, finishing: 72, three: 74 }, model: { catchShoot3: 0.37 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Oscar Lind', number: 33, role: ROLE.cornerShooter }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Babacar Sy', number: 50, role: ROLE.dunker }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Reggie Banks', number: 0, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Florent Michel', number: 5, role: ROLE.wingD, guards: 'o2' }),
    P({
      id: 'd3', team: 'D', pos: 'SF', name: 'Desmond Price', number: 21, role: ROLE.wingD, guards: 'o3', a: { perimeterD: 66 },
      model: { stopDrive: { left: 0.38, right: 0.6 } },
      tendencies: [b('Closes out hard and high', 'Fait des closeouts agressifs, mains hautes')],
      weaknesses: [b('Over-runs closeouts: beaten middle on 62% of attacks', 'Dépasse ses closeouts : battu vers le milieu sur 62 % des attaques')],
    }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Lars Holm', number: 44, role: ROLE.stunt, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Marcel Dupont', number: 12, role: ROLE.rim, guards: 'o5', a: { rimProtect: 80 } }),
  ],
  start: { o1: { x: -3.6, z: 6.8 }, d3: { x: 2.6, z: 3.0 } },
  startBall: 'o1',
  setup: [
    { op: 'dribble', id: 'o1', to: { x: -1.8, z: 4.4 } },
    { op: 'pass', from: 'o1', to: 'o3', pass: 'kick' },
    { op: 'move', id: 'o1', to: 'leftSlot', anim: 'jog' },
  ],
  first: 'catch',
  decisions: {
    catch: {
      id: 'catch',
      prompt: b('Price is flying at you, high hands. What do you do on the catch?', 'Price arrive lancé, mains hautes. Que faites-vous à la réception ?'),
      ball: 'o3',
      offense: { o1: 'leftSlot', o2: 'rightWing', o3: 'rightCorner', o4: 'leftCorner', o5: 'rightDunker' },
      defense: {
        d1: { role: 'stay' },
        d2: { role: 'help', help: { x: 3.6, z: 5.0 } },
        d3: { role: 'onball', at: { x: 5.9, z: 1.5 } },
        d4: { role: 'help', help: { x: -3.0, z: 2.0 } },
        d5: { role: 'rim', help: { x: 2.4, z: 1.3 } },
      },
      driveTargets: { left: { x: 2.2, z: 4.4 }, right: 'rightBaseline' },
      options: [
        { id: 'middle', label: b('Rip through and attack middle', 'Rip-through et attaquer le milieu'), action: { kind: 'drive', side: 'left', to: { x: 2.2, z: 4.4 } }, insight: b('He is coming too fast to change direction. One dribble past his outside foot and the help has to come from the weak side.', 'Il arrive trop vite pour changer de direction. Un dribble à côté de son pied extérieur, et l’aide doit venir du côté faible.'), concepts: ['closeouts', 'advantage-creation'] },
        { id: 'shoot', label: b('Shoot over the closeout', 'Tirer par-dessus le closeout'), action: { kind: 'shoot', shot: 'three' }, insight: b('He will be on your release. A contested corner three is fine late in the clock, not with 10 seconds left.', 'Il sera sur votre tir. Un 3 points contesté dans le corner va en fin de possession, pas avec 10 secondes.'), concepts: ['shot-selection'] },
        { id: 'baseline', label: b('Drive baseline', 'Pénétrer côté ligne de fond'), action: { kind: 'drive', side: 'right', to: 'rightBaseline' }, insight: b('Baseline is his good side, and it runs straight into Dupont at the dunker spot.', 'La ligne de fond est son bon côté, et elle mène droit sur Dupont près de la ligne de fond.'), concepts: ['closeouts'] },
        { id: 'swing', label: b('Swing to the wing', 'Donner à l’aile'), action: { kind: 'pass', to: 'o2', pass: 'chest', then: 'shoot' }, insight: b('A good extra pass if Benali is open. Michel is sitting in the gap, so check before you throw.', 'Une bonne passe supplémentaire si Benali est libre. Michel est dans l’intervalle : vérifiez avant de passer.'), concepts: ['ball-movement', 'advantage-preservation'] },
      ],
    },
  },
  concepts: ['closeouts', 'advantage-creation', 'advantage-preservation'],
};

/* ------------------------------------------------------------------ */
/* O-5  Beat the 2-3 zone                                              */
/* ------------------------------------------------------------------ */
export const beatTheZone: Scenario = {
  id: 'beat-the-zone',
  mode: 'offense',
  tier: 4,
  title: b('Beat the 2-3 zone from the middle', 'Battre la zone 2-3 par le milieu'),
  summary: b('They switched to a 2-3 zone. Your center flashes to the high post. Where does the ball go?', 'Ils passent en zone 2-3. Votre pivot monte au poste haut. Où va la balle ?'),
  situation: b('Second quarter, down 5. They just called a zone.', 'Deuxième quart-temps, -5. Ils viennent d’annoncer une zone.'),
  clock: { quarter: 2, game: '3:30', shot: 18, score: [38, 43] },
  user: 'o1',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Lucas Ferreira', number: 4, role: ROLE.you, model: { catchShoot3: 0.35, pullup3: 0.31 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Mohamed Cissé', number: 9, role: ROLE.wingShooter, model: { catchShoot3: 0.38 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Tom Becker', number: 15, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Ali Yilmaz', number: 25, role: ROLE.cornerShooter, model: { catchShoot3: 0.36 } }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Serge Ebanda', number: 13, role: ROLE.post, a: { mid: 76, passing: 70, finishing: 76 } }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Nate Ross', number: 2, role: ROLE.zoneTop, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Pavel Novák', number: 7, role: ROLE.zoneTop, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Corey Mills', number: 23, role: ROLE.zoneWing, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Ivan Kovač', number: 31, role: ROLE.zoneWing, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Moses Achebe', number: 42, role: ROLE.zoneMiddle, guards: 'o5', a: { rimProtect: 86 } }),
  ],
  start: { o5: 'rightBlock' },
  setup: [{ op: 'move', id: 'o5', to: 'highPost', anim: 'run' }],
  first: 'flash',
  decisions: {
    flash: {
      id: 'flash',
      prompt: b('Ebanda flashes to the high post between the two guards. Your read?', 'Ebanda monte au poste haut entre les deux arrières. Votre lecture ?'),
      ball: 'o1',
      offense: { o1: 'top', o2: 'rightWing', o3: 'leftWing', o4: 'rightCorner', o5: 'highPost' },
      defense: {
        d1: { role: 'zone', at: { x: -1.0, z: 7.9 } },
        d2: { role: 'zone', at: { x: 1.7, z: 7.5 } },
        d3: { role: 'zone', at: { x: -3.6, z: 3.4 } },
        d4: { role: 'zone', at: { x: 3.8, z: 3.2 } },
        d5: { role: 'zone', at: { x: 0, z: 3.0 } },
      },
      variation: b('From the high post, the next read is high-low: the back-line wing steps up to the ball and the short corner opens behind him.', 'Depuis le poste haut, la lecture suivante est le high-low : l’ailier arrière monte sur la balle et le short corner s’ouvre derrière lui.'),
      options: [
        { id: 'highpost', label: b('Hit the high post', 'Servir le poste haut'), action: { kind: 'pass', to: 'o5', pass: 'chest', then: 'shoot', next: 'highlow' }, insight: b('The middle of a 2-3 belongs to nobody. Ebanda catches facing the rim with three defenders forced to choose.', 'Le milieu d’une zone 2-3 n’appartient à personne. Ebanda reçoit face au cercle et trois défenseurs doivent choisir.'), concepts: ['2-3-zone', 'high-low-actions'] },
        { id: 'skip', label: b('Skip to the right corner', 'Passe transversale au corner droit'), action: { kind: 'pass', to: 'o4', pass: 'skip', then: 'shoot' }, insight: b('The corner is a good zone target, but this skip goes over the top guard and Kovač is already sliding to it.', 'Le corner est une bonne cible contre la zone, mais cette passe passe au-dessus de l’arrière haut et Kovač glisse déjà dessus.'), concepts: ['skip-passes', '2-3-zone'] },
        { id: 'gap', label: b('Drive the gap', 'Pénétrer dans l’intervalle'), action: { kind: 'drive', side: 'right', to: { x: 0.4, z: 5.4 } }, insight: b('Attacking the gap between the guards pulls two defenders, but the middle is already crowded by your own center.', 'Attaquer l’intervalle entre les arrières attire deux défenseurs, mais votre propre pivot encombre déjà le milieu.'), concepts: ['2-3-zone'] },
        { id: 'three', label: b('Shoot the three', 'Tirer à 3 points'), action: { kind: 'shoot', shot: 'three' }, insight: b('A 35% shooter against a guard one step away. Zones want you to take this shot.', 'Un shooteur à 35 % face à un arrière à un pas. La zone veut que vous preniez ce tir.'), concepts: ['shot-selection'] },
      ],
    },
    highlow: {
      id: 'highlow',
      prompt: b('Ebanda has it at the high post. Achebe steps up from the middle of the zone. Make the next read for him.', 'Ebanda a la balle au poste haut. Achebe monte depuis le milieu de la zone. Faites la lecture suivante pour lui.'),
      ball: 'o5',
      offense: { o1: 'leftSlot', o2: 'rightWing', o3: 'leftWing', o4: 'rightDunker', o5: 'highPost' },
      defense: {
        d1: { role: 'zone', at: { x: -1.4, z: 7.2 } },
        d2: { role: 'zone', at: { x: 3.4, z: 6.8 } },
        d3: { role: 'zone', at: { x: -3.4, z: 3.4 } },
        d4: { role: 'zone', at: { x: 3.9, z: 3.4 } },
        d5: { role: 'zone', at: { x: -0.4, z: 5.2 } },
      },
      options: [
        { id: 'dunker', label: b('High-low to the dunker spot', 'High-low vers le dunker spot'), action: { kind: 'pass', to: 'o4', pass: 'bounce', then: 'finish' }, insight: b('Achebe left the rim to stop you. Yilmaz is behind him with nobody between him and the basket.', 'Achebe a quitté le cercle pour vous arrêter. Yilmaz est derrière lui, personne entre lui et le panier.'), concepts: ['high-low-actions', '2-3-zone'] },
        { id: 'elbow', label: b('Face up and shoot', 'Se retourner et tirer'), action: { kind: 'shoot', shot: 'mid' }, insight: b('Achebe is in your face. The jumper is fine; the man he left is better.', 'Achebe est sur vous. Le tir est correct ; le joueur qu’il a lâché est meilleur.'), concepts: ['shot-selection'] },
        { id: 'wing', label: b('Kick to the right wing', 'Ressortir sur l’aile droite'), action: { kind: 'pass', to: 'o2', pass: 'chest', then: 'shoot' }, insight: b('Novák slid out to the wing. The zone recovers every time the ball goes back out.', 'Novák a glissé vers l’aile. La zone se replace chaque fois que la balle ressort.'), concepts: ['ball-movement'] },
      ],
    },
  },
  concepts: ['2-3-zone', 'high-low-actions', 'ball-movement'],
};

/* ------------------------------------------------------------------ */
/* O-6  Three-on-two in transition                                     */
/* ------------------------------------------------------------------ */
export const threeOnTwo: Scenario = {
  id: 'three-on-two',
  mode: 'offense',
  tier: 1,
  title: b('Run the three-on-two', 'Jouer le trois contre deux'),
  summary: b('You push a defensive rebound. Two wings are running the lanes against two retreating defenders.', 'Vous poussez après un rebond défensif. Deux ailiers courent dans les couloirs contre deux défenseurs en repli.'),
  situation: b('Fourth quarter, down 4. Long rebound.', 'Quatrième quart-temps, -4. Long rebond.'),
  clock: { quarter: 4, game: '4:44', shot: 21, score: [80, 84] },
  user: 'o1',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Tobi Adewale', number: 11, role: ROLE.you, a: { passing: 84, handle: 84 }, model: { pullup3: 0.33 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Gaël Mercier', number: 22, role: ROLE.slasher, a: { finishing: 80 }, model: { catchShoot3: 0.34 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Ruben Smit', number: 8, role: ROLE.wingShooter, a: { finishing: 74 }, model: { catchShoot3: 0.39 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Henri Dubois', number: 34, role: ROLE.roller }),
    P({ id: 'o5', team: 'O', pos: 'C', name: 'Isaiah Grant', number: 55, role: ROLE.roller }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Luca Romano', number: 3, role: ROLE.onball, guards: 'o1' }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Brandon Fox', number: 13, role: ROLE.rim, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Kevin Oduya', number: 6, role: ROLE.wingD, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Jan Kowalski', number: 30, role: ROLE.wingD, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Ayo Balogun', number: 50, role: ROLE.rim, guards: 'o5' }),
  ],
  start: { o1: { x: 0, z: 13.2 }, o2: { x: 5.2, z: 12.8 }, o3: { x: -5.2, z: 12.6 }, d1: { x: 0, z: 9.0 }, d2: { x: 0.4, z: 4.0 }, d3: { x: -4, z: 14 }, o4: { x: -1, z: 14 }, o5: { x: 1.5, z: 14 }, d4: { x: -1.6, z: 14 }, d5: { x: 2.2, z: 14 } },
  setup: [{ op: 'together', ops: [{ op: 'dribble', id: 'o1', to: { x: 0, z: 9.4 } }, { op: 'move', id: 'o2', to: { x: 5.0, z: 7.6 }, anim: 'run' }, { op: 'move', id: 'o3', to: { x: -5.0, z: 7.6 }, anim: 'run' }] }],
  first: 'push',
  decisions: {
    push: {
      id: 'push',
      prompt: b('The top defender is stepping up to you. The back defender has the rim. Your read?', 'Le défenseur du haut monte sur vous. Celui de derrière protège le cercle. Votre lecture ?'),
      ball: 'o1',
      offense: { o1: { x: 0, z: 8.8 }, o2: 'rightWing', o3: 'leftWing', o4: { x: -1.0, z: 12.8 }, o5: { x: 1.4, z: 13.2 } },
      defense: {
        d1: { role: 'onball', at: { x: 0.3, z: 7.6 } },
        d2: { role: 'rim', at: { x: 1.2, z: 3.4 } },
        d3: { role: 'help', at: { x: -3.4, z: 11.0 } },
        d4: { role: 'help', at: { x: -1.4, z: 12.0 } },
        d5: { role: 'help', at: { x: 2.0, z: 12.4 } },
      },
      options: [
        { id: 'left', label: b('Hit the left wing', 'Servir l’aile gauche'), action: { kind: 'pass', to: 'o3', pass: 'chest', then: 'shoot' }, insight: b('The back defender is shaded right, toward Mercier. Smit is a 39% shooter with nobody within five metres.', 'Le défenseur arrière est décalé à droite, vers Mercier. Smit tire à 39 % et personne n’est à moins de cinq mètres.'), concepts: ['transition-offense', 'numerical-advantages'] },
        { id: 'right', label: b('Hit the right wing', 'Servir l’aile droite'), action: { kind: 'pass', to: 'o2', pass: 'chest', then: 'attack' }, insight: b('Fox is shading Mercier’s side. The pass is fine; the advantage is on the other side.', 'Fox est décalé côté Mercier. La passe est correcte ; l’avantage est de l’autre côté.'), concepts: ['transition-offense'] },
        { id: 'pullup', label: b('Pull up from three', 'Tirer à 3 points après dribble'), action: { kind: 'shoot', shot: 'pullup3' }, insight: b('A 33% pull-up when you have a numbers advantage throws the advantage away.', 'Un tir après dribble à 33 % en surnombre gâche le surnombre.'), concepts: ['shot-selection'] },
        { id: 'attack', label: b('Attack the top defender', 'Attaquer le défenseur du haut'), action: { kind: 'drive', side: 'left', to: { x: -0.6, z: 4.6 } }, insight: b('Driving into two defenders turns a three-on-two into a one-on-two.', 'Pénétrer sur deux défenseurs transforme un trois contre deux en un contre deux.'), concepts: ['transition-offense'] },
      ],
    },
  },
  concepts: ['transition-offense', 'transition-basketball', 'numerical-advantages'],
};

/* ------------------------------------------------------------------ */
/* O-7  Exploit the switch                                             */
/* ------------------------------------------------------------------ */
export const exploitTheSwitch: Scenario = {
  id: 'exploit-the-switch',
  mode: 'offense',
  tier: 4,
  title: b('Exploit the switch', 'Exploiter le changement'),
  summary: b('They switched the pick-and-roll. A 185 cm guard is now on your center, and their center is on you.', 'Ils ont changé sur le pick-and-roll. Un meneur d’1,85 m défend sur votre pivot, et leur pivot défend sur vous.'),
  situation: b('Fourth quarter, down 1, 1:20 left.', 'Quatrième quart-temps, -1, 1:20 à jouer.'),
  clock: { quarter: 4, game: '1:20', shot: 15, score: [92, 93] },
  user: 'o1',
  players: [
    P({ id: 'o1', team: 'O', pos: 'PG', name: 'Elias Hoffmann', number: 3, role: ROLE.you, a: { handle: 82, passing: 82 }, model: { pullup3: 0.34 } }),
    P({ id: 'o2', team: 'O', pos: 'SG', name: 'Amine Rahmani', number: 10, role: ROLE.wingShooter, model: { catchShoot3: 0.37 } }),
    P({ id: 'o3', team: 'O', pos: 'SF', name: 'Will Harper', number: 21, role: ROLE.cornerShooter, model: { catchShoot3: 0.36 } }),
    P({ id: 'o4', team: 'O', pos: 'PF', name: 'Ousmane Ba', number: 4, role: ROLE.cornerShooter, model: { catchShoot3: 0.34 } }),
    P({
      id: 'o5', team: 'O', pos: 'C', name: 'Nikola Vuković', number: 15, role: ROLE.post, heightCm: 215, a: { finishing: 86 }, model: { postPPP: 1.12 },
      tendencies: [b('1.12 points per post-up against guards', '1,12 point par poste bas contre des arrières')],
    }),
    P({ id: 'd1', team: 'D', pos: 'PG', name: 'Chris Lowry', number: 1, role: ROLE.onball, guards: 'o5', heightCm: 185 }),
    P({ id: 'd2', team: 'D', pos: 'SG', name: 'Matteo Russo', number: 5, role: ROLE.wingD, guards: 'o2' }),
    P({ id: 'd3', team: 'D', pos: 'SF', name: 'Jérôme Paris', number: 24, role: ROLE.stunt, guards: 'o3' }),
    P({ id: 'd4', team: 'D', pos: 'PF', name: 'Kirill Volkov', number: 33, role: ROLE.low, guards: 'o4' }),
    P({ id: 'd5', team: 'D', pos: 'C', name: 'Big Ben Ade', number: 0, role: ROLE.onball, guards: 'o1', a: { perimeterD: 66, speed: 64 }, strengths: [b('Mobile big, comfortable on switches', 'Pivot mobile, à l’aise sur les changements')] }),
  ],
  start: { o5: { x: 1.0, z: 8.4 }, d1: { x: 0.4, z: 8.0 }, d5: { x: 1.6, z: 7.6 } },
  setup: [{ op: 'together', ops: [{ op: 'move', id: 'o5', to: 'rightBlock', anim: 'run' }, { op: 'move', id: 'd1', to: { x: 2.3, z: 1.9 }, anim: 'run' }] }],
  first: 'switch',
  decisions: {
    switch: {
      id: 'switch',
      prompt: b('Vuković is sealing a 185 cm guard on the block. Your move?', 'Vuković scelle un meneur d’1,85 m au poste bas. Votre choix ?'),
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
        { id: 'post', label: b('Feed the post', 'Servir le poste bas'), action: { kind: 'pass', to: 'o5', pass: 'bounce', then: 'post' }, insight: b('A 30 cm size gap on the block, 1.12 points per post-up. Throw it to the side he is sealing.', 'Un écart de 30 cm au poste bas, 1,12 point par possession. Passez du côté où il scelle.'), concepts: ['mismatch-exploitation', 'post-ups'] },
        { id: 'iso', label: b('Isolate on their center', 'Isoler leur pivot'), action: { kind: 'drive', side: 'left', to: 'rightLane' }, insight: b('Ade is a mobile big who is comfortable on switches. It is the mismatch they chose to give you.', 'Ade est un pivot mobile, à l’aise sur les changements. C’est le mismatch qu’ils ont choisi de vous donner.'), concepts: ['isolation', 'mismatches'] },
        { id: 'three', label: b('Pull-up three over him', 'Tir à 3 points après dribble sur lui'), action: { kind: 'shoot', shot: 'pullup3' }, insight: b('A 34% pull-up three ignores the best advantage on the floor.', 'Un 3 points à 34 % après dribble ignore le meilleur avantage du terrain.'), concepts: ['shot-selection'] },
        { id: 'swing', label: b('Swing and re-enter', 'Renverser et rentrer plus tard'), action: { kind: 'pass', to: 'o2', pass: 'skip', then: 'shoot' }, insight: b('Swinging gives the defense time to send help or front the post.', 'Renverser donne à la défense le temps d’envoyer de l’aide ou de passer devant au poste.'), concepts: ['ball-movement'] },
      ],
    },
  },
  concepts: ['mismatch-exploitation', 'mismatches', 'switching', 'post-ups'],
};
