import type { Bi } from '@/engine/types';
import { b } from './kit';

/** Deep encyclopedia entries. Every concept has a definition and application; these add the full coaching breakdown. */
export interface DeepEntry {
  explanation: Bi;
  purpose: Bi;
  execution: Bi[];
  responsibilities: Bi[];
  mistakes: Bi[];
}

export const DEEP: Record<string, DeepEntry> = {
  'pick-and-roll': {
    explanation: b('The ball handler uses a screen to force the two defenders involved to choose between the ball and the roller. Whatever they choose leaves something open.', 'Le porteur utilise un écran pour obliger les deux défenseurs concernés à choisir entre la balle et le rouleur. Quel que soit leur choix, quelque chose s’ouvre.'),
    purpose: b('Create a two-on-one against the screen defenders and pull help from the weak side.', 'Créer un deux contre un sur les défenseurs de l’écran et attirer l’aide du côté faible.'),
    execution: [b('Set the screen with the screener’s hips facing where the handler wants to go.', 'Posez l’écran avec les hanches orientées vers la direction voulue par le porteur.'), b('Handler waits for the screen, then goes shoulder-to-hip off it.', 'Le porteur attend l’écran, puis le frôle épaule contre hanche.'), b('Screener rolls (or pops) as the defender commits.', 'Le poseur roule (ou s’écarte) quand le défenseur s’engage.'), b('Read the screener’s defender first, then the low man.', 'Lisez d’abord le défenseur du poseur, puis le low man.')],
    responsibilities: [b('Handler: read the coverage and the help.', 'Porteur : lire la défense et l’aide.'), b('Screener: sell the screen, roll to the open space.', 'Poseur : vendre l’écran, rouler vers l’espace libre.'), b('Spacers: stay in the passer’s window and relocate on help.', 'Écarteurs : rester dans la fenêtre du passeur et se replacer sur l’aide.')],
    mistakes: [b('Rejecting the screen too early, before the defender commits.', 'Refuser l’écran trop tôt, avant l’engagement du défenseur.'), b('Rolling into a crowd instead of the open lane.', 'Rouler dans la foule au lieu de la ligne libre.'), b('Picking up the dribble against a trap.', 'S’arrêter de dribbler face à une prise à deux.')],
  },
  'drop-coverage': {
    explanation: b('The screener’s defender sinks to the free-throw line or deeper while the on-ball defender fights over the screen and chases from behind.', 'Le défenseur du poseur recule jusqu’à la ligne des lancers francs ou plus bas pendant que le défenseur du porteur passe au-dessus de l’écran et suit par derrière.'),
    purpose: b('Protect the rim and the roller with two defenders while conceding the mid-range pull-up.', 'Protéger le cercle et le rouleur avec deux défenseurs en concédant le tir à mi-distance.'),
    execution: [b('Big stays level with the ball, between the handler and the rim.', 'Le pivot reste au niveau de la balle, entre le porteur et le cercle.'), b('On-ball defender goes over the screen and pressures from behind.', 'Le défenseur du porteur passe au-dessus et met la pression par derrière.'), b('Weak side stays home; the big handles the roll.', 'Le côté faible reste chez lui ; le pivot gère le roll.')],
    responsibilities: [b('Big: contain the drive, then recover to the roller.', 'Pivot : contenir la pénétration, puis revenir sur le rouleur.'), b('Guard: never let the handler turn the corner cleanly.', 'Arrière : ne jamais laisser le porteur passer proprement.')],
    mistakes: [b('Dropping against a handler who makes pull-up threes.', 'Jouer le drop contre un porteur qui réussit ses 3 points après dribble.'), b('Dropping so deep that the floater is free.', 'Reculer si bas que le floater est libre.')],
  },
  blitzing: {
    explanation: b('Both screen defenders trap the ball handler above the screen to take the ball out of his hands.', 'Les deux défenseurs de l’écran trappent le porteur au-dessus de l’écran pour lui retirer la balle.'),
    purpose: b('Make a lesser decision-maker beat you in a four-on-three.', 'Obliger un moins bon décideur à vous battre en 4 contre 3.'),
    execution: [b('Big jumps out to the level of the screen, hands high.', 'Le pivot sort au niveau de l’écran, mains hautes.'), b('Guard stays attached on the top side; no split.', 'L’arrière reste collé côté haut ; pas de passage entre les deux.'), b('Low man and weak side rotate up to cover the roller and the closest shooter.', 'Le low man et le côté faible montent pour couvrir le rouleur et le shooteur le plus proche.')],
    responsibilities: [b('Trappers: make the pass high and slow.', 'Trappeurs : forcer une passe haute et lente.'), b('Low man: take the short roll or the dunker.', 'Low man : prendre le short roll ou le dunker spot.')],
    mistakes: [b('Blitzing when the roller is a good passer.', 'Faire un blitz quand le rouleur passe bien.'), b('Leaving a gap between the two trappers.', 'Laisser un espace entre les deux trappeurs.')],
  },
  hedging: {
    explanation: b('The screener’s defender steps out hard to stop the handler’s momentum, then sprints back to his man.', 'Le défenseur du poseur sort fort pour casser l’élan du porteur, puis revient en sprint sur son joueur.'),
    purpose: b('Buy time for the on-ball defender to recover without fully trapping.', 'Donner le temps au défenseur du porteur de revenir sans trapper complètement.'),
    execution: [b('Show above the screen, outside foot high.', 'Sortez au-dessus de l’écran, pied extérieur haut.'), b('Recover as soon as the guard is back in front.', 'Revenez dès que l’arrière est de nouveau devant.')],
    responsibilities: [b('Big: hedge and recover quickly.', 'Pivot : sortir et revenir vite.'), b('Low man: cover the roll while the big recovers.', 'Low man : couvrir le roll pendant le retour du pivot.')],
    mistakes: [b('Hedging with a slow big who cannot recover.', 'Faire un hedge avec un pivot lent qui ne peut pas revenir.'), b('Hedging too long, which opens the short roll.', 'Sortir trop longtemps, ce qui ouvre le short roll.')],
  },
  switching: {
    explanation: b('Two defenders exchange assignments at the screen, so nobody has to chase.', 'Deux défenseurs échangent leurs joueurs à l’écran, personne n’a à courir derrière.'),
    purpose: b('Kill the advantage of the screen and keep the ball in front.', 'Supprimer l’avantage de l’écran et garder la balle devant.'),
    execution: [b('Call it early and loudly.', 'Annoncez-le tôt et fort.'), b('Switch up: the new defender meets the ball, not the screen.', 'Changez en avançant : le nouveau défenseur va au-devant de la balle.'), b('Fix post mismatches with a scram switch or early help.', 'Corrigez les mismatches au poste par un scram switch ou une aide précoce.')],
    responsibilities: [b('Both defenders: communicate and switch at the same moment.', 'Les deux défenseurs : communiquer et changer au même moment.')],
    mistakes: [b('Switching late, which leaves the screener free.', 'Changer en retard, ce qui libère le poseur.'), b('Switching a big onto an elite guard without help behind.', 'Mettre un pivot sur un arrière d’élite sans aide derrière.')],
  },
  closeouts: {
    explanation: b('A defender running from a help position to a player who has just caught the ball.', 'Un défenseur qui sort d’une position d’aide vers un joueur qui vient de recevoir.'),
    purpose: b('Take away the shot or the drive, whichever the player is better at.', 'Enlever le tir ou la pénétration, selon ce que le joueur fait de mieux.'),
    execution: [b('Sprint the first two-thirds of the distance.', 'Sprintez les deux premiers tiers de la distance.'), b('Chop your feet for the last third, hands up.', 'Petits pas sur le dernier tiers, mains levées.'), b('Arrive with your weight back, ready to slide.', 'Arrivez le poids en arrière, prêt à glisser.')],
    responsibilities: [b('Know the scouting: shooter, driver, or both.', 'Connaître le scouting : shooteur, pénétrateur, ou les deux.')],
    mistakes: [b('Flying by a pump-faker.', 'Passer en volant devant un spécialiste de la feinte.'), b('Closing out short on an elite shooter.', 'Faire un closeout trop court sur un shooteur d’élite.')],
  },
  'help-defense': {
    explanation: b('A defender leaves his man to stop a ball handler who has beaten his defender.', 'Un défenseur quitte son joueur pour stopper un porteur qui a battu son défenseur.'),
    purpose: b('Protect the rim and the paint at the cost of one open man elsewhere.', 'Protéger le cercle et la raquette au prix d’un joueur libre ailleurs.'),
    execution: [b('Be in the help spot before the drive starts.', 'Soyez sur la position d’aide avant le début de la pénétration.'), b('Show your chest early to stop the ball.', 'Montrez-vous tôt pour stopper la balle.'), b('Recover or rotate on the kick-out.', 'Revenez ou tournez sur la ressortie.')],
    responsibilities: [b('Helper: stop the ball.', 'Aide : stopper la balle.'), b('Next defender: cover the helper’s man.', 'Défenseur suivant : couvrir le joueur de l’aide.')],
    mistakes: [b('Helping from the corner onto a baseline drive.', 'Aider depuis le corner sur une pénétration côté ligne de fond.'), b('Helping late, which gives a foul and a free shooter.', 'Aider en retard, ce qui donne une faute et un shooteur libre.')],
  },
  'low-man-responsibilities': {
    explanation: b('The weak-side defender nearest to the basket protects the rim against rollers and cutters.', 'Le défenseur côté faible le plus proche du panier protège le cercle contre les rouleurs et les coupeurs.'),
    purpose: b('Stop the most dangerous action first: the free run to the rim.', 'Stopper d’abord l’action la plus dangereuse : l’accès libre au cercle.'),
    execution: [b('Stand with one foot in the paint, seeing ball and man.', 'Placez-vous un pied dans la raquette, en voyant la balle et le joueur.'), b('Tag the roller as he crosses the lane.', 'Touchez le rouleur quand il traverse la raquette.'), b('Recover, or run out to the wing on an x-out.', 'Revenez, ou ressortez sur l’aile en x-out.')],
    responsibilities: [b('Low man: the roller first, then the shooter.', 'Low man : le rouleur d’abord, puis le shooteur.'), b('Weak-side top defender: drop to the corner on the x-out.', 'Défenseur haut côté faible : descendre au corner sur l’x-out.')],
    mistakes: [b('Staying attached to a corner shooter while the roller dunks.', 'Rester collé au shooteur du corner pendant que le rouleur dunke.'), b('Sinking so far that the skip pass is free.', 'Resserrer si fort que la passe transversale est libre.')],
  },
  'x-out-rotations': {
    explanation: b('After the low man tags, the weak-side top defender drops to the corner and the low man sprints out to the wing, crossing like an X.', 'Après le tag du low man, le défenseur haut côté faible descend au corner et le low man ressort sur l’aile, en croisant comme un X.'),
    purpose: b('Shorten the closeout to the most dangerous shooter.', 'Raccourcir le closeout vers le shooteur le plus dangereux.'),
    execution: [b('Communicate the x-out before the kick-out.', 'Annoncez l’x-out avant la ressortie.'), b('Top defender takes the corner, low man takes the wing.', 'Le défenseur haut prend le corner, le low man prend l’aile.')],
    responsibilities: [b('Both weak-side defenders read the pass in the air.', 'Les deux défenseurs côté faible lisent la passe en l’air.')],
    mistakes: [b('Both running to the same shooter.', 'Courir tous les deux sur le même shooteur.')],
  },
  'short-rolls': {
    explanation: b('When the handler is trapped, the screener catches between the free-throw line and the rim, facing a four-on-three.', 'Quand le porteur est trappé, le poseur reçoit entre la ligne des lancers francs et le cercle, face à un 4 contre 3.'),
    purpose: b('Turn the trap into an open shot by reading the low man.', 'Transformer la prise à deux en tir ouvert en lisant le low man.'),
    execution: [b('Catch with two feet, face the rim.', 'Recevez sur deux appuis, face au cercle.'), b('If the low man steps up, hit the dunker or lob.', 'Si le low man monte, servez le dunker spot ou faites un lob.'), b('If the weak side sinks, skip to the corner.', 'Si le côté faible resserre, passez transversalement au corner.')],
    responsibilities: [b('Roller: decide within one second.', 'Rouleur : décider en moins d’une seconde.')],
    mistakes: [b('Dribbling into the help.', 'Dribbler dans l’aide.'), b('Passing back to the trapped handler.', 'Repasser au porteur trappé.')],
  },
  'skip-passes': {
    explanation: b('A pass from one side of the floor to the other that skips the nearest teammate.', 'Une passe d’un côté du terrain à l’autre qui saute le coéquipier le plus proche.'),
    purpose: b('Punish help that sinks too far from the weak side.', 'Sanctionner l’aide qui resserre trop depuis le côté faible.'),
    execution: [b('Look off the help first.', 'Fixez l’aide du regard d’abord.'), b('Throw it over the top, to the shooter’s shooting pocket.', 'Passez par-dessus, dans la zone de tir du shooteur.')],
    responsibilities: [b('Receiver: be ready to shoot or attack the closeout on the catch.', 'Receveur : être prêt à tirer ou attaquer le closeout à la réception.')],
    mistakes: [b('Throwing a floating skip that gives the defense time to rotate.', 'Faire une passe transversale lente qui laisse la défense tourner.')],
  },
  spacing: {
    explanation: b('Offensive players spread four to five metres apart, mostly behind the arc and in the corners.', 'Les attaquants s’espacent de quatre à cinq mètres, surtout derrière l’arc et dans les corners.'),
    purpose: b('Make every help defender travel farther, so each help costs an open shot.', 'Obliger chaque aide à parcourir plus de distance, pour que chaque aide coûte un tir ouvert.'),
    execution: [b('Fill the corners first.', 'Remplissez d’abord les corners.'), b('Stay a step behind the arc, not on it.', 'Restez un pas derrière l’arc, pas dessus.'), b('Relocate when your defender helps.', 'Replacez-vous quand votre défenseur aide.')],
    responsibilities: [b('Every off-ball player owns a spot and a window.', 'Chaque joueur sans ballon possède une position et une fenêtre de passe.')],
    mistakes: [b('Drifting toward the ball to watch the action.', 'Glisser vers la balle pour regarder l’action.')],
  },
  'post-defense': {
    explanation: b('Choosing how to guard a post player: behind, three-quarter, front, or with a double team.', 'Choisir comment défendre un intérieur : derrière, trois-quarts, devant, ou en prise à deux.'),
    purpose: b('Keep a strong post scorer from catching where he wants.', 'Empêcher un bon marqueur au poste de recevoir où il veut.'),
    execution: [b('Fight for position before the catch.', 'Luttez pour la position avant la réception.'), b('Front only with weak-side help ready for the lob.', 'Passez devant seulement avec une aide côté faible prête contre le lob.'), b('Double on the catch, from the passer or the baseline.', 'Doublez à la réception, depuis le passeur ou la ligne de fond.')],
    responsibilities: [b('Weak-side defender: take away the lob over a front.', 'Défenseur côté faible : enlever le lob au-dessus du fronting.')],
    mistakes: [b('Playing behind a top post scorer.', 'Jouer derrière un excellent marqueur au poste.'), b('Doubling a good passer.', 'Doubler un bon passeur.')],
  },
  '2-3-zone': {
    explanation: b('Two defenders guard the top and three guard the baseline, each responsible for an area.', 'Deux défenseurs gardent le haut et trois la ligne de fond, chacun responsable d’une zone.'),
    purpose: b('Protect the paint and hide weak individual defenders.', 'Protéger la raquette et cacher les défenseurs individuels faibles.'),
    execution: [b('Top guards: contain the ball, deny the high post.', 'Arrières hauts : contenir la balle, refuser le poste haut.'), b('Back line: wings take corners, middle protects the rim.', 'Ligne arrière : les ailiers prennent les corners, le centre protège le cercle.')],
    responsibilities: [b('Middle defender: step up to the high post only if a wing covers the rim.', 'Défenseur central : monter au poste haut seulement si un ailier couvre le cercle.')],
    mistakes: [b('Letting the ball reach the high post freely.', 'Laisser la balle arriver librement au poste haut.')],
  },
  'high-low-actions': {
    explanation: b('A big at the high post passes down to a teammate near the basket, behind the defender who stepped up.', 'Un intérieur au poste haut passe à un coéquipier près du panier, derrière le défenseur qui est monté.'),
    purpose: b('Beat zones and fronting defenders with a pass over or around them.', 'Battre les zones et les défenseurs qui passent devant par une passe par-dessus ou autour.'),
    execution: [b('Flash to the high post, catch facing the rim.', 'Montez au poste haut, recevez face au cercle.'), b('Low player seals the defender who stepped up.', 'Le joueur bas scelle le défenseur qui est monté.'), b('Bounce or lob depending on the seal.', 'Passe à terre ou lob selon le sceau.')],
    responsibilities: [b('High post: look at the rim first, then down.', 'Poste haut : regarder le cercle d’abord, puis vers le bas.')],
    mistakes: [b('Catching with your back to the basket at the high post.', 'Recevoir dos au panier au poste haut.')],
  },
  'transition-defense': {
    explanation: b('The first seconds after losing the ball, when the defense must stop the ball and protect the rim.', 'Les premières secondes après la perte de balle, quand la défense doit stopper la balle et protéger le cercle.'),
    purpose: b('Turn a numbers disadvantage into a jump shot.', 'Transformer une infériorité numérique en tir extérieur.'),
    execution: [b('Sprint to the rim first, then build out.', 'Sprintez d’abord vers le cercle, puis remontez.'), b('Protect the rim against 2-on-1s; bluff at the ball.', 'Protégez le cercle sur les 2 contre 1 ; feintez vers le porteur.')],
    responsibilities: [b('Last defender: no layups.', 'Dernier défenseur : pas de lay-up.'), b('Trailers: sprint to the paint, then find shooters.', 'Défenseurs en repli : sprint vers la raquette, puis trouver les shooteurs.')],
    mistakes: [b('Committing to the ball and leaving the runner a layup.', 'S’engager sur le porteur et laisser un lay-up au coureur.')],
  },
  'transition-offense': {
    explanation: b('Attacking before the defense is set, with lanes filled wide.', 'Attaquer avant que la défense soit en place, avec des couloirs larges.'),
    purpose: b('Create numbers advantages and easy shots.', 'Créer des supériorités numériques et des tirs faciles.'),
    execution: [b('Fill both wide lanes and run to the corners.', 'Remplissez les deux couloirs et courez jusqu’aux corners.'), b('Ball handler attacks the middle to force the top defender to commit.', 'Le porteur attaque le milieu pour fixer le défenseur haut.'), b('Pass to the side the back defender leaves.', 'Passez du côté que le dernier défenseur abandonne.')],
    responsibilities: [b('Wings: sprint wide, not to the ball.', 'Ailiers : sprinter large, pas vers la balle.')],
    mistakes: [b('Driving into two defenders on a three-on-two.', 'Pénétrer sur deux défenseurs en 3 contre 2.')],
  },
  mismatches: {
    explanation: b('A matchup where an attacker has a clear advantage in size, speed or skill over his defender.', 'Un duel où l’attaquant a un net avantage de taille, de vitesse ou de technique sur son défenseur.'),
    purpose: b('Give the ball to the advantage before the defense can fix it.', 'Donner la balle à l’avantage avant que la défense ne le corrige.'),
    execution: [b('Identify it immediately after a switch.', 'Repérez-le immédiatement après un changement.'), b('Big on small: post early. Small on big: attack in space.', 'Grand sur petit : poste bas vite. Petit sur grand : attaquer en espace.')],
    responsibilities: [b('Everyone else: space to make help long.', 'Tous les autres : s’écarter pour rendre l’aide longue.')],
    mistakes: [b('Waiting too long, so the defense scram-switches.', 'Attendre trop longtemps, la défense fait un scram switch.')],
  },
  'shot-selection': {
    explanation: b('Choosing shots by expected value: rim, corner and open threes, and free throws come first.', 'Choisir ses tirs selon leur valeur : cercle, 3 points du corner et ouverts, et lancers francs d’abord.'),
    purpose: b('Maximise points per possession over a game, not on one shot.', 'Maximiser les points par possession sur le match, pas sur un tir.'),
    execution: [b('Ask: is there a better shot one pass away?', 'Demandez-vous : y a-t-il un meilleur tir à une passe ?'), b('Late in the clock, take the best available shot.', 'En fin de possession, prenez le meilleur tir disponible.')],
    responsibilities: [b('Every player knows his own efficient zones.', 'Chaque joueur connaît ses zones efficaces.')],
    mistakes: [b('Judging a shot by whether it went in.', 'Juger un tir sur sa réussite.')],
  },
  'opponent-scouting': {
    explanation: b('Turning opponents’ tendencies and statistics into a plan.', 'Transformer les tendances et statistiques adverses en plan.'),
    purpose: b('Make the opponent’s least efficient options the most likely ones.', 'Rendre les options les moins efficaces de l’adversaire les plus probables.'),
    execution: [b('Find each player’s strong hand, spots and passing habits.', 'Trouvez la main forte, les positions et les habitudes de passe de chaque joueur.'), b('Check the help structure before applying a tendency.', 'Vérifiez la structure d’aide avant d’appliquer une tendance.')],
    responsibilities: [b('Each defender learns his matchup and his help responsibilities.', 'Chaque défenseur connaît son duel et ses responsabilités d’aide.')],
    mistakes: [b('Treating a percentage as a certainty.', 'Traiter un pourcentage comme une certitude.'), b('Forcing a weak hand into an area with no help.', 'Forcer la main faible vers une zone sans aide.')],
  },
  'on-ball-defense': {
    explanation: b('Guarding the ball handler to keep him out of the paint and away from his strengths.', 'Défendre le porteur pour le tenir hors de la raquette et loin de ses forces.'),
    purpose: b('Make the ball handler go where your help is waiting.', 'Envoyer le porteur là où votre aide l’attend.'),
    execution: [b('Arm’s length, chest square, eyes on his hips.', 'À longueur de bras, buste face à lui, regard sur ses hanches.'), b('Shade one foot to give him the side you choose.', 'Décalez un pied pour lui offrir le côté choisi.')],
    responsibilities: [b('Know your help on each side before the ball arrives.', 'Connaître votre aide de chaque côté avant l’arrivée de la balle.')],
    mistakes: [b('Reaching instead of moving your feet.', 'Tendre le bras au lieu de bouger les pieds.')],
  },
  'screen-navigation': {
    explanation: b('Getting over, under or through screens to stay with your man.', 'Passer au-dessus, en dessous ou à travers les écrans pour rester sur son joueur.'),
    purpose: b('Take away the shooter’s best option coming off the screen.', 'Enlever la meilleure option du shooteur à la sortie de l’écran.'),
    execution: [b('Get skinny: turn your shoulders and slip through.', 'Faites-vous fin : tournez les épaules et glissez.'), b('Top-lock good shooters, trail average ones.', 'Fermez le haut sur les bons shooteurs, suivez les moyens.')],
    responsibilities: [b('Screener’s defender: show and talk so the chaser can recover.', 'Défenseur du poseur : se montrer et parler pour que le poursuivant revienne.')],
    mistakes: [b('Going under against a 40% shooter.', 'Passer dessous contre un shooteur à 40 %.')],
  },
  'pin-down-screens': {
    explanation: b('A screener sets a down screen near the block so a shooter can come up to the wing.', 'Un poseur fait un écran descendant près du poste bas pour qu’un shooteur remonte vers l’aile.'),
    purpose: b('Get a shooter a catch on the move with space.', 'Donner au shooteur une réception en mouvement avec de l’espace.'),
    execution: [b('Shooter walks his man into the screen.', 'Le shooteur emmène son défenseur dans l’écran.'), b('Read: curl if trailed, fade if he goes under, back-cut if top-locked.', 'Lecture : curl s’il suit, fade s’il passe dessous, backdoor s’il ferme le haut.')],
    responsibilities: [b('Screener: re-screen or slip depending on the defense.', 'Poseur : ré-écran ou slip selon la défense.')],
    mistakes: [b('Shooter running off the screen too early.', 'Le shooteur qui sort de l’écran trop tôt.')],
  },
  'advantage-creation': {
    explanation: b('An advantage exists when a defender is out of position and must make a choice he cannot win.', 'Un avantage existe quand un défenseur est hors position et face à un choix qu’il ne peut pas gagner.'),
    purpose: b('Turn one beaten defender into an open shot for the team.', 'Transformer un défenseur battu en tir ouvert pour l’équipe.'),
    execution: [b('Attack the defender’s weak side, using the scouting report.', 'Attaquez le côté faible du défenseur grâce au scouting.'), b('Once past him, read the next defender who must help.', 'Une fois passé, lisez le défenseur suivant qui doit aider.')],
    responsibilities: [b('Teammates: be in the windows the help will open.', 'Coéquipiers : être dans les fenêtres que l’aide va ouvrir.')],
    mistakes: [b('Beating your man and then finishing into the help.', 'Battre son défenseur puis finir dans l’aide.')],
  },
  'rim-protection': {
    explanation: b('A defender near the basket who blocks or alters shots and deters drives.', 'Un défenseur près du panier qui contre ou gêne les tirs et dissuade les pénétrations.'),
    purpose: b('Make the most efficient shot in basketball less efficient.', 'Rendre le tir le plus efficace du basket moins efficace.'),
    execution: [b('Stay vertical; jump late.', 'Restez vertical ; sautez tard.'), b('Step up early so the ball handler sees you.', 'Montez tôt pour que le porteur vous voie.')],
    responsibilities: [b('Teammates: tag his man when he steps up.', 'Coéquipiers : toucher son joueur quand il monte.')],
    mistakes: [b('Leaving the dunker spot open without a tag behind you.', 'Laisser le dunker spot ouvert sans tag derrière vous.')],
  },
};
