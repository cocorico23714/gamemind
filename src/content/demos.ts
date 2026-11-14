/**
 * 3D demonstrations of concepts, played by the 5-on-5 engine.
 *
 * A recipe is a simulator setup (system, first action, defense, how the possession starts)
 * plus one sentence telling the learner what to watch. `need` lists engine events that
 * must appear in the possession: the player tries several possessions and keeps one where
 * the concept really happens.
 */
import type { Bi } from '@/engine/types';
import type { DefSystem, OffAction, OffSystem, StartKind } from '@/sim/core';

export interface Demo {
  offense: OffSystem;
  action: OffAction;
  defense: DefSystem;
  start: StartKind;
  driveTo?: 'baseline' | 'middle';
  need?: string[];
  watch: Bi;
}

const R = (offense: OffSystem, action: OffAction, defense: DefSystem, start: StartKind, en: string, fr: string, need?: string[], driveTo?: 'baseline' | 'middle'): Demo => ({ offense, action, defense, start, need, driveTo, watch: { en, fr } });

const RECIPES = {
  pnrDrop: R('5out', 'highPnR', 'drop', 'set', 'Red runs a high pick-and-roll. Blue’s big sits back in the paint while the guard chases over the screen.', 'Les Rouges jouent un pick-and-roll axial. L’intérieur bleu reste dans la raquette pendant que l’arrière passe par-dessus l’écran.', ['pnr-sd-drop']),
  pnrHedge: R('5out', 'highPnR', 'hedge', 'set', 'Blue’s big jumps out above the screen, then runs back. Meanwhile the low man steps in to tag the roller.', 'L’intérieur bleu sort au-dessus de l’écran, puis revient. Pendant ce temps, le dernier défenseur vient toucher le rouleur.', ['pnr-hedge']),
  pnrTag: R('5out', 'highPnR', 'hedge', 'set', 'Watch the weak-side corner defender: he leaves his man to bump the roller in the lane, then goes back.', 'Regardez le défenseur du corner faible : il quitte son joueur pour freiner le rouleur dans la raquette, puis repart.', ['pnr-tag']),
  pnrBlitz: R('5out', 'highPnR', 'blitz', 'set', 'Two blue defenders trap the ball handler. The screener stops at the free-throw line: the short roll, 4 against 3.', 'Deux défenseurs bleus piègent le porteur. Le poseur s’arrête à la ligne des lancers : le short roll, 4 contre 3.', ['pnr-blitz']),
  pnrSwitch: R('5out', 'highPnR', 'switch', 'set', 'Blue switches the screen: the big takes the guard and the guard takes the big. Look for the mismatch.', 'Les Bleus changent sur l’écran : l’intérieur prend l’arrière et l’arrière prend l’intérieur. Cherchez le mismatch.', ['switch']),
  pnrLate: R('5out', 'highPnR', 'drop', 'set', 'The blue guard gets stuck on the screen. The big must stop the ball, and the guard ends up on the rolling big.', 'L’arrière bleu reste bloqué sur l’écran. L’intérieur doit stopper le ballon, et l’arrière se retrouve sur l’intérieur qui roule.', ['pnr-late-switch']),
  pnrIce: R('5out', 'sidePnR', 'ice', 'set', 'Side pick-and-roll. The blue guard jumps to the screen side and pushes the ball toward the sideline: the screen is never used.', 'Pick-and-roll latéral. L’arrière bleu se place côté écran et pousse le ballon vers la touche : l’écran n’est jamais utilisé.', ['pnr-ice-jump']),
  pnrSide: R('5out', 'sidePnR', 'drop', 'set', 'A pick-and-roll on the wing. Watch where the three other red players stand on the weak side.', 'Un pick-and-roll sur l’aile. Regardez où se placent les trois autres Rouges côté faible.'),
  pnrEmpty: R('5out', 'emptyPnR', 'drop', 'set', 'Side pick-and-roll with the strong-side corner empty: nobody can help from there.', 'Pick-and-roll latéral avec le corner côté fort vide : personne ne peut aider de là.', ['pnr-empty-side']),
  pnrPop: R('5out', 'pop', 'drop', 'set', 'After the screen the big steps back behind the arc instead of rolling.', 'Après l’écran, l’intérieur recule derrière l’arc au lieu de rouler.', ['pnr-pop']),
  pnrSlip: R('5out', 'slip', 'hedge', 'set', 'The screener leaves for the rim before making contact, while the defense gets ready for the screen.', 'Le poseur part vers le cercle avant le contact, pendant que la défense se prépare à l’écran.', ['pnr-slip']),
  spain: R('5out', 'spain', 'drop', 'set', 'Pick-and-roll with a third player who screens the big’s defender from behind.', 'Pick-and-roll avec un troisième joueur qui écrante dans le dos le défenseur de l’intérieur.'),
  dho: R('5out', 'dho', 'man', 'set', 'The big dribbles toward a teammate and hands him the ball: his body is the screen.', 'L’intérieur dribble vers un coéquipier et lui remet le ballon : son corps fait écran.'),
  pindown: R('5out', 'pindown', 'man', 'set', 'A screen set toward the baseline frees a shooter coming up to the wing.', 'Un écran posé vers la ligne de fond libère un tireur qui remonte vers l’aile.'),
  flare: R('5out', 'flare', 'man', 'set', 'A screen set for a shooter moving away from the ball.', 'Un écran posé pour un tireur qui s’éloigne du ballon.'),
  stagger: R('5out', 'stagger', 'man', 'set', 'Two screens in a row for the same shooter.', 'Deux écrans de suite pour le même tireur.'),
  staggerSwitch: R('5out', 'stagger', 'switch', 'set', 'Blue switches every screen: watch the defenders trade players without leaving a gap.', 'Les Bleus changent sur chaque écran : regardez les défenseurs échanger sans laisser d’espace.'),
  backscreen: R('5out', 'backscreen', 'man', 'set', 'A screen set behind a defender frees a cutter going to the rim.', 'Un écran posé dans le dos d’un défenseur libère un coupeur vers le cercle.'),
  giveGo: R('5out', 'giveGo', 'man', 'set', 'Pass, then cut straight to the rim for the return pass.', 'Passe, puis coupe directe au cercle pour la passe en retour.'),
  iso: R('5out', 'iso', 'man', 'set', 'One against one. Four teammates spread out; the defender must contain alone, with help ready behind.', 'Un contre un. Quatre coéquipiers s’écartent ; le défenseur doit contenir seul, avec l’aide prête derrière.'),
  post: R('4out1in', 'post', 'man', 'set', 'The big seals his defender on the block, the ball goes in, and he backs down to feel where the defender leans.', 'L’intérieur scelle son défenseur au bloc, le ballon entre, et il recule pour sentir où le défenseur s’appuie.', ['post-seal', 'post-backdown']),
  cornerDrive: R('5out', 'cornerDrive', 'man', 'set', 'A drive from the corner along the baseline. The low man comes to help and the next defender rotates behind him.', 'Une pénétration du corner le long de la ligne de fond. Le dernier défenseur vient aider et le suivant tourne derrière lui.', ['help'], 'baseline'),
  wingDrive: R('5out', 'wingDrive', 'man', 'set', 'A drive from the wing. Help comes, the ball goes out to a shooter, and a defender runs at him.', 'Une pénétration depuis l’aile. L’aide arrive, le ballon ressort vers un tireur et un défenseur court vers lui.', ['help']),
  topDrive: R('5out', 'topDrive', 'man', 'set', 'A drive down the middle. The defender at the nail steps in; the wings slide to the corners.', 'Une pénétration dans l’axe. Le défenseur au nail intervient ; les ailiers glissent vers les corners.'),
  baselineDrive: R('5out', 'baselineDrive', 'man', 'set', 'A baseline drive. Watch the weak side: the lowest defender leaves his man to protect the rim.', 'Une pénétration ligne de fond. Regardez le côté faible : le défenseur le plus bas quitte son joueur pour protéger le cercle.', ['help'], 'baseline'),
  fiveOut: R('5out', 'auto', 'man', 'set', 'Five players outside the arc, the paint empty. Each defender guards one player.', 'Cinq joueurs derrière l’arc, la raquette vide. Chaque défenseur garde un joueur.'),
  fourOut: R('4out1in', 'auto', 'man', 'set', 'Four players outside and one big near the basket.', 'Quatre joueurs à l’extérieur et un intérieur près du panier.'),
  threeOut: R('3out2in', 'auto', 'man', 'set', 'Three players outside and two bigs inside.', 'Trois joueurs à l’extérieur et deux intérieurs.'),
  horns: R('horns', 'highPnR', 'drop', 'set', 'Horns: the ball at the top, a big at each elbow, a shooter in each corner.', 'Horns : le ballon en tête, un intérieur à chaque coude, un tireur dans chaque corner.'),
  motion: R('motion', 'auto', 'man', 'set', 'No fixed play: players pass, cut and fill the empty spots.', 'Pas de système figé : les joueurs passent, coupent et occupent les places libres.'),
  deny: R('5out', 'auto', 'pressure', 'set', 'Blue stands in the passing lanes. Watch for a cut behind a defender who overplays.', 'Les Bleus se placent sur les lignes de passe. Guettez une coupe dans le dos d’un défenseur trop avancé.'),
  zone23: R('motion', 'auto', 'zone23', 'set', '2-3 zone: two blue defenders up top, three along the baseline. They guard areas, not players.', 'Zone 2-3 : deux défenseurs bleus en haut, trois le long de la ligne de fond. Ils gardent des zones, pas des joueurs.'),
  zone32: R('motion', 'auto', 'zone32', 'set', '3-2 zone: three defenders across the top to cover the shooters, two near the basket.', 'Zone 3-2 : trois défenseurs en haut pour couvrir les tireurs, deux près du panier.'),
  zone131: R('motion', 'auto', 'zone131', 'set', '1-3-1 zone: one up top, three across the middle, one on the baseline.', 'Zone 1-3-1 : un en haut, trois au milieu, un sur la ligne de fond.'),
  zone122: R('motion', 'auto', 'zone122', 'set', '1-2-2 zone: one on the ball, two on the wings, two at the blocks.', 'Zone 1-2-2 : un sur le ballon, deux sur les ailes, deux aux blocs.'),
  press: R('5out', 'auto', 'press', 'madeBasket', 'After a basket, Blue defends the whole court. Red has eight seconds to cross half court.', 'Après un panier, les Bleus défendent tout le terrain. Les Rouges ont huit secondes pour passer le milieu.'),
  halfPress: R('5out', 'auto', 'pressure', 'set', 'Blue pressures every pass in the half court.', 'Les Bleus mettent la pression sur chaque passe en demi-terrain.'),
  lanes: R('5out', 'auto', 'man', 'defRebound', 'Red rebounds and runs. Ball in the middle, a wing wide on each side to the corners, a big to the rim, the last player trailing.', 'Les Rouges prennent le rebond et courent. Ballon dans l’axe, un ailier large de chaque côté jusqu’aux corners, un intérieur au cercle, le dernier en trailer.'),
  outlet: R('5out', 'auto', 'man', 'defRebound', 'The rebounder turns and throws the first pass to a guard: the break starts there.', 'Le rebondeur pivote et donne la première passe à un arrière : la contre-attaque part de là.'),
  getBack: R('5out', 'auto', 'man', 'defRebound', 'Watch Blue: first protect the rim, then stop the ball, then everyone finds a player.', 'Regardez les Bleus : d’abord protéger le cercle, puis stopper le ballon, puis chacun trouve un joueur.'),
  steal: R('5out', 'auto', 'man', 'steal', 'A steal: Red attacks with more players than Blue has back.', 'Une interception : les Rouges attaquent en supériorité numérique.'),
  glass: R('4out1in', 'auto', 'man', 'set', 'When the shot goes up, watch each blue defender find his man and box him out.', 'Quand le tir part, regardez chaque défenseur bleu trouver son joueur et l’écarter du rebond.'),
  layup: R('5out', 'wingDrive', 'man', 'set', 'The drive ends with a layup: two steps, take-off on one leg, the ball off the glass.', 'La pénétration se termine par un lay-up : deux appuis, impulsion sur une jambe, le ballon avec la planche.', ['finish-layup']),
  reverse: R('5out', 'cornerDrive', 'drop', 'set', 'A baseline drive with a defender on his hip: he goes under the rim and finishes on the other side.', 'Une pénétration ligne de fond avec un défenseur sur la hanche : il passe sous le cercle et finit de l’autre côté.', ['finish-reverse'], 'baseline'),
  euro: R('4out1in', 'sidePnR', 'drop', 'set', 'A defender stands in his path. Watch the two long steps, one each way, around him.', 'Un défenseur est sur sa route. Regardez les deux grands appuis, un de chaque côté, pour le contourner.', ['finish-euro']),
  floater: R('4out1in', 'baselineDrive', 'drop', 'set', 'A big waits near the rim, so he releases a soft, high shot early, over him.', 'Un intérieur attend près du cercle : il lâche tôt un tir doux et haut, par-dessus lui.', ['finish-floater'], 'baseline'),
  dunk: R('4out1in', 'cornerDrive', 'man', 'set', 'The lane is clear: he rises off two feet and puts the ball through the rim.', 'Le couloir est libre : il s’élève à deux pieds et met le ballon dans le cercle.', ['finish-dunk'], 'baseline'),
  oop: R('5out', 'pop', 'blitz', 'set', 'Two defenders go to the ball. A lob goes over the defense to a teammate at the rim, who finishes in the air.', 'Deux défenseurs montent sur le ballon. Un lob passe au-dessus de la défense vers un coéquipier au cercle, qui conclut en l’air.', ['finish-alleyoop']),
  stepback: R('4out1in', 'highPnR', 'blitz', 'set', 'Guarded closely off the dribble: he pushes off, hops back and shoots with the space he created.', 'Défendu de près sur le dribble : il pousse, recule d’un appui et tire avec l’espace créé.', ['finish-stepback']),
  cross: R('5out', 'wingDrive', 'man', 'set', 'The drive starts with a crossover: the ball snaps from one hand to the other and he goes.', 'La pénétration démarre par un crossover : le ballon change de main d’un coup et il part.', ['crossover']),
  spin: R('4out1in', 'iso', 'man', 'set', 'A defender cuts him off with his chest: he turns his back and spins around the contact.', 'Un défenseur lui coupe la route avec le torse : il tourne le dos et pivote autour du contact.', ['spin']),
  hesi: R('5out', 'topDrive', 'man', 'set', 'He slows as if he were stopping; when the defender stands up, he bursts past him.', 'Il ralentit comme pour s’arrêter ; quand le défenseur se redresse, il accélère et passe.', ['hesitation']),
  sizeUp: R('5out', 'wingDrive', 'man', 'set', 'Before he attacks, the ball handler sizes up his defender: between the legs, behind the back, then the first step.', 'Avant d’attaquer, le porteur jauge son défenseur : entre les jambes, dans le dos, puis le premier pas.'),
  putback: R('5out', 'cornerDrive', 'drop', 'set', 'A miss, an offensive rebound with nobody boxing him out, and straight back up.', 'Un tir raté, un rebond offensif sans défenseur au contact, et il remonte aussitôt.', ['finish-putback'], 'middle'),
  curl: R('5out', 'pindown', 'man', 'set', 'The defender chases the shooter over the screen, so the shooter turns tight around it and curls to the rim. The screener steps out.', 'Le défenseur poursuit le tireur par-dessus l’écran : le tireur tourne serré autour et part en courbe vers le cercle. Le poseur s’écarte.', ['os-curl']),
  fade: R('5out', 'pindown', 'man', 'set', 'The defender goes under the screen to meet the shooter, so the shooter stops and slides away to the corner.', 'Le défenseur passe sous l’écran pour retrouver le tireur : le tireur s’arrête et s’écarte vers le corner.', ['os-fade']),
  trail: R('5out', 'pindown', 'man', 'set', 'Watch the shooter’s defender: he stays on his hip and follows him over the screen.', 'Regardez le défenseur du tireur : il reste sur sa hanche et le suit par-dessus l’écran.', ['os-trail']),
  under: R('5out', 'stagger', 'man', 'set', 'Watch the cutter’s defender take the short way under the screen to meet him on the other side.', 'Regardez le défenseur du coupeur prendre le chemin court sous l’écran pour le retrouver de l’autre côté.', ['os-gap']),
  topLock: R('5out', 'pindown', 'pressure', 'set', 'The defender stands on the high side to stop the shooter from using the screen. The shooter cuts behind him: back door.', 'Le défenseur se place côté haut pour empêcher le tireur d’utiliser l’écran. Le tireur coupe dans son dos : backdoor.', ['os-toplock', 'os-backdoor']),
  bump: R('5out', 'stagger', 'man', 'set', 'As the shooter curls, the screener’s defender steps into his path for a moment, then goes back to his own man.', 'Quand le tireur part en courbe, le défenseur du poseur se met un instant sur sa route, puis revient sur son joueur.', ['os-bump-curl']),
  vcut: R('5out', 'pindown', 'man', 'set', 'Before the screen, the shooter first walks his defender toward the baseline, then changes direction and comes off the screen.', 'Avant l’écran, le tireur emmène d’abord son défenseur vers la ligne de fond, puis change de direction et sort de l’écran.', ['os-setup-cut', 'os-run']),
  zipper: R('5out', 'zipper', 'man', 'set', 'From the block, the guard cuts straight up the lane off a down screen and catches at the top.', 'Depuis le bloc, l’arrière monte tout droit dans la raquette sur un écran vers le bas et reçoit en tête.', ['os-run']),
  iverson: R('5out', 'iverson', 'man', 'set', 'The shooter runs from one wing to the other over two screens set at the elbows.', 'Le tireur traverse d’une aile à l’autre par-dessus deux écrans posés aux coudes.', ['os-run']),
  ucla: R('5out', 'ucla', 'man', 'set', 'The guard passes to the wing, then cuts to the rim off a screen at the high post.', 'Le meneur passe à l’aile, puis coupe vers le cercle sur un écran au poste haut.', ['os-run']),
  floppy: R('5out', 'floppy', 'man', 'set', 'The shooter starts under the rim and comes off a screen at the block, reading his defender.', 'Le tireur part de sous le cercle et sort d’un écran au bloc en lisant son défenseur.', ['os-run']),
  elevator: R('5out', 'elevator', 'man', 'set', 'The shooter runs between two screeners, who step together behind him like closing doors.', 'Le tireur passe entre deux poseurs, qui se rapprochent derrière lui comme des portes qui se ferment.', ['os-doors']),
  hammer: R('5out', 'hammer', 'man', 'set', 'One player drives the baseline. On the other side, a screen sends a shooter to the corner for the pass along the baseline.', 'Un joueur pénètre ligne de fond. De l’autre côté, un écran envoie un tireur dans le corner pour la passe le long de la ligne de fond.', ['os-baseline-drive']),
  chicago: R('5out', 'chicago', 'man', 'set', 'A pin-down frees the shooter, who runs straight into a handoff from the big: two screens in a row.', 'Un pin-down libère le tireur, qui enchaîne sur un main à main avec l’intérieur : deux écrans de suite.', ['os-handoff']),
  twist: R('horns', 'hornsTwist', 'drop', 'set', 'From Horns, one big screens for the ball, then the other big screens at once the other way.', 'En Horns, un intérieur pose pour le porteur, puis l’autre pose aussitôt dans l’autre sens.', ['pnr-rescreen']),
  hornsFlare: R('horns', 'hornsFlare', 'man', 'set', 'From Horns, the guard passes to one big at the elbow and gets a flare screen from the other.', 'En Horns, le meneur passe à un intérieur au coude et reçoit un écran flare de l’autre.', ['os-run']),
  spainBrain: R('5out', 'spain', 'drop', 'set', 'As the big rolls, a third player screens the big’s defender from behind, then runs out to the top.', 'Quand l’intérieur roule, un troisième joueur écrante son défenseur dans le dos, puis ressort en tête.', ['spain-back-screen']),
  ram: R('5out', 'ram', 'drop', 'set', 'A guard first screens the big’s defender near the basket. The big then comes up to screen for the ball with his defender late.', 'Un arrière écrante d’abord le défenseur de l’intérieur près du panier. L’intérieur monte ensuite poser sur le porteur avec son défenseur en retard.', ['ram-screen', 'ram-screened']),
  drag: R('5out', 'drag', 'drop', 'defRebound', 'Red runs after the rebound. The trailing big screens for the ball as it crosses half court, before the defense is set.', 'Les Rouges courent après le rebond. L’intérieur qui suit pose un écran quand le ballon passe le milieu, avant que la défense soit en place.', ['pnr-screen', 'lane']),
  doubleDrag: R('5out', 'doubleDrag', 'drop', 'defRebound', 'In transition, two screens in a row for the ball: the first screener rolls, the second pops.', 'En transition, deux écrans de suite pour le porteur : le premier poseur roule, le second s’écarte.', ['pnr-second-screen']),
  handoff: R('5out', 'dho', 'man', 'set', 'The big holds the ball at the top. A guard runs to him, takes it from his hands and turns the corner; the big rolls.', 'L’intérieur tient le ballon en tête. Un arrière court vers lui, le prend dans ses mains et déborde ; l’intérieur roule.', ['os-handoff']),
  // ---- court geography: where to look ----
  geoCourt: R('5out', 'auto', 'man', 'set', 'Look at the floor: the painted lane under the basket, the three-point arc around it, the corners, the wings and the top.', 'Regardez le terrain : la raquette peinte sous le panier, l’arc à trois points autour, les corners, les ailes et la tête de raquette.'),
  geoPaint: R('5out', 'cornerDrive', 'man', 'set', 'The paint is the dark rectangle under the basket. Watch the driver enter it and the defenders collapse into it.', 'La raquette est le rectangle foncé sous le panier. Regardez le pénétrant y entrer et les défenseurs s’y replier.', ['help'], 'baseline'),
  geoArc: R('5out', 'auto', 'man', 'set', 'All five red players start behind the curved line: a shot from there is worth three points.', 'Les cinq Rouges démarrent derrière la ligne courbe : un tir de là vaut trois points.'),
  geoCorner: R('5out', 'highPnR', 'drop', 'set', 'Watch the two red players standing in the corners, where the sideline meets the baseline: the shortest three-point shot.', 'Regardez les deux Rouges placés dans les corners, là où la touche rejoint la ligne de fond : le tir à trois points le plus court.', ['pnr-strong-corner', 'pnr-weak-corner']),
  geoWing: R('5out', 'wingDrive', 'man', 'set', 'The ball starts on the wing: outside the arc, on the side, level with the free-throw line.', 'Le ballon démarre sur l’aile : derrière l’arc, sur le côté, à hauteur de la ligne des lancers.'),
  geoSlot: R('5out', 'pindown', 'man', 'set', 'The ball handler stands in the slot: above the arc, between the top and the wing.', 'Le porteur se tient dans le slot : au-dessus de l’arc, entre l’axe et l’aile.', ['os-wait']),
  geoElbow: R('horns', 'highPnR', 'drop', 'set', 'The two red bigs stand at the elbows: the two corners of the free-throw line.', 'Les deux intérieurs rouges sont aux coudes : les deux angles de la ligne des lancers.', ['horns-elbow']),
  geoBlock: R('4out1in', 'post', 'man', 'set', 'The big sets up on the block: the small mark on the edge of the lane, close to the basket.', 'L’intérieur s’installe au bloc : la petite marque au bord de la raquette, près du panier.'),
  geoNail: R('5out', 'highPnR', 'drop', 'set', 'Watch the blue defender who steps to the middle of the free-throw line as the ball comes downhill: that spot is the nail.', 'Regardez le défenseur bleu qui vient au milieu de la ligne des lancers quand le ballon attaque : cet endroit, c’est le nail.', ['pnr-nail-stunt']),
  geoDunker: R('4out1in', 'wingDrive', 'man', 'set', 'During the drive, a red big waits on the baseline just outside the lane: the dunker spot.', 'Pendant la pénétration, un intérieur rouge attend sur la ligne de fond juste hors raquette : le poste dunker.', ['dunker']),
  // ---- positions: whom to watch ----
  posAll: R('4out1in', 'auto', 'man', 'set', 'Five positions: #3 point guard, #11 shooting guard, #7 small forward, #21 power forward, #34 center. Watch where each one plays.', 'Cinq postes : n° 3 meneur, n° 11 arrière, n° 7 ailier, n° 21 ailier fort, n° 34 pivot. Regardez où chacun joue.'),
  posPG: R('5out', 'highPnR', 'drop', 'set', 'Watch red #3, the point guard: he brings the ball up, calls the play and makes the first read.', 'Regardez le n° 3 rouge, le meneur : il remonte le ballon, annonce le système et fait la première lecture.', ['pnr-use']),
  posSG: R('5out', 'pindown', 'man', 'set', 'Watch red #11, the shooting guard: the best shooter, running off a screen to get open.', 'Regardez le n° 11 rouge, l’arrière : le meilleur tireur, qui court autour d’un écran pour se démarquer.', ['os-run']),
  posSF: R('5out', 'auto', 'man', 'set', 'Watch red #7, the small forward: he plays on the wing, big enough to finish inside and quick enough to guard several positions.', 'Regardez le n° 7 rouge, l’ailier : il joue sur l’aile, assez grand pour finir à l’intérieur et assez vif pour défendre plusieurs postes.'),
  posPF: R('5out', 'pop', 'drop', 'set', 'Watch red #21, the power forward: he screens, then steps out to shoot.', 'Regardez le n° 21 rouge, l’ailier fort : il pose l’écran, puis s’écarte pour tirer.', ['pnr-pop']),
  posC: R('5out', 'highPnR', 'hedge', 'set', 'Watch red #34, the center: the tallest player. He screens, rolls to the rim and protects the basket on defense.', 'Regardez le n° 34 rouge, le pivot : le plus grand. Il pose l’écran, roule au cercle et protège le panier en défense.', ['pnr-roll']),
  postD: R('4out1in', 'post', 'man', 'set', 'Watch the blue defender on the block: behind the post, between him and the rim, leaning on one shoulder to take one side away.', 'Regardez le défenseur bleu au bloc : derrière le poste, entre lui et le cercle, appuyé sur une épaule pour fermer un côté.', ['post-behind', 'post-backdown']),
  postFront: R('4out1in', 'post', 'pressure', 'set', 'The blue defender stands in front of the post, between him and the ball. Behind, a teammate waits near the rim for the lob.', 'Le défenseur bleu se place devant le poste, entre lui et le ballon. Derrière, un coéquipier attend près du cercle pour le lob.', ['post-front', 'post-lob-help']),
  postDig: R('4out1in', 'post', 'man', 'set', 'When the big starts to back down, the passer’s defender leaves his man for a moment to swipe at the ball, then runs back.', 'Quand l’intérieur commence à reculer, le défenseur du passeur quitte son joueur un instant pour gêner le ballon, puis repart.', ['post-dig']),
  dropStep: R('4out1in', 'post', 'man', 'set', 'The defender leans on the big’s high shoulder: a long step to the baseline around him, then the finish.', 'Le défenseur s’appuie sur l’épaule haute de l’intérieur : un grand appui vers la ligne de fond autour de lui, puis la finition.', ['finish-dropstep']),
  hook: R('4out1in', 'post', 'man', 'set', 'The defender sits on the baseline side: the big turns to the middle and sweeps the ball over his head.', 'Le défenseur tient le côté ligne de fond : l’intérieur se tourne vers l’axe et lâche le ballon par-dessus la tête.', ['finish-hook']),
  upUnder: R('4out1in', 'duckIn', 'man', 'set', 'The big shows the shot to make the shot blocker rise, then steps under his arms to finish.', 'L’intérieur montre le tir pour faire monter le contreur, puis passe sous ses bras pour finir.', ['finish-upunder']),
  faceUp: R('4out1in', 'post', 'switch', 'set', 'The defender stays a step off the big, so he turns to face the basket and shoots.', 'Le défenseur reste à un pas de l’intérieur : il se tourne face au panier et tire.', ['finish-faceup']),
  duckIn: R('4out1in', 'duckIn', 'man', 'set', 'From the weak side, the big steps across his defender into the lane and pins him under the rim for the pass over the top.', 'Depuis le côté faible, l’intérieur passe devant son défenseur dans la raquette et le bloque sous le cercle pour la passe par-dessus.', ['post-duck-in']),
  postSplit: R('4out1in', 'postSplit', 'man', 'set', 'After the ball goes into the post, the passer screens for a teammate, who cuts past the post to the rim.', 'Après l’entrée au poste, le passeur pose un écran pour un coéquipier, qui coupe près du poste vers le cercle.', ['post-split-screen', 'post-split-cut']),
  cut45: R('4out1in', 'post', 'man', 'set', 'When the post catches the ball, every defender looks at him. Watch the weak-side wing cut to the rim behind his man.', 'Quand le poste reçoit, tous les défenseurs le regardent. Regardez l’ailier côté faible couper au cercle dans le dos de son joueur.', ['forty-five-cut']),
  zone212: R('motion', 'auto', 'zone212', 'set', '2-1-2 zone: two defenders up top, one in the middle of the lane, two near the basket.', 'Zone 2-1-2 : deux défenseurs en haut, un au milieu de la raquette, deux près du panier.'),
  zone113: R('motion', 'auto', 'zone113', 'set', '1-1-3 zone: one defender on the ball, one at the high post, three along the baseline.', 'Zone 1-1-3 : un défenseur sur le ballon, un au poste haut, trois le long de la ligne de fond.'),
  boxOne: R('motion', 'auto', 'zoneBox1', 'set', 'Four blue defenders form a box around the lane. The fifth follows red #11, the best shooter, everywhere and denies him the ball.', 'Quatre défenseurs bleus forment un carré autour de la raquette. Le cinquième suit partout le n° 11 rouge, le meilleur tireur, et l’empêche de recevoir.', ['junk-deny']),
  diamondOne: R('motion', 'auto', 'zoneDiamond1', 'set', 'Four blue defenders form a diamond: one up top, two on the sides, one under the basket. The fifth chases red #11.', 'Quatre défenseurs bleus forment un losange : un en haut, deux sur les côtés, un sous le panier. Le cinquième colle le n° 11 rouge.', ['junk-deny']),
  triTwo: R('motion', 'auto', 'zoneTri2', 'set', 'Three blue defenders form a triangle in the lane. The two others each chase one of Red’s two best shooters.', 'Trois défenseurs bleus forment un triangle dans la raquette. Les deux autres collent chacun l’un des deux meilleurs tireurs rouges.', ['junk-deny']),
  press221: R('5out', 'auto', 'press221', 'madeBasket', 'After a basket, Blue lines up 2-2-1 from three-quarter court: two in front steer the ball, two wait near half court to trap, one protects the rim.', 'Après un panier, les Bleus se placent en 2-2-1 aux trois quarts du terrain : deux devant orientent le ballon, deux attendent près du milieu pour piéger, un protège le cercle.', ['zp-steer', 'zp-trap']),
  press1211: R('5out', 'auto', 'press1211', 'madeBasket', 'After a basket, Blue presses in a diamond: one on the ball, two wings, one interceptor at half court, one safety. The first trap comes right after the inbound.', 'Après un panier, les Bleus pressent en losange : un sur le ballon, deux ailiers, un intercepteur au milieu, un dernier défenseur. La première prise à deux arrive dès la remise en jeu.', ['zp-trap', 'zp-intercept']),
} satisfies Record<string, Demo>;

type Key = keyof typeof RECIPES;

/** Which recipe shows which concept. */
const MAP: Record<string, Key> = {
  // foundations
  spacing: 'fiveOut', 'ball-movement': 'zone23', 'player-movement': 'motion', relocation: 'wingDrive', rebounding: 'glass', 'transition-basketball': 'lanes',
  'offensive-positioning': 'fiveOut', 'defensive-positioning': 'fiveOut', 'player-responsibilities': 'fourOut',
  'attack-the-closeout': 'wingDrive', 'retreat-dribble': 'pnrBlitz', 'pull-up-jumper': 'pnrDrop', 'catch-and-shoot': 'wingDrive', layup: 'layup',
  'outlet-pass': 'outlet', 'pitch-ahead-pass': 'outlet', 'entry-pass': 'post', 'kick-out-pass': 'cornerDrive', 'drive-and-kick': 'wingDrive', 'extra-pass': 'topDrive', 'ball-reversal': 'zone23',
  'eight-second-rule': 'press', 'illegal-screen': 'pnrDrop',
  '2-1-2-zone': 'zone212', '1-1-3-zone': 'zone113', 'box-and-one': 'boxOne', 'diamond-and-one': 'diamondOne', 'triangle-and-two': 'triTwo', '2-2-1-press': 'press221', 'three-quarter-press': 'press221', '1-2-1-1-press': 'press1211',
  'duck-in': 'duckIn', 'drop-step': 'dropStep', 'jump-hook': 'hook', 'up-and-under': 'upUnder', 'face-up': 'faceUp', 'post-split': 'postSplit', 'fronting-the-post': 'postFront', dig: 'postDig', 'forty-five-cut': 'cut45',
  'court-anatomy': 'geoCourt', paint: 'geoPaint', 'three-point-line': 'geoArc', corner: 'geoCorner', wing: 'geoWing', slot: 'geoSlot', elbow: 'geoElbow', 'high-post': 'geoElbow', block: 'geoBlock', nail: 'geoNail', 'dunker-spot': 'geoDunker',
  'player-positions': 'posAll', 'point-guard': 'posPG', 'shooting-guard': 'posSG', 'small-forward': 'posSF', 'power-forward': 'posPF', center: 'posC',
  'chest-pass': 'zone23', 'bounce-pass': 'topLock', 'force-baseline': 'pnrIce', 'advanced-transition-systems': 'doubleDrag', 'multiple-screen-sequences': 'stagger', 'offensive-counters': 'topLock', 'matchup-manipulation': 'pnrSwitch',
  'horns-twist': 'twist', 're-screens': 'twist', 'horns-flare': 'hornsFlare', 'stack-pick-and-roll': 'spainBrain', 'ram-screen': 'ram', 'screen-the-screener': 'ram', 'drag-screen': 'drag', 'double-drag': 'doubleDrag',
  'curl-cuts': 'curl', 'fade-cuts': 'fade', 'flare-cuts': 'flare', 'v-cuts': 'vcut', 'lock-and-trail': 'trail', 'top-lock': 'topLock', 'going-under': 'under', 'bump-the-cutter': 'bump',
  'zipper-cut': 'zipper', 'iverson-cut': 'iverson', 'ucla-cut': 'ucla', 'floppy-action': 'floppy', 'elevator-screen': 'elevator', 'hammer-action': 'hammer', 'chicago-action': 'chicago', 'zoom-action': 'chicago',
  'reverse-layup': 'reverse', 'euro-step': 'euro', floater: 'floater', dunk: 'dunk', 'alley-oop': 'oop', 'lob-pass': 'oop', 'step-back': 'stepback', crossover: 'cross', 'spin-move': 'spin',
  'between-the-legs': 'sizeUp', 'behind-the-back': 'sizeUp', hesitation: 'hesi', 'put-back': 'putback', shooting: 'wingDrive', dribbling: 'sizeUp', passing: 'zone23', 'weak-side-rebound': 'glass',
  // offensive fundamentals
  screens: 'pnrDrop', 'on-ball-screens': 'pnrHedge', 'off-ball-screens': 'pindown', 'flare-screens': 'flare', 'down-screens': 'pindown', 'pin-down-screens': 'pindown', 'back-screens': 'backscreen',
  'stagger-screens': 'stagger', 'slip-screens': 'pnrSlip', dho: 'handoff', 'give-and-go': 'giveGo', isolation: 'iso', 'pick-and-roll': 'pnrDrop', 'pick-and-pop': 'pnrPop', 'post-ups': 'post',
  'offensive-rebounding': 'glass', 'backdoor-cuts': 'topLock', 'basket-cut': 'giveGo', lift: 'baselineDrive', drift: 'topDrive', shake: 'pnrHedge', 'fill-behind': 'wingDrive', 'post-seal': 'post',
  // defensive fundamentals
  'on-ball-defense': 'iso', 'defensive-stance': 'iso', closeouts: 'wingDrive', 'off-ball-defense': 'fiveOut', 'help-defense': 'cornerDrive', 'weak-side-help': 'baselineDrive', 'help-and-recover': 'wingDrive',
  'defensive-rotations': 'cornerDrive', tagging: 'pnrTag', 'boxing-out': 'glass', 'screen-navigation': 'pnrDrop', switching: 'pnrSwitch', hedging: 'pnrHedge', 'drop-coverage': 'pnrDrop', blitzing: 'pnrBlitz',
  trapping: 'pnrBlitz', 'double-teaming': 'pnrBlitz', 'post-defense': 'postD', 'transition-defense': 'getBack', 'going-over': 'pnrDrop', 'deep-drop': 'pnrDrop', 'at-the-level': 'pnrHedge',
  'show-and-recover': 'pnrHedge', 'late-switch': 'pnrLate', 'switch-and-stay': 'pnrSwitch', 'gap-help': 'iso', 'tag-and-release': 'pnrTag', 'find-a-body': 'getBack', 'hit-and-find': 'glass',
  'crash-the-glass': 'glass', 'floor-balance': 'glass', 'rebound-and-outlet': 'outlet',
  // offensive systems
  'motion-offense': 'motion', 'five-out-offense': 'fiveOut', 'four-out-one-in': 'fourOut', 'three-out-two-in': 'threeOut', 'horns-offense': 'horns', 'spain-pick-and-roll': 'spainBrain',
  'transition-offense': 'lanes', 'secondary-break': 'lanes', 'half-court-offense': 'fourOut', 'mismatch-exploitation': 'pnrSwitch', 'running-lanes': 'lanes', 'wide-lanes': 'lanes', 'rim-run': 'lanes',
  trailer: 'lanes', 'primary-break': 'steal', 'three-lane-break': 'lanes', 'early-offense': 'drag', 'cross-matching': 'getBack', 'stop-the-ball': 'getBack', 'empty-side-pick-and-roll': 'pnrEmpty',
  // defensive systems
  'man-to-man-defense': 'fiveOut', 'switching-defense': 'staggerSwitch', '2-3-zone': 'zone23', '3-2-zone': 'zone32', '1-2-2-zone': 'zone122', '1-3-1-zone': 'zone131', 'full-court-press': 'press',
  'half-court-press': 'halfPress', 'press-break-systems': 'press', 'denial-defense': 'deny', 'press-break-inbound': 'press',
  // advanced tactics
  mismatches: 'pnrSwitch', 'advantage-creation': 'topDrive', 'numerical-advantages': 'steal', 'low-man-responsibilities': 'baselineDrive', 'nail-help': 'topDrive', 'x-out-rotations': 'cornerDrive',
  'ice-coverage': 'pnrIce', 'short-rolls': 'pnrBlitz', 'pocket-passes': 'pnrHedge', 'skip-passes': 'pnrTag', 'weak-side-positioning': 'pnrSide', 'advanced-pick-and-roll-coverage': 'pnrHedge',
  'defensive-scrambling': 'wingDrive', 'rim-protection': 'cornerDrive', 'advanced-defensive-rotations': 'cornerDrive', 'mismatch-hunting': 'pnrSwitch', 'passing-lanes': 'deny',
};

export const demoFor = (conceptId: string): Demo | undefined => (MAP[conceptId] ? RECIPES[MAP[conceptId]] : undefined);
export const DEMO_IDS = Object.keys(MAP);
