/**
 * Reads and decisions.
 *
 * Every time a player must choose (a catch, the read off a screen, help arriving on a drive)
 * the options are listed with the model's expected points. In explore mode the simulation
 * stops there and the user chooses; otherwise the model chooses, with the read quality of
 * the team's level (or perfectly, for the "model's way" replay).
 */
import { distToRim } from '@/engine/court';
import type { Bi } from '@/engine/types';
import { brain, posA, type World } from '@/sim/core';
import type { Choice, Decision } from './play';

export interface Explore {
  on: boolean;
  /** Model plays every read perfectly (best expected points). */
  perfect?: boolean;
  pending?: Decision & { key: string };
  forced?: { key: string; id: string };
  asked: Record<string, true>;
  passNo: number;
  history: { key: string; choice: string; best: string; t: number }[];
}

type WithExplore = World & { explore?: Explore };
export const exploreOf = (w: World) => (w as WithExplore).explore;
export function setExplore(w: World, e: Explore | undefined) {
  (w as WithExplore).explore = e;
}

/**
 * Ask for a decision. Returns the chosen option, or null when the simulation must wait
 * for the user (explore mode). `key` identifies this read so it is asked once.
 */
export function decide(w: World, who: string, read: Bi, options: Choice[], key: string): Choice | null {
  if (!options.length) return null;
  const sorted = [...options].sort((a, b) => b.ev - a.ev);
  const best = sorted[0];
  const E = exploreOf(w);
  if (E?.on) {
    if (E.forced && E.forced.key === key) {
      const pick = options.find((o) => o.id === E.forced!.id) ?? best;
      E.forced = undefined;
      E.asked[key] = true;
      E.history.push({ key, choice: pick.id, best: best.id, t: w.t });
      if (pick.kind === 'pass') E.passNo++;
      return pick;
    }
    if (E.asked[key]) return null;
    if (!E.pending) E.pending = { key, t: w.t, who, read, options: sorted, best: best.id, passNo: E.passNo };
    return null;
  }
  if (E?.perfect) {
    if (best.kind === 'pass') E.passNo++;
    E.history.push({ key, choice: best.id, best: best.id, t: w.t });
    return best;
  }
  // The model at the team's level: noise on the estimate, misreads between close options.
  const br = brain(w, w.byId[who]);
  const scored = options.map((o) => ({ o, s: o.ev + (w.rand() - 0.5) * br.noise * 2 }));
  scored.sort((a, b) => b.s - a.s);
  if (scored.length > 1 && scored[1].o.ev > scored[0].o.ev - 0.14 && w.rand() > br.find) return scored[1].o;
  return scored[0].o;
}

/** Is the user being asked right now? Players hold while he thinks. */
export const waiting = (w: World) => !!exploreOf(w)?.pending;

/* ---------------- labels ---------------- */

const name = (w: World, id: string) => {
  const d = w.byId[id].def;
  return `#${d.number} ${d.name.split(' ').slice(-1)[0]}`;
};

const KIND: Record<string, Bi> = {
  rim: { en: 'layup at the rim', fr: 'lay-up au cercle' },
  floater: { en: 'floater', fr: 'floater' },
  mid: { en: 'mid-range jumper', fr: 'tir mi-distance' },
  three: { en: 'three', fr: 'tir à 3 points' },
};

export function regionWord(p: { x: number; z: number }): Bi {
  const ax = Math.abs(p.x);
  if (distToRim(p) < 2.2) return { en: 'at the rim', fr: 'près du cercle' };
  if (ax > 5.6 && p.z < 3.3) return { en: 'in the corner', fr: 'dans le corner' };
  if (ax > 3.6) return { en: 'on the wing', fr: 'sur l’aile' };
  if (p.z > 7) return { en: 'up top', fr: 'en tête de raquette' };
  return { en: 'at the elbow', fr: 'au coude' };
}

export interface RawOpt {
  kind: 'shoot' | 'drive' | 'pass' | 'hold';
  ev: number;
  to?: string;
  side?: 'baseline' | 'middle' | 'left' | 'right';
  why: { key: string; vars?: Record<string, string | number> };
}

/** Turn the engine's scored options into labelled choices. */
export function toChoices(w: World, who: string, opts: RawOpt[], extra: (o: RawOpt) => Partial<Choice> = () => ({})): Choice[] {
  const out: Choice[] = [];
  for (const o of opts) {
    const x = extra(o);
    if (o.kind === 'shoot') {
      const k = String(o.why.vars?.kind ?? 'mid');
      const pct = o.why.vars?.pct ?? '';
      out.push({
        id: 'shoot',
        kind: 'shoot',
        ev: o.ev,
        label: { en: `Shoot: ${KIND[k]?.en ?? k}`, fr: `Tirer : ${KIND[k]?.fr ?? k}` },
        detail: { en: `About ${pct}% from here with ${o.why.vars?.space ?? '?'} m of space.`, fr: `Environ ${pct} % d’ici avec ${o.why.vars?.space ?? '?'} m d’espace.` },
        ...x,
      });
    } else if (o.kind === 'drive') {
      const dir = o.side ?? 'middle';
      const D: Record<string, Bi> = {
        baseline: { en: 'Drive baseline', fr: 'Pénétrer côté ligne de fond' },
        middle: { en: 'Drive middle', fr: 'Pénétrer au milieu' },
        left: { en: 'Drive left', fr: 'Pénétrer à gauche' },
        right: { en: 'Drive right', fr: 'Pénétrer à droite' },
      };
      const lane = Number(o.why.vars?.lane ?? 0);
      out.push({
        id: `drive-${dir}`,
        kind: 'drive',
        side: dir,
        ev: o.ev,
        label: D[dir],
        detail:
          lane > 1.6
            ? { en: 'The lane is open: get downhill and make the defense help.', fr: 'Le couloir est libre : attaquer le cercle et forcer l’aide.' }
            : { en: 'A defender is in the lane: expect help to come.', fr: 'Un défenseur ferme le couloir : l’aide va arriver.' },
        ...x,
      });
    } else if (o.kind === 'pass') {
      const to = o.to!;
      const tp = posA(w, to);
      const sp = Number(o.why.vars?.space ?? 0);
      const risk = Number(o.why.vars?.risk ?? 0);
      const where = regionWord(tp);
      out.push({
        id: `pass-${to}`,
        kind: 'pass',
        to,
        ev: o.ev,
        label: { en: `Pass to ${name(w, to)} ${where.en}`, fr: `Passe à ${name(w, to)} ${where.fr}` },
        detail:
          risk > 0.22
            ? { en: `Open (${sp.toFixed(1)} m), but a defender sits in the passing lane: risky.`, fr: `Libre (${sp.toFixed(1)} m), mais un défenseur est sur la ligne de passe : risqué.` }
            : sp > 3
            ? { en: `Wide open (${sp.toFixed(1)} m): his defender left him.`, fr: `Seul (${sp.toFixed(1)} m) : son défenseur l’a lâché.` }
            : sp > 1.6
              ? { en: `Open enough to catch and decide (${sp.toFixed(1)} m).`, fr: `Assez libre pour recevoir et décider (${sp.toFixed(1)} m).` }
              : { en: `Guarded closely (${sp.toFixed(1)} m): the defense is set there.`, fr: `Bien défendu (${sp.toFixed(1)} m) : la défense est en place.` },
        ...x,
      });
    } else {
      out.push({
        id: 'hold',
        kind: 'hold',
        ev: o.ev,
        label: { en: 'Hold, reset the offense', fr: 'Garder, relancer l’attaque' },
        detail: { en: `Keep the ball and wait for a better look (${Math.round(w.shotClock)} s on the clock).`, fr: `Garder le ballon et attendre mieux (${Math.round(w.shotClock)} s au chrono).` },
        ...x,
      });
    }
  }
  return out;
}
