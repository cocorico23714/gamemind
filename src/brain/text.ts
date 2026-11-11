/**
 * Explanations for the brain's concepts: what the tapped player is doing and why.
 * {vars} are filled in by explain().
 */
import type { Bi } from '@/engine/types';

type T = Bi & { title: Bi };
const t = (titleEn: string, titleFr: string, en: string, fr: string): T => ({ title: { en: titleEn, fr: titleFr }, en, fr });

export const BRAIN_TEXT: Record<string, T> = {
  // ---------- pick-and-roll: offense ----------
  'pnr-wait': t('Wait for the screen', 'Attendre l’écran', 'Holds the ball above the arc and waits: leaving before {screener} is set wastes the screen.', 'Garde le ballon au-delà de l’arc et attend : partir avant que {screener} soit en place gâche l’écran.'),
  'pnr-setup-man': t('Set up the defender', 'Préparer le défenseur', 'Takes a step away from the screen so his man follows him, then comes back: the defender ends up on {screener}’s chest.', 'Fait un pas à l’opposé de l’écran pour que son défenseur le suive, puis revient : le défenseur finit dans le torse de {screener}.'),
  'pnr-screen': t('Set the screen', 'Poser l’écran', 'Sprints in, then stops still and wide on the defender’s hip so {for} can come off it. A moving screen is a foul.', 'Arrive vite, puis s’immobilise, appuis larges, sur la hanche du défenseur pour que {for} l’utilise. Un écran en mouvement est une faute.'),
  'pnr-use': t('Use the screen', 'Utiliser l’écran', 'Comes off {screener} shoulder to shoulder: so close that his defender cannot slip between them.', 'Sort de l’écran de {screener} épaule contre épaule : si près que son défenseur ne peut pas passer entre eux.'),
  'pnr-iced': t('Iced', 'ICE subi', 'His man jumped the screen side, so he goes the other way, toward the sideline, where the big is waiting.', 'Son défenseur s’est placé côté écran : il part de l’autre côté, vers la ligne de touche, où l’intérieur l’attend.'),
  'pnr-downhill': t('Get downhill', 'Attaquer le cercle', 'Two hard dribbles toward the elbow: now two defenders must decide who stops him and who stays with {screener}.', 'Deux dribbles appuyés vers le coude : deux défenseurs doivent décider qui le stoppe et qui reste avec {screener}.'),
  'pnr-retreat': t('Retreat dribble', 'Dribble de recul', 'Two defenders came at him: he backs out to see over the trap and find the open man.', 'Deux défenseurs arrivent : il recule pour voir par-dessus la prise à deux et trouver le joueur libre.'),
  'pnr-read': t('Read the coverage', 'Lire la couverture', 'Reads the big and the low man before choosing: shot, drive or pass to {screener}.', 'Lit l’intérieur et le dernier défenseur avant de choisir : tir, pénétration ou passe à {screener}.'),
  'pnr-roll': t('Roll', 'Rouler', 'Opens his hips to the ball and sprints to the rim, staying in the passing window of {handler}.', 'Ouvre les hanches vers le ballon et file au cercle, en restant dans l’angle de passe de {handler}.'),
  'pnr-slip': t('Slip', 'Slip', 'Leaves before contact: the defense was getting ready for the screen, so the rim is open now.', 'Part avant le contact : la défense se préparait pour l’écran, le cercle est donc libre.'),
  'pnr-pop': t('Pop', 'S’écarter', 'Instead of rolling, steps back behind the arc: a shooter the big cannot guard while he stops {handler}.', 'Au lieu de rouler, recule derrière l’arc : un tireur que l’intérieur ne peut pas défendre pendant qu’il stoppe {handler}.'),
  'pnr-short-roll': t('Short roll', 'Short roll', 'Two defenders are on the ball: he goes to the free-throw line to catch behind the trap and play 4 against 3.', 'Deux défenseurs sont sur le ballon : il va à la ligne des lancers pour recevoir derrière la prise et jouer à 4 contre 3.'),
  'pnr-seal': t('Seal the mismatch', 'Sceller le mismatch', 'A smaller defender, {man}, is on him: he pins him on his back near the rim and calls for the ball.', 'Un défenseur plus petit, {man}, est sur lui : il le bloque dans son dos près du cercle et réclame le ballon.'),
  'pnr-seal-dive': t('Dive', 'Plonger', 'Dives toward the rim to get a smaller defender on his back.', 'Plonge vers le cercle pour prendre un défenseur plus petit dans son dos.'),
  'pnr-strong-corner': t('Strong-side corner', 'Corner côté fort', 'Stays in the corner and does not move early: if his defender helps on the roll, he is the open shot.', 'Reste dans le corner sans bouger trop tôt : si son défenseur aide sur le rouleur, c’est lui le tir ouvert.'),
  'pnr-weak-corner': t('Weak-side corner', 'Corner côté faible', 'Fills the weak corner: the low man who tags the roller has to leave him.', 'Occupe le corner faible : le dernier défenseur qui touche le rouleur doit le laisser.'),
  'pnr-weak-45': t('Weak-side 45', '45° côté faible', 'Sits at the weak wing at 45 degrees, in the handler’s line of sight, ready for the swing or the skip.', 'Se place à l’aile faible à 45°, dans le champ de vision du porteur, prêt pour la circulation ou la passe croisée.'),
  'pnr-empty-side': t('Empty the side', 'Vider le côté', 'Clears the strong side so the pick-and-roll has no helper there: two against two.', 'Vide le côté fort pour qu’aucun défenseur n’aide sur le pick-and-roll : deux contre deux.'),
  'pnr-dunker': t('Dunker spot', 'Position dunker', 'Waits at the weak-side dunker spot: if his man helps on {handler}, it is a dump-off and a dunk.', 'Attend au poste dunker côté faible : si son défenseur aide sur {handler}, c’est une passe courte et un dunk.'),
  // ---------- pick-and-roll: defense ----------
  'pnr-ice-jump': t('ICE: take the screen away', 'ICE : refuser l’écran', 'Jumps to the screen side of {man} so he cannot use it: he must go toward the sideline.', 'Se place côté écran de {man} pour qu’il ne puisse pas l’utiliser : il doit partir vers la ligne de touche.'),
  'pnr-sd-drop': t('Drop', 'Drop', 'Sits back between the ball and the rim: gives up the pull-up, protects the rim and the roll of {man}.', 'Reste en retrait entre le ballon et le cercle : concède le tir arrêté, protège le cercle et le rouleur {man}.'),
  'pnr-sd-level': t('Up to the level', 'Au niveau de l’écran', 'Comes up to the level of the screen, on {man}’s hip, ready to hedge, trap or switch.', 'Monte au niveau de l’écran, sur la hanche de {man}, prêt à sortir, piéger ou changer.'),
  'pnr-sd-ice': t('ICE: wait low', 'ICE : attendre en bas', 'Waits low on the side the ball is being sent to, to stop the drive along the baseline.', 'Attend en bas du côté où le ballon est envoyé, pour stopper la pénétration le long de la ligne de fond.'),
  'pnr-over': t('Over the screen', 'Par-dessus l’écran', 'Fights over the top, hip to hip with {man}, and contests from behind while the big holds him.', 'Passe par-dessus l’écran, hanche contre hanche avec {man}, et conteste par derrière pendant que l’intérieur le retient.'),
  'pnr-under': t('Under the screen', 'Sous l’écran', '{man} is not a shooter: goes under the screen and meets him on the other side.', '{man} n’est pas un tireur : passe sous l’écran et le retrouve de l’autre côté.'),
  'pnr-stuck': t('Stuck on the screen', 'Bloqué sur l’écran', 'Caught on {screener}’s body: he cannot follow the ball, someone else must stop it.', 'Pris dans le corps de {screener} : il ne peut pas suivre le ballon, quelqu’un d’autre doit le stopper.'),
  'pnr-sd-stop-ball': t('Stop the ball', 'Stopper le ballon', 'The guard is stuck: he has to step up and stop {man} himself, even if it leaves the roller.', 'L’arrière est bloqué : il doit monter et stopper {man} lui-même, même s’il lâche le rouleur.'),
  'pnr-hedge': t('Hedge', 'Hedge', 'Jumps out flat above the screen so {man} has to go wide, buying time for the guard to get back. Then he recovers.', 'Sort à plat au-dessus de l’écran pour que {man} écarte sa course, le temps que l’arrière revienne. Puis il récupère.'),
  'pnr-blitz': t('Blitz', 'Prise à deux', 'Traps {man} with his teammate: the ball must come out, and the rest of the defense rotates behind.', 'Piège {man} avec son coéquipier : le ballon doit sortir, et le reste de la défense tourne derrière.'),
  'pnr-switch-ball': t('Switch onto the ball', 'Changer sur le porteur', 'Takes {man} after the switch: stays in front of him with a step of cushion.', 'Prend {man} après le changement : reste devant lui avec un pas de marge.'),
  'pnr-switch-stay': t('Switch onto the screener', 'Changer sur le poseur', 'After the switch he takes {man}: gets in front of his roll to the rim.', 'Après le changement, il prend {man} : se place devant sa course vers le cercle.'),
  'pnr-late-switch': t('Late switch', 'Changement tardif', 'Got stuck, so he ends up on {man}, a much bigger player: a mismatch the offense will attack.', 'Resté bloqué, il se retrouve sur {man}, bien plus grand : un mismatch que l’attaque va exploiter.'),
  'pnr-tag': t('Tag the roller', 'Toucher le rouleur', 'The low man steps into the lane to bump {man} on his roll, then gets back to his shooter.', 'Le dernier défenseur entre dans la raquette pour freiner {man} dans sa course, puis revient sur son tireur.'),
  'pnr-split': t('Split the two', 'Entre les deux', 'The low man left to tag: he sits between {a} and {b} to guard two shooters at once until help comes back.', 'Le dernier défenseur est parti aider : il se place entre {a} et {b} pour surveiller deux tireurs jusqu’au retour de l’aide.'),
  'pnr-nail-stunt': t('Nail stunt', 'Feinte d’aide au nail', 'Steps toward {man} from the free-throw line to slow the middle drive, without leaving his man for good.', 'Fait un pas vers {man} depuis la ligne des lancers pour freiner la pénétration au milieu, sans lâcher son joueur.'),
  'pnr-recover-roller': t('Back to the roller', 'Retour sur le rouleur', 'The guard is back in front of the ball: he returns to {man} before he catches near the rim.', 'L’arrière est revenu devant le ballon : il retourne sur {man} avant qu’il reçoive près du cercle.'),
  // ---------- reads ----------
  'read-catch': t('Read on the catch', 'Lecture à la réception', 'Just caught it: looks at his defender, the help and the open men before deciding.', 'Vient de recevoir : regarde son défenseur, l’aide et les joueurs libres avant de décider.'),
};
