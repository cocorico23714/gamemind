/**
 * Why each player does what he does, in plain words (English and French).
 * Keys come from the decisions in offense.ts and defense.ts; {vars} are filled in.
 */
import type { Bi } from '@/engine/types';
import type { Why } from './core';
import { BRAIN_TEXT } from '@/brain/text';

const T: Record<string, Bi & { title: Bi }> = {
  // ---------- offense: structure ----------
  space: { title: { en: 'Spacing', fr: 'Écartement' }, en: 'Holds his spot in the formation, far enough from teammates that one defender cannot guard two of them.', fr: 'Tient sa place dans le système, assez loin de ses coéquipiers pour qu’un défenseur ne puisse pas en surveiller deux.' },
  fill: { title: { en: 'Fill the empty spot', fr: 'Remplir le poste libre' }, en: 'The ball came into his area, so he moves to the open spot: the spacing stays intact and the passing angle stays clean.', fr: 'Le ballon est arrivé dans sa zone : il glisse vers le poste libre pour garder l’écartement et un angle de passe propre.' },
  'bring-to-spot': { title: { en: 'Bring it up', fr: 'Remonter le ballon' }, en: 'Brings the ball to his spot and lets the {system} set before calling the action.', fr: 'Amène le ballon à son poste et laisse le {systemfr} se mettre en place avant d’appeler l’action.' },
  push: { title: { en: 'Push the pace', fr: 'Accélérer' }, en: 'Pushes the ball up the floor before the defense is set: every second they are not back is an advantage.', fr: 'Remonte vite le ballon avant que la défense soit en place : chaque seconde où elle n’est pas repliée est un avantage.' },
  'outlet-get': { title: { en: 'Get the outlet', fr: 'Demander la relance' }, en: 'Comes to the ball-side wing to take the outlet pass from the rebounder and start the break.', fr: 'Se présente à l’aile côté ballon pour recevoir la première passe du rebondeur et lancer la contre-attaque.' },
  outlet: { title: { en: 'Outlet pass', fr: 'Première passe' }, en: 'Big man with the rebound: finds the point guard fast instead of dribbling it himself.', fr: 'Le grand au rebond trouve vite le meneur au lieu de dribbler lui-même.' },
  'outlet-look': { title: { en: 'Look for the outlet', fr: 'Chercher la relance' }, en: 'Protects the ball after the rebound and looks for {to}.', fr: 'Protège le ballon après le rebond et cherche {to}.' },
  lane: { title: { en: 'Run the lane', fr: 'Courir le couloir' }, en: 'Sprints wide in the {side} lane toward the corner: it stretches the defense and opens the middle.', fr: 'Sprinte large dans le couloir {side} vers le corner : il étire la défense et ouvre le milieu.' },
  'rim-run': { title: { en: 'Rim run', fr: 'Course vers le cercle' }, en: 'Sprints straight to the rim: if the defense does not get back, it’s a layup; if it does, the paint is occupied.', fr: 'Fonce droit au cercle : si la défense ne revient pas, c’est un lay-up ; si elle revient, la raquette est occupée.' },
  trail: { title: { en: 'Trailer', fr: 'Joueur en retard' }, en: 'Trails the play to the top: a safe outlet and a late shot or a screen when the break is stopped.', fr: 'Suit l’action jusqu’en haut : une solution sûre et un tir tardif ou un écran si la contre-attaque est stoppée.' },
  'run-floor': { title: { en: 'Run the floor', fr: 'Remonter le terrain' }, en: 'Runs to his half-court spot while the ball is inbounded.', fr: 'Court vers son poste demi-terrain pendant la remise en jeu.' },
  'inbound-get': { title: { en: 'Get the ball', fr: 'Récupérer le ballon' }, en: 'Grabs the ball under the basket to take it out quickly.', fr: 'Récupère le ballon sous le panier pour le remettre en jeu vite.' },
  inbound: { title: { en: 'Inbound', fr: 'Remise en jeu' }, en: 'Inbounds to {to}.', fr: 'Remet en jeu vers {to}.' },
  'inbound-receive': { title: { en: 'Receive the inbound', fr: 'Recevoir la remise en jeu' }, en: 'Comes to the ball to receive the inbound.', fr: 'Vient au ballon pour recevoir la remise en jeu.' },
  'press-break': { title: { en: 'Beat the press', fr: 'Casser le pressing' }, en: 'Comes back to give the ball a second outlet against the press.', fr: 'Revient offrir une deuxième solution contre le pressing.' },
  catch: { title: { en: 'Meet the pass', fr: 'Aller au ballon' }, en: 'Moves to meet the pass so no defender can jump in front of it.', fr: 'Va vers la passe pour qu’aucun défenseur ne puisse s’interposer.' },
  // ---------- ball handler ----------
  shoot: { title: { en: 'Shot', fr: 'Tir' }, en: 'Takes the {kind} with {space} m of space: about {pct}%, the best value he saw. Considered: {alts}.', fr: 'Prend le tir ({kind}) avec {space} m d’espace : environ {pct} %, la meilleure valeur qu’il a vue. Envisagé : {alts}.' },
  drive: { title: { en: 'Drive', fr: 'Pénétration' }, en: 'Attacks {dir}: the lane is {lane} m clear of defenders. Considered: {alts}.', fr: 'Attaque ({dir}) : le couloir est libre sur {lane} m. Envisagé : {alts}.' },
  'attack-closeout': { title: { en: 'Attack the closeout', fr: 'Attaquer le close-out' }, en: 'His defender is running at him: one hard dribble past the closeout before he can stop. Considered: {alts}.', fr: 'Son défenseur court vers lui : un dribble fort pour passer le close-out avant qu’il ne puisse s’arrêter. Envisagé : {alts}.' },
  'attack-advantage': { title: { en: 'Attack the advantage', fr: 'Exploiter le surnombre' }, en: 'More attackers than defenders back: attack now before the defense matches up.', fr: 'Plus d’attaquants que de défenseurs repliés : attaquer maintenant avant que la défense ne s’organise.' },
  pass: { title: { en: 'Pass', fr: 'Passe' }, en: 'Moves it to {to}, who has {space} m of space (about {pct}% from there). Considered: {alts}.', fr: 'Donne à {to}, qui a {space} m d’espace (environ {pct} % de là). Envisagé : {alts}.' },
  'pass-open': { title: { en: 'Find the open man', fr: 'Trouver l’homme seul' }, en: 'Hits {to}: his defender left him ({space} m of space). Considered: {alts}.', fr: 'Trouve {to} : son défenseur l’a lâché ({space} m d’espace). Envisagé : {alts}.' },
  kick: { title: { en: 'Kick-out', fr: 'Ressortie' }, en: '{helper} stepped in to stop the drive, so the man he left is open: kick it to {to}.', fr: '{helper} est venu stopper la pénétration, l’homme qu’il a lâché est seul : ressortie vers {to}.' },
  hold: { title: { en: 'Size up', fr: 'Jauger' }, en: 'Nothing better than what the action can create: keeps the dribble and reads the defense. Considered: {alts}.', fr: 'Rien de mieux que ce que l’action peut créer : garde son dribble et lit la défense. Envisagé : {alts}.' },
  'first-step': { title: { en: 'First step', fr: 'Premier pas' }, en: 'Explodes past his man toward the {dir}: the defender is a beat late, so the whole defense has to react.', fr: 'Démarre fort et passe son défenseur ({dir}) : celui-ci est en retard d’un temps, toute la défense doit réagir.' },
  'size-up': { title: { en: 'Size up', fr: 'Jauger' }, en: 'Reads his defender’s stance before attacking.', fr: 'Lit la position de son défenseur avant d’attaquer.' },
  layup: { title: { en: 'Layup', fr: 'Lay-up' }, en: 'Beat the defense to the rim: finishes.', fr: 'A battu la défense jusqu’au cercle : il conclut.' },
  dunk: { title: { en: 'Dunk', fr: 'Dunk' }, en: 'Nobody between him and the rim: throws it down.', fr: 'Personne entre lui et le cercle : il dunke.' },
  floater: { title: { en: 'Floater', fr: 'Floater' }, en: '{man} is waiting at the rim: floats it over the big instead of challenging him.', fr: '{man} l’attend au cercle : il lobe par-dessus le grand plutôt que de le défier.' },
  pullup: { title: { en: 'Pull-up', fr: 'Pull-up' }, en: 'The help walled off the paint: stops on a dime for the jumper.', fr: 'L’aide a fermé la raquette : il s’arrête net pour le tir.' },
  crossover: { title: { en: 'Crossover', fr: 'Crossover' }, en: '{man} cut off his line: crosses over to change direction and keep the drive alive.', fr: '{man} lui a coupé la route : crossover pour changer de direction et continuer.' },
  spin: { title: { en: 'Spin move', fr: 'Spin' }, en: '{man} is on his body: spins off the contact to keep going.', fr: '{man} est au contact : il pivote pour se dégager et continuer.' },
  retreat: { title: { en: 'Retreat dribble', fr: 'Dribble de recul' }, en: 'The drive is cut off: backs out to keep the ball and reset.', fr: 'La pénétration est coupée : il recule pour garder le ballon et relancer.' },
  'read-pnr': { title: { en: 'Read the coverage', fr: 'Lire la couverture' }, en: 'Comes off the screen and reads how they guard it: roll, pull-up or kick.', fr: 'Sort de l’écran et lit la couverture : roll, pull-up ou ressortie.' },
  // ---------- off-ball reactions ----------
  drift: { title: { en: 'Drift', fr: 'Glisser' }, en: '{driver} drives middle toward his side: he drifts to the corner, behind the help, into the driver’s passing window.', fr: '{driver} pénètre au milieu vers son côté : il glisse au corner, derrière l’aide, dans la fenêtre de passe.' },
  lift: { title: { en: 'Lift', fr: 'Remonter' }, en: '{driver} drives baseline at him: he lifts up the line so the driver can pass back out to him.', fr: '{driver} pénètre ligne de fond vers lui : il remonte pour offrir une passe en retrait.' },
  'stay-corner': { title: { en: 'Stay in the corner', fr: 'Rester au corner' }, en: 'Stays wide in the corner: if his man helps on {driver}, it’s the shortest kick-out for a three.', fr: 'Reste large au corner : si son défenseur aide sur {driver}, c’est la ressortie la plus courte pour un tir à trois points.' },
  'weak-corner': { title: { en: 'Weak-side corner', fr: 'Corner opposé' }, en: 'Holds the weak-side corner: the low man has to choose between him and the drive.', fr: 'Tient le corner opposé : l’aidier doit choisir entre lui et la pénétration.' },
  'weak-lift': { title: { en: 'Weak-side lift', fr: 'Remontée côté faible' }, en: 'Lifts on the weak side to give the driver a skip or reversal pass.', fr: 'Remonte côté faible pour offrir une passe longue ou un renversement.' },
  'fill-behind': { title: { en: 'Fill behind', fr: 'Combler derrière' }, en: 'Fills behind the drive at the top: the safety valve if the drive is stopped.', fr: 'Comble derrière la pénétration en haut : la solution de secours si elle est stoppée.' },
  dunker: { title: { en: 'Dunker spot', fr: 'Position dunker' }, en: '{driver} is coming to the rim: he slides to the dunker spot, out of the lane, ready for a dump-off if his man helps.', fr: '{driver} arrive au cercle : il glisse en position dunker, hors de la raquette, prêt pour une passe courte si son défenseur aide.' },
  relocate: { title: { en: 'Relocate', fr: 'Se replacer' }, en: 'His defender left him: he slides along the arc into the passer’s line of sight.', fr: 'Son défenseur l’a quitté : il glisse le long de l’arc dans le champ de vision du passeur.' },
  backdoor: { title: { en: 'Backdoor cut', fr: 'Coupe backdoor' }, en: '{man} is overplaying the passing lane: he cuts behind him to the rim.', fr: '{man} surprotège la ligne de passe : il coupe dans son dos vers le cercle.' },
  'basket-cut': { title: { en: 'Basket cut', fr: 'Coupe vers le cercle' }, en: '{man} turned his head to watch the ball: he cuts to the basket.', fr: '{man} regarde le ballon : il coupe vers le panier.' },
  'give-go': { title: { en: 'Give-and-go', fr: 'Une-deux' }, en: 'Passed and cut straight to the rim for the return pass.', fr: 'A passé et coupe droit au cercle pour la passe en retour.' },
  clear: { title: { en: 'Clear out', fr: 'Libérer' }, en: 'The cut did not get the ball: clears to the weak-side corner to keep the paint open.', fr: 'La coupe n’a pas reçu le ballon : il dégage au corner opposé pour laisser la raquette libre.' },
  crash: { title: { en: 'Crash the glass', fr: 'Aller au rebond' }, en: 'Shot is up: attacks the offensive rebound.', fr: 'Le tir est parti : il attaque le rebond offensif.' },
  'chase-board': { title: { en: 'Chase the rebound', fr: 'Chercher le rebond' }, en: 'Goes after the loose ball.', fr: 'Va chercher le ballon libre.' },
  'get-back': { title: { en: 'Get back', fr: 'Se replier' }, en: 'Shot is up: gets back to stop a fast break the other way (floor balance).', fr: 'Le tir est parti : il se replie pour empêcher une contre-attaque (équilibre).' },
  'watch-shot': { title: { en: 'Shot in the air', fr: 'Tir en l’air' }, en: 'Shot is up: holds his position.', fr: 'Le tir est parti : il garde sa position.' },
  // ---------- actions ----------
  'setup-screen': { title: { en: 'Set up the screen', fr: 'Préparer l’écran' }, en: 'Walks his man away from the screen so {screener} can get a clean angle on him.', fr: 'Éloigne son défenseur de l’écran pour que {screener} ait un bon angle.' },
  screen: { title: { en: 'Set the screen', fr: 'Poser l’écran' }, en: 'Sets the screen on {for}’s defender: squared up, feet set, to take him out of the play.', fr: 'Pose l’écran sur le défenseur de {for} : de face, appuis fixes, pour le sortir de l’action.' },
  'use-screen': { title: { en: 'Use the screen', fr: 'Utiliser l’écran' }, en: 'Comes off {screener} shoulder to shoulder so his defender cannot slip through.', fr: 'Sort de l’écran de {screener} épaule contre épaule pour que son défenseur ne puisse pas passer.' },
  roll: { title: { en: 'Roll', fr: 'Roll' }, en: 'Ball handler cleared him: opens to the ball and rolls hard to the rim.', fr: 'Le porteur est passé : il s’ouvre au ballon et plonge fort vers le cercle.' },
  pop: { title: { en: 'Pop', fr: 'Pop' }, en: 'Pops to the three-point line: if his man stays in the paint, it’s an open three.', fr: 'Ressort à trois points : si son défenseur reste dans la raquette, c’est un tir ouvert.' },
  slip: { title: { en: 'Slip', fr: 'Slip' }, en: 'Slips the screen before contact: the defenders were preparing for the screen, not for the cut.', fr: 'Glisse avant le contact : les défenseurs se préparaient à l’écran, pas à la coupe.' },
  'spain-screen': { title: { en: 'Spain back screen', fr: 'Écran dos Spain' }, en: 'Back-screens {man}’s defender as he drops: the roller gets free, or the screener’s man helps and he pops open.', fr: 'Pose un écran dos sur le défenseur de {man} qui recule : le rouleur se libère, ou l’autre aide et il ressort seul.' },
  'spain-pop': { title: { en: 'Pop after the Spain', fr: 'Ressortie après le Spain' }, en: 'Pops to the top after the back screen.', fr: 'Ressort en haut après l’écran dos.' },
  'dho-give': { title: { en: 'Handoff', fr: 'Handoff' }, en: 'Dribbles at {to} to hand it off and screen his defender at the same time.', fr: 'Dribble vers {to} pour lui remettre le ballon et bloquer son défenseur en même temps.' },
  'dho-take': { title: { en: 'Take the handoff', fr: 'Prendre le handoff' }, en: 'Comes to {from} at speed to take the handoff going downhill.', fr: 'Arrive vite sur {from} pour prendre le handoff lancé vers le panier.' },
  'v-cut': { title: { en: 'V-cut', fr: 'Coupe en V' }, en: 'Sells one direction, then cuts the other way to get open.', fr: 'Feinte une direction puis coupe dans l’autre pour se démarquer.' },
  'setup-cut': { title: { en: 'Set up', fr: 'Se placer' }, en: 'Goes to his starting spot for the off-ball screen.', fr: 'Va à son poste de départ pour l’écran sans ballon.' },
  curl: { title: { en: 'Come off the screen', fr: 'Sortir de l’écran' }, en: 'Comes off {screener}’s screen to the catch spot.', fr: 'Sort de l’écran de {screener} vers la zone de réception.' },
  flare: { title: { en: 'Flare', fr: 'Flare' }, en: 'Fades away from the ball off {screener}’s flare screen for a skip pass and an open shot.', fr: 'S’écarte du ballon grâce à l’écran flare de {screener} pour une passe longue et un tir ouvert.' },
  'ucla-cut': { title: { en: 'UCLA cut', fr: 'Coupe UCLA' }, en: 'Cuts off {screener}’s back screen straight to the rim.', fr: 'Coupe sur l’écran dos de {screener} droit vers le cercle.' },
  seal: { title: { en: 'Seal', fr: 'Sceller' }, en: 'After screening, seals his man for a post entry.', fr: 'Après l’écran, il scelle son défenseur pour une passe au poste.' },
  'post-seal': { title: { en: 'Post up', fr: 'Poste bas' }, en: 'Seals his man on the block and shows a target.', fr: 'Bloque son défenseur au poste bas et montre une cible.' },
  'post-entry': { title: { en: 'Post entry', fr: 'Passe au poste' }, en: 'Gets the angle on the wing to feed {to} in the post.', fr: 'Prend l’angle à l’aile pour servir {to} au poste.' },
  'iso-clear': { title: { en: 'Clear for the isolation', fr: 'Libérer l’isolation' }, en: 'Clears to the weak side to give {for} the whole side one-on-one.', fr: 'Libère le côté pour laisser {for} en un-contre-un.' },
  // ---------- defense ----------
  contain: { title: { en: 'Contain the ball', fr: 'Contenir le porteur' }, en: 'Stays between {man} and the rim at {gap} m: close enough to bother the shot, far enough not to get beaten.', fr: 'Reste entre {man} et le cercle à {gap} m : assez près pour gêner le tir, assez loin pour ne pas être battu.' },
  'pressure-ball': { title: { en: 'Pressure the ball', fr: 'Pression sur le porteur' }, en: 'Up on {man}: makes every dribble and pass hard.', fr: 'Collé à {man} : chaque dribble et chaque passe deviennent difficiles.' },
  'press-ball': { title: { en: 'Full-court pressure', fr: 'Pression tout terrain' }, en: 'Picks up {man} full court to slow the ball and steer it to the sideline.', fr: 'Prend {man} sur tout le terrain pour ralentir le ballon et l’envoyer vers la ligne de touche.' },
  chase: { title: { en: 'Beaten: chase', fr: 'Battu : poursuivre' }, en: '{man} got past him: turns and runs to recover, the help has to stop the ball.', fr: '{man} l’a passé : il se retourne et court pour revenir, l’aide doit stopper le ballon.' },
  deny: { title: { en: 'Deny', fr: 'Refuser la passe' }, en: '{man} is one pass away: hand and foot in the passing lane.', fr: '{man} est à une passe : main et pied dans la ligne de passe.' },
  'press-deny': { title: { en: 'Deny in the press', fr: 'Refus dans le pressing' }, en: 'Fronts {man} so the easy pass is not there.', fr: 'Se place devant {man} pour que la passe facile n’existe pas.' },
  guard: { title: { en: 'Guard his man', fr: 'Surveiller son joueur' }, en: 'Stays with {man}, seeing man and ball.', fr: 'Reste avec {man}, en voyant joueur et ballon.' },
  'help-side': { title: { en: 'Help side', fr: 'Côté aide' }, en: '{man} is two passes away: sags into the gap toward the ball and rim, ready to help and still able to recover.', fr: '{man} est à deux passes : il se décale vers le ballon et le cercle, prêt à aider et capable de revenir.' },
  'low-man': { title: { en: 'Low man', fr: 'Dernier défenseur (low man)' }, en: 'Lowest defender on the weak side: protects the rim against a baseline drive or a roll, while still watching {man}.', fr: 'Défenseur le plus bas côté faible : protège le cercle contre une pénétration ligne de fond ou un roll, tout en surveillant {man}.' },
  nail: { title: { en: 'Nail help', fr: 'Aide au clou' }, en: 'Sits at the nail (middle of the free-throw line): stunts at middle drives and is back on {man} in one step.', fr: 'Se place au clou (milieu de la ligne des lancers) : dissuade les pénétrations au milieu et revient sur {man} en un pas.' },
  help: { title: { en: 'Help!', fr: 'Aide !' }, en: '{man} beat his defender: he steps in front of the drive before the rim. His own man is now open, the next defender must rotate.', fr: '{man} a battu son défenseur : il se place devant la pénétration avant le cercle. Son joueur est libre, le suivant doit tourner.' },
  rotate: { title: { en: 'Rotate', fr: 'Rotation' }, en: '{helper} left {man} to stop the drive: he rotates down to take {man} (help the helper).', fr: '{helper} a lâché {man} pour stopper la pénétration : il descend prendre {man} (aider l’aidant).' },
  closeout: { title: { en: 'Closeout', fr: 'Close-out' }, en: 'The ball is flying to {man}: sprints, then chops his feet, high hand up. Arrives under control so he cannot be driven by.', fr: 'Le ballon part vers {man} : il sprinte puis raccourcit ses appuis, main haute. Il arrive contrôlé pour ne pas se faire déborder.' },
  contest: { title: { en: 'Contest', fr: 'Contester' }, en: 'Hand up on {man}’s shot.', fr: 'Main levée sur le tir de {man}.' },
  box: { title: { en: 'Box out', fr: 'Écran de rebond' }, en: 'Shot is up: finds {man}, puts his body between him and the rim, then goes for the ball.', fr: 'Le tir est parti : il trouve {man}, se place entre lui et le cercle, puis va au ballon.' },
  rebound: { title: { en: 'Rebound', fr: 'Rebond' }, en: 'Goes up for the rebound.', fr: 'Monte au rebond.' },
  'rebound-area': { title: { en: 'Rebound position', fr: 'Position de rebond' }, en: 'Moves into rebounding position.', fr: 'Se place pour le rebond.' },
  'sprint-back': { title: { en: 'Sprint back', fr: 'Repli' }, en: 'Change of possession: sprints back ahead of the ball before matching up.', fr: 'Changement de possession : il sprinte devant le ballon avant de prendre un joueur.' },
  'protect-rim': { title: { en: 'Protect the rim', fr: 'Protéger le cercle' }, en: 'First back: protects the basket until the others arrive.', fr: 'Premier replié : protège le panier en attendant les autres.' },
  'stop-ball': { title: { en: 'Stop the ball', fr: 'Stopper le ballon' }, en: 'Closest to {man} in transition: gets in front of the ball to slow it down.', fr: 'Le plus proche de {man} en transition : se place devant le ballon pour le ralentir.' },
  'match-up': { title: { en: 'Match up', fr: 'Prendre un joueur' }, en: 'Picks up the nearest open man ({man}).', fr: 'Prend le joueur libre le plus proche ({man}).' },
  'over-screen': { title: { en: 'Over the screen', fr: 'Passer au-dessus de l’écran' }, en: 'Fights over {screener}’s screen to stay attached to {man}’s hip.', fr: 'Passe au-dessus de l’écran de {screener} pour rester collé à la hanche de {man}.' },
  drop: { title: { en: 'Drop coverage', fr: 'Couverture drop' }, en: 'Drops back in front of {man}, level with the ball: protects the rim and the roll by {screener}, gives up the pull-up.', fr: 'Recule devant {man}, à hauteur du ballon : protège le cercle et le roll de {screener}, concède le pull-up.' },
  switch: { title: { en: 'Switch', fr: 'Changement' }, en: 'The screen came, so the two defenders swap: he now takes {man}. No gap, no chasing.', fr: 'L’écran arrive, les deux défenseurs échangent : il prend maintenant {man}. Pas d’espace, pas de poursuite.' },
  hedge: { title: { en: 'Hedge', fr: 'Hedge' }, en: 'Jumps out into {man}’s path for a moment to stop him turning the corner, then recovers.', fr: 'Sort sur la trajectoire de {man} un instant pour l’empêcher de déborder, puis revient.' },
  'recover-roller': { title: { en: 'Recover to the roller', fr: 'Revenir sur le rouleur' }, en: 'The hedge did its job: sprints back to {man} rolling to the rim.', fr: 'Le hedge a fait son travail : il revient en sprint sur {man} qui plonge.' },
  trap: { title: { en: 'Trap', fr: 'Prise à deux' }, en: 'Two on the ball: takes {man}’s vision away and forces a pass out of the trap.', fr: 'À deux sur le ballon : il retire la vision de {man} et force une passe sous pression.' },
  ice: { title: { en: 'ICE', fr: 'ICE' }, en: 'Sits on the screen side: {man} cannot use the screen and is forced to the sideline.', fr: 'Se place côté écran : {man} ne peut pas utiliser l’écran et est poussé vers la ligne de touche.' },
  'ice-big': { title: { en: 'ICE (big)', fr: 'ICE (grand)' }, en: 'Drops toward the sideline to meet {man} where the ICE sends him.', fr: 'Recule vers la ligne de touche pour attendre {man} là où l’ICE l’envoie.' },
  'zone-shift': { title: { en: 'Zone shift', fr: 'Déplacement de zone' }, en: 'Plays the {zone}: shifts with the ball to cover his area ({slot}).', fr: 'Joue la {zonefr} : se déplace avec le ballon pour couvrir sa zone ({slot}).' },
  'zone-ball': { title: { en: 'Zone: ball in my area', fr: 'Zone : ballon dans ma zone' }, en: 'The ball is in his area of the {zone}: he takes {man}.', fr: 'Le ballon est dans sa zone de la {zonefr} : il prend {man}.' },
  'zone-help': { title: { en: 'Zone help', fr: 'Aide en zone' }, en: '{man} is driving into the zone: the nearest defenders collapse on him.', fr: '{man} pénètre dans la zone : les défenseurs les plus proches resserrent sur lui.' },
};

const fill = (s: string, v: Record<string, string | number> = {}) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => {
    const x = v[k];
    if (x === undefined || x === '') return '…';
    if (k === 'side' || k === 'dir') return String(x);
    return String(x);
  });

export function explain(why: Why, lang: 'en' | 'fr'): { title: string; text: string } {
  const t = T[why.key] ?? BRAIN_TEXT[why.key];
  if (!t) return { title: why.key, text: '' };
  const vars = { ...(why.vars ?? {}) };
  if (lang === 'fr') {
    if (vars.side === 'left') vars.side = 'gauche';
    if (vars.side === 'right') vars.side = 'droit';
    if (vars.dir === 'baseline') vars.dir = 'côté ligne de fond';
    if (vars.dir === 'middle') vars.dir = 'vers le milieu';
    if (typeof vars.alts === 'string') vars.alts = vars.alts.replace(/pass /g, 'passe ').replace(/drive left/g, 'pénétrer à gauche').replace(/drive right/g, 'pénétrer à droite').replace(/shoot/g, 'tirer').replace(/hold/g, 'garder');
    const kinds: Record<string, string> = { rim: 'près du cercle', floater: 'floater', mid: 'mi-distance', three: 'à trois points' };
    if (typeof vars.kind === 'string') vars.kind = kinds[vars.kind] ?? vars.kind;
  } else {
    if (vars.dir === 'baseline') vars.dir = 'baseline';
    if (vars.dir === 'middle') vars.dir = 'middle';
    const kinds: Record<string, string> = { rim: 'shot at the rim', floater: 'floater', mid: 'mid-range jumper', three: 'three' };
    if (typeof vars.kind === 'string') vars.kind = kinds[vars.kind] ?? vars.kind;
  }
  return { title: t.title[lang], text: fill(t[lang], vars) };
}
