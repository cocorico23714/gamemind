/**
 * The post game: post-up, post split and duck-in.
 *
 * How it is played:
 *
 * 1. SEAL. The big gets to the block, low and wide, his defender on his back, and shows a
 *    target hand. The feeder dribbles to the wing below the free-throw line: from there
 *    the pass has an angle the defender cannot reach.
 *    Defense: the post defender plays behind (and leans on one side), or fronts him;
 *    a front needs the weak-side low man behind for the lob.
 *
 * 2. ENTRY. A bounce pass away from the defender (a lob over a front).
 *
 * 3. WORK. The big feels where his defender leans and chooses:
 *      he leans on the high side      → drop step to the baseline;
 *      he leans on the baseline side  → jump hook in the middle;
 *      he is a shot blocker           → up-and-under;
 *      he is slow and plays off       → face up and shoot;
 *      a guard digs at the ball       → kick it out to that guard's man;
 *      a second defender doubles      → pass out of the double to the man he left.
 *    Around him: the weak wing cuts at 45 degrees when heads turn; in the post split the
 *    feeder screens for a teammate, who cuts off the post.
 */
import { clamp, dist, distToRim } from '@/engine/court';
import type { Bi, Vec2 } from '@/engine/types';
import { RIM, holder, posA, say, toward, type World } from '@/sim/core';
import { startDribble, startShot, type Finish } from '@/sim/game';
import { execute, handlerOptions } from '@/sim/offense';
import { decide, toChoices, type RawOpt } from '../decide';
import { lowMan } from '../measure';
import { register, type Choice, type Ctx, type Intent } from '../play';

const V = (x: number, z: number): Vec2 => ({ x, z });
const name = (w: World, id: string) => `#${w.byId[id].def.number} ${w.byId[id].def.name.split(' ').slice(-1)[0]}`;
const defSide = (w: World) => (w.offense === 'A' ? 'B' : 'A');
const defBoard = (w: World) => w.board[defSide(w)] as { man?: Record<string, string>; mismatch?: { big: string; small: string } };
const I = (to: Vec2, why: Intent['why'], gait: Intent['gait'] = 'run', face: Intent['face'] = 'ball', pose?: Intent['pose']): Intent => ({ to, why, gait, face, pose });

const MOVES: Record<string, { finish: Finish; label: Bi }> = {
  dropstep: { finish: 'dropstep', label: { en: 'Drop step to the baseline', fr: 'Drop step vers la ligne de fond' } },
  hook: { finish: 'hook', label: { en: 'Jump hook in the middle', fr: 'Bras roulé dans l’axe' } },
  upunder: { finish: 'upunder', label: { en: 'Up-and-under', fr: 'Feinte et passage dessous' } },
  faceup: { finish: 'faceup', label: { en: 'Face up and shoot', fr: 'Se tourner et tirer' } },
};

register({
  id: 'postup',
  family: 'post',
  name: { en: 'Post play', fr: 'Jeu au poste' },
  variants: {
    post: { en: 'Post-up', fr: 'Jeu au poste' },
    split: { en: 'Post split', fr: 'Split au poste' },
    duckin: { en: 'Duck-in', fr: 'Duck-in' },
  },
  spec: {
    summary: {
      en: 'A big receives the ball near the basket with his back to it, reads how he is defended and scores or passes out.',
      fr: 'Un intérieur reçoit près du panier, dos au cercle, lit comment il est défendu, puis marque ou ressort le ballon.',
    },
    roles: {
      POST: { en: 'Post player: seals, catches, feels the defender and picks his move.', fr: 'Poste : scelle, reçoit, sent le défenseur et choisit son geste.' },
      FEED: { en: 'Feeder: gets the passing angle on the wing and passes away from the defender.', fr: 'Passeur : prend l’angle de passe sur l’aile et sert à l’opposé du défenseur.' },
    },
    defenseRoles: {
      PD: { en: 'Post defender: behind and leaning, or in front.', fr: 'Défenseur du poste : derrière en s’appuyant, ou devant.' },
      DIG: { en: 'Digger: the feeder’s man swipes at the ball and goes back.', fr: 'Dig : le défenseur du passeur vient gêner le ballon puis repart.' },
      DOUBLE: { en: 'Double: a second defender comes from the baseline side.', fr: 'Prise à deux : un second défenseur arrive côté ligne de fond.' },
    },
    steps: [
      { id: 'setup', title: { en: 'Seal', fr: 'Sceller' }, text: { en: 'Big on the block, feeder on the wing.', fr: 'Intérieur au bloc, passeur sur l’aile.' } },
      { id: 'entry', title: { en: 'Entry pass', fr: 'Passe d’entrée' }, text: { en: 'Bounce pass away from the defender, or a lob over a front.', fr: 'Passe à terre à l’opposé du défenseur, ou lob par-dessus un défenseur placé devant.' } },
      { id: 'work', title: { en: 'Work', fr: 'Jouer' }, text: { en: 'Read the defender, then score or pass out.', fr: 'Lire le défenseur, puis marquer ou ressortir.' } },
    ],
    coverages: {
      behind: { en: 'Behind: between the post and the rim, leaning on one side.', fr: 'Derrière : entre le poste et le cercle, en s’appuyant d’un côté.' },
      front: { en: 'Front: between the ball and the post; the low man covers the lob.', fr: 'Devant : entre le ballon et le poste ; le dernier défenseur couvre le lob.' },
    },
    reads: [
      { en: 'Leans high → drop step. Leans low → hook.', fr: 'S’appuie en haut → drop step. S’appuie en bas → bras roulé.' },
      { en: 'Dig or double → pass to the man they left.', fr: 'Dig ou prise à deux → passe au joueur lâché.' },
    ],
  },

  cast(w, variant, H) {
    const offs = w.agents.filter((a) => a.side === w.offense && a.id !== H);
    const B = defBoard(w);
    const bigs = offs.filter((a) => a.def.pos === 'C' || a.def.pos === 'PF').sort((a, b) => b.def.attrs.finishing - a.def.attrs.finishing);
    const post = (B.mismatch && offs.find((a) => a.id === B.mismatch!.big)) || bigs[0];
    if (!post) return null;
    const side = Math.sign(posA(w, post.id).x) || Math.sign(posA(w, H).x) || 1;
    const roles: Record<string, string> = { FEED: H, POST: post.id };
    if (variant === 'split') {
      const wing = offs.filter((a) => a.id !== post.id && a.def.pos !== 'C' && a.def.pos !== 'PF').sort((a, b) => dist(posA(w, a.id), V(side * 2.4, 8.8)) - dist(posA(w, b.id), V(side * 2.4, 8.8)))[0];
      if (wing) roles.SPL = wing.id;
    }
    return { roles, droles: {}, side, coverage: 'behind', data: {} };
  },

  first: 'setup',

  steps: {
    setup(c) {
      const { w, P } = c;
      const s = P.side;
      const H = holder(w);
      if (H !== P.roles.FEED) return c.end();
      startDribble(w);
      const duck = P.variant === 'duckin';
      const block = duck ? V(-s * 2.3, 2.7) : V(s * 2.5, 3.0);
      const feedSpot = duck ? V(s * 1.7, 9.0) : V(s * 5.7, 5.6);
      const pd = c.M.rel[P.roles.POST]?.man;
      if (pd) P.droles.PD = pd;
      if (!P.data.said) {
        P.data.said = true;
        const sys = w.cfg.teams[defSide(w)].defense;
        const small = pd ? w.byId[P.roles.POST].def.heightCm - w.byId[pd].def.heightCm >= 12 : false;
        P.coverage = sys.startsWith('zone') ? 'zone' : !duck && (sys === 'pressure' || sys === 'press' || small) ? 'front' : 'behind';
        say(w, { en: `${w.cfg.teams[w.offense].name.en}: ${duck ? 'duck-in' : 'post-up'} for ${name(w, P.roles.POST)}.`, fr: `${w.cfg.teams[w.offense].name.fr} : ${duck ? 'duck-in' : 'jeu au poste'} pour ${name(w, P.roles.POST)}.` }, 'off');
      }
      const pp = c.pos('POST');
      const fp = c.pos('FEED');
      const ducking = duck && !!P.data.duckAt;
      const target = ducking ? V(s * 0.5, 2.3) : block;
      const near = dist(pp, target) < 0.75;
      c.O('POST', I(target, { key: ducking ? 'post-duck-in' : 'post-seal', vars: { man: pd ? name(w, pd) : '' } }, ducking ? 'sprint' : 'run', 'ball', near ? 'post' : undefined));
      c.O('FEED', I(feedSpot, { key: 'post-entry-angle', vars: { post: name(w, P.roles.POST) } }, 'jog', 'rim'));
      if (P.roles.SPL) c.O('SPL', I(V(s * 2.4, 8.8), { key: 'post-spot', vars: { post: name(w, P.roles.POST) } }, 'jog'));
      defendPost(c, pp, fp);
      const feedReady = dist(fp, feedSpot) < 1.0;
      if (duck && near && feedReady && !P.data.duckAt && c.el > 0.6) {
        // Step across his defender's face and seal him under the rim.
        P.data.duckAt = w.t;
        c.say('POST', { en: 'Duck in', fr: 'Duck-in' });
        return;
      }
      if (near && feedReady && c.el > 0.6 && (!duck || ducking)) {
        c.say('POST', { en: 'Ball!', fr: 'Ballon !' });
        return c.to('entry');
      }
      if (c.el > 6) c.end();
    },

    entry(c) {
      const { w, P } = c;
      const H = holder(w);
      if (H !== P.roles.FEED) return c.end();
      startDribble(w);
      const post = P.roles.POST;
      const pp = c.pos('POST');
      const fp = c.pos('FEED');
      const duck = P.variant === 'duckin';
      c.O('POST', I(pp, { key: duck ? 'post-duck-in' : 'post-seal', vars: { man: P.droles.PD ? name(w, P.droles.PD) : '' } }, 'walk', 'ball', 'post'));
      if (P.roles.SPL) c.O('SPL', I(c.pos('SPL'), { key: 'post-spot', vars: { post: name(w, post) } }, 'walk'));
      defendPost(c, pp, fp);
      const feeder = w.byId[P.roles.FEED];
      // The play is called for the post: the feeder looks there first.
      const opts = handlerOptions(w, feeder, { hold: -0.1, drive: -0.25, shoot: -0.1 }) as RawOpt[];
      for (const x of opts) if (x.kind === 'pass') x.ev -= 0.12;
      const front = P.coverage === 'front';
      const lobHelp = !!P.droles.LOW && dist(posA(w, P.droles.LOW), pp) < 2.2;
      const pd = P.droles.PD;
      const size = pd ? clamp((w.byId[post].def.heightCm - w.byId[pd].def.heightCm) / 100, -0.1, 0.25) : 0;
      let o = opts.find((x) => x.kind === 'pass' && x.to === post);
      if (!o) {
        o = { kind: 'pass', to: post, ev: 0, why: { key: 'pass', vars: { risk: '0.12', space: '1.0' } } };
        opts.push(o);
      }
      o.ev = Math.max(o.ev, duck ? 1.25 : front ? (lobHelp ? 0.8 : 1.15) : 1.1 + size);
      const read: Bi = front
        ? { en: `${name(w, pd!)} fronts the post: he stands between the ball and ${name(w, post)}. ${lobHelp ? 'A helper waits behind for the lob.' : 'Nobody is behind for the lob.'}`, fr: `${name(w, pd!)} défend devant : il se place entre le ballon et ${name(w, post)}. ${lobHelp ? 'Un défenseur attend derrière pour le lob.' : 'Personne derrière pour le lob.'}` }
        : duck
          ? { en: `${name(w, post)} stepped across his defender and sealed him under the rim.`, fr: `${name(w, post)} est passé devant son défenseur et l’a scellé sous le cercle.` }
          : { en: `${name(w, post)} has his defender on his back at the block and shows a target hand.`, fr: `${name(w, post)} a son défenseur dans le dos au bloc et montre une main cible.` };
      const choices = toChoices(w, feeder.id, opts, (x) =>
        x.kind === 'pass' && x.to === post
          ? {
              label: front ? { en: `Lob over the front to ${name(w, post)}`, fr: `Lob par-dessus le défenseur vers ${name(w, post)}` } : { en: `Feed the post: ${name(w, post)}`, fr: `Servir le poste : ${name(w, post)}` },
              pass: front || duck ? 'lob' : 'bounce',
              detail: front ? { en: 'Over the top, toward the rim: only if nobody waits behind.', fr: 'Par-dessus, vers le cercle : seulement si personne n’attend derrière.' } : { en: 'A bounce pass to the hand away from his defender.', fr: 'Une passe à terre vers la main à l’opposé de son défenseur.' },
            }
          : {},
      );
      const pick = decide(w, feeder.id, read, choices, `${P.t0.toFixed(2)}:post-entry`);
      if (!pick) {
        c.O('FEED', I(fp, { key: 'post-entry-angle', vars: { post: name(w, post) } }, 'walk', 'rim'));
        return;
      }
      const raw: RawOpt = { kind: pick.kind === 'move' ? 'hold' : pick.kind, ev: pick.ev, to: pick.to, side: pick.side, why: { key: pick.kind === 'pass' ? 'pass' : pick.kind, vars: {} } };
      const match = handlerOptions(w, feeder).find((x) => x.kind === raw.kind && x.to === raw.to && x.side === raw.side);
      execute(w, c.r, feeder, (match ?? raw) as never, opts as never, pick.pass);
      if (pick.kind === 'pass' && pick.to === post) c.to('work');
      else c.end();
    },

    work(c) {
      const { w, P } = c;
      const s = P.side;
      const post = P.roles.POST;
      const H = holder(w);
      const pp = c.pos('POST');
      const pd = P.droles.PD;
      // The feeder: split action, or stay as the kick-out.
      split(c);
      if (w.ball.mode === 'pass') {
        if (w.ball.to !== post) return c.end();
        return;
      }
      if (w.ball.mode !== 'held' || H !== post) return c.end();
      if (P.data.caughtAt === undefined) {
        P.data.caughtAt = w.t;
        // Where his defender leans, and whether a second defender comes.
        // Where his defender is: on his high shoulder, on his baseline shoulder, or a step off him.
        const roll = w.rand();
        P.data.lean = roll < 0.2 ? 'off' : roll < 0.6 ? 'high' : 'low';
        const fin = w.byId[post].def.attrs.finishing;
        const B = defBoard(w);
        P.data.double = P.coverage !== 'zone' && (B.mismatch?.big === post || fin >= 84) && w.rand() < 0.4;
      }
      const since = w.t - Number(P.data.caughtAt);
      const lean = P.data.lean as 'high' | 'low' | 'off';
      // Back him down.
      c.O('POST', I(since < 0.9 ? toward(pp, RIM, 0.5) : pp, { key: 'post-backdown', vars: { man: pd ? name(w, pd) : '' } }, 'walk', 'rim', 'post'));
      if (P.coverage !== 'zone') {
        if (pd) {
          const wall = toward(pp, RIM, lean === 'off' ? 1.25 : 0.62);
          c.D(pd, I(V(wall.x, wall.z + (lean === 'high' ? 0.32 : lean === 'low' ? -0.28 : 0)), { key: lean === 'high' ? 'post-lean-high' : lean === 'low' ? 'post-lean-low' : 'post-play-off', vars: { man: name(w, post) } }, 'slide', 'ball'));
        }
        // Dig from the feeder's man.
        const dig = c.M.rel[P.roles.FEED]?.man;
        if (dig && since > 0.15 && since < 0.95 && !P.data.double) {
          P.droles.DIG = dig;
          P.data.dug = true;
          c.D(dig, I(toward(c.pos('FEED'), pp, 1.9), { key: 'post-dig', vars: { man: name(w, post) } }, 'run', 'ball'));
        }
        if (P.data.double) {
          const dbl = P.droles.DOUBLE ?? lowMan(w, c.M, [pd ?? '']) ?? undefined;
          if (dbl) {
            if (!P.droles.DOUBLE) {
              P.droles.DOUBLE = dbl;
              c.say(dbl, { en: 'Double!', fr: 'À deux !' }, 'def');
            }
            c.D(dbl, I(V(pp.x - Math.sign(pp.x) * 0.2, Math.max(0.7, pp.z - 0.85)), { key: 'post-double', vars: { man: name(w, post) } }, 'sprint', 'ball'));
          }
        }
      }
      if (since < 0.95) return;
      // The read.
      const me = w.byId[post];
      const A = me.def.attrs;
      const pdd = pd ? w.byId[pd].def : null;
      const size = pdd ? clamp((me.def.heightCm - pdd.heightCm) / 60, -0.1, 0.2) : 0;
      const dbl = P.data.double ? 0.15 : 0;
      const pOf: Record<string, number> = {
        dropstep: clamp(0.28 + A.finishing * 0.0025 + (lean === 'high' ? 0.2 : lean === 'low' ? -0.12 : -0.04) - dbl + size, 0.12, 0.8),
        hook: clamp(0.26 + A.finishing * 0.0022 + (lean === 'low' ? 0.14 : lean === 'high' ? -0.06 : -0.02) - dbl * 0.8 + size, 0.12, 0.74),
        upunder: clamp(0.25 + A.finishing * 0.002 + (pdd && pdd.attrs.rimProtect >= 75 && lean !== 'off' ? 0.15 : 0) - dbl + size, 0.12, 0.74),
        faceup: clamp(0.24 + A.mid * 0.0026 + (lean === 'off' ? 0.26 : 0) + (pdd && pdd.attrs.speed < 66 ? 0.04 : 0) - dbl * 0.5, 0.1, 0.7),
      };
      const detail: Record<string, Bi> = {
        dropstep: lean === 'high' ? { en: 'His defender leans on the high side: the baseline is open.', fr: 'Son défenseur s’appuie côté haut : la ligne de fond est ouverte.' } : { en: 'His defender sits on the baseline side: he is waiting for this.', fr: 'Son défenseur tient le côté ligne de fond : il attend ce geste.' },
        hook: lean === 'low' ? { en: 'His defender sits on the baseline side: the middle is open.', fr: 'Son défenseur tient le côté ligne de fond : l’axe est ouvert.' } : { en: 'His defender leans on the high side: the hook goes into him.', fr: 'Son défenseur s’appuie côté haut : le bras roulé part vers lui.' },
        upunder: pdd && pdd.attrs.rimProtect >= 75 ? { en: 'A shot blocker: make him jump first, then step under his arms.', fr: 'Un contreur : le faire sauter d’abord, puis passer sous ses bras.' } : { en: 'This defender stays down on fakes.', fr: 'Ce défenseur ne saute pas sur les feintes.' },
        faceup: lean === 'off' ? { en: 'His defender plays a step off him: turn, face the basket and shoot in the space.', fr: 'Son défenseur reste à un pas : se tourner face au panier et tirer dans l’espace.' } : { en: 'His defender is on his body: no room to turn and shoot.', fr: 'Son défenseur est au contact : pas d’espace pour se tourner et tirer.' },
      };
      const choices: Choice[] = Object.entries(MOVES).map(([k, m]) => ({ id: `move-${k}`, kind: 'move' as const, move: k, label: m.label, detail: detail[k], ev: pOf[k] * 2 }));
      const opts = handlerOptions(w, me, { hold: -0.4 }) as RawOpt[];
      const doubler = P.droles.DOUBLE;
      const leftBy = doubler ? c.M.rel[doubler]?.man : undefined;
      for (const ch of toChoices(w, post, opts.filter((o) => o.kind === 'pass'), (o) =>
        o.to === leftBy
          ? { label: { en: `Out of the double to ${name(w, o.to!)}`, fr: `Sortir de la prise à deux vers ${name(w, o.to!)}` }, pass: 'skip' }
          : o.to === P.roles.FEED && P.data.dug
            ? { label: { en: `Kick out to ${name(w, o.to!)}: his man dug at the ball`, fr: `Ressortir sur ${name(w, o.to!)} : son défenseur est venu gêner` }, pass: 'kick' }
            : {},
      ))
        choices.push(ch);
      const read: Bi = {
        en: `${name(w, post)} has it on the block. ${pd ? (lean === 'off' ? `${name(w, pd)} plays a step off him.` : `${name(w, pd)} leans on the ${lean === 'high' ? 'high' : 'baseline'} side.`) : ''}${P.data.double ? ' A second defender is coming to double.' : P.data.dug ? ' A guard dug at the ball.' : ''}`,
        fr: `${name(w, post)} l’a au bloc. ${pd ? (lean === 'off' ? `${name(w, pd)} reste à un pas de lui.` : `${name(w, pd)} s’appuie côté ${lean === 'high' ? 'haut' : 'ligne de fond'}.`) : ''}${P.data.double ? ' Un second défenseur arrive en prise à deux.' : P.data.dug ? ' Un arrière est venu gêner le ballon.' : ''}`,
      };
      const pick = decide(w, post, read, choices, `${P.t0.toFixed(2)}:post-move`);
      if (!pick) return;
      if (pick.kind === 'move' && pick.move) {
        c.say('POST', MOVES[pick.move].label);
        startShot(w, c.r, post, false, MOVES[pick.move].finish, pOf[pick.move]);
      } else {
        const raw = opts.find((o) => o.kind === 'pass' && o.to === pick.to) ?? opts[0];
        execute(w, c.r, me, raw as never, opts as never, pick.pass);
      }
      c.to('flow');
    },

    flow(c) {
      split(c);
      if (c.el > 0.8 || c.w.ball.mode === 'shot') c.end();
    },
  },

  spacing(c, a) {
    const { w, P } = c;
    const s = P.side;
    const duck = P.variant === 'duckin';
    const others = w.agents.filter((x) => x.side === w.offense && !Object.values(P.roles).includes(x.id)).map((x) => x.id);
    const k = others.indexOf(a.id);
    if (k < 0) return null;
    const spots = duck ? [V(s * 6.7, 1.3), V(-s * 6.7, 1.3), V(-s * 5.3, 6.3)] : [V(-s * 5.2, 6.4), V(-s * 6.7, 1.3), V(s * 2.2, 8.9)];
    const spot = spots[k % spots.length];
    // The weak wing cuts at 45 degrees once the post has the ball and heads turn to it.
    if (!duck && k === 0 && P.step === 'work' && P.data.caughtAt !== undefined && !P.data.cutDone) {
      const since = w.t - Number(P.data.caughtAt);
      const rimSpot = V(-s * 0.9, 2.1);
      if (since > 0.35) {
        if (dist(posA(w, a.id), rimSpot) < 0.9 || since > 2.2) P.data.cutDone = true;
        return I(rimSpot, { key: 'forty-five-cut', vars: { post: name(w, P.roles.POST) } }, 'sprint');
      }
    }
    return I(spot, { key: 'post-spot', vars: { post: name(w, P.roles.POST) } }, dist(posA(w, a.id), spot) > 3 ? 'run' : 'jog');
  },
});

/** Before the catch: behind, or in front with the low man covering the lob. */
function defendPost(c: Ctx, pp: Vec2, fp: Vec2) {
  const { w, P } = c;
  const pd = P.droles.PD;
  if (!pd || P.coverage === 'zone') return;
  const post = P.roles.POST;
  if (P.coverage === 'front') {
    c.D(pd, I(toward(pp, fp, 0.7), { key: 'post-front', vars: { man: name(w, post) } }, 'run', 'ball'));
    const low = P.droles.LOW ?? lowMan(w, c.M, [pd]) ?? undefined;
    if (low) {
      P.droles.LOW = low;
      c.D(low, I(toward(pp, RIM, Math.min(1.1, distToRim(pp) * 0.6)), { key: 'post-lob-help', vars: { man: name(w, post) } }, 'run', 'ball'));
    }
  } else c.D(pd, I(toward(pp, RIM, 0.7), { key: 'post-behind', vars: { man: name(w, post) } }, 'run', 'ball'));
}

/** Post split: the feeder screens for a teammate, who cuts off the post; then the feeder pops back. */
function split(c: Ctx) {
  const { w, P } = c;
  const s = P.side;
  if (!P.roles.SPL || P.data.caughtAt === undefined) return;
  const since = w.t - Number(P.data.caughtAt);
  const feed = P.roles.FEED;
  const spl = P.roles.SPL;
  const H = holder(w);
  const screenAt = V(s * 3.9, 7.4);
  if (H !== feed && !(w.ball.mode === 'pass' && w.ball.to === feed)) {
    if (since < 1.5) c.O(feed, I(screenAt, { key: 'post-split-screen', vars: { for: name(w, spl) } }, 'run', posA(w, spl), dist(posA(w, feed), screenAt) < 0.7 ? 'screen' : undefined));
    else c.O(feed, I(V(s * 5.8, 6.2), { key: 'post-split-pop', vars: { post: name(w, P.roles.POST) } }, 'run'));
  }
  if (H !== spl && !(w.ball.mode === 'pass' && w.ball.to === spl) && since > 0.45 && since < 2.4) c.O(spl, I(V(s * 1.3, 3.9), { key: 'post-split-cut', vars: { screener: name(w, feed) } }, 'sprint'));
}
