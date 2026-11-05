import type { Attributes, Bi, Model, PlayerDef, Pos, Scouting, Team } from '@/engine/types';

export const b = (en: string, fr: string): Bi => ({ en, fr });

const BASE: Record<Pos, Attributes> = {
  PG: { three: 70, mid: 66, finishing: 62, passing: 78, handle: 80, perimeterD: 62, interiorD: 30, rimProtect: 15, speed: 84, iq: 70 },
  SG: { three: 72, mid: 66, finishing: 64, passing: 60, handle: 70, perimeterD: 64, interiorD: 35, rimProtect: 20, speed: 80, iq: 66 },
  SF: { three: 66, mid: 62, finishing: 68, passing: 58, handle: 62, perimeterD: 68, interiorD: 50, rimProtect: 35, speed: 74, iq: 66 },
  PF: { three: 52, mid: 56, finishing: 72, passing: 54, handle: 48, perimeterD: 58, interiorD: 70, rimProtect: 58, speed: 64, iq: 64 },
  C: { three: 20, mid: 42, finishing: 78, passing: 50, handle: 34, perimeterD: 44, interiorD: 80, rimProtect: 80, speed: 56, iq: 64 },
};
const HEIGHT: Record<Pos, number> = { PG: 188, SG: 196, SF: 203, PF: 207, C: 213 };

export const ROLE: Record<string, Bi> = {
  handler: b('Primary ball handler', 'Porteur de balle principal'),
  wingShooter: b('Spot-up shooter on the wing', 'Shooteur à l’arrêt sur l’aile'),
  cornerShooter: b('Corner spacer', 'Écarteur dans le corner'),
  roller: b('Screener and roller', 'Poseur d’écran et rouleur'),
  slasher: b('Slasher and cutter', 'Pénétrateur et coupeur'),
  post: b('Low-post scorer', 'Marqueur au poste bas'),
  dunker: b('Dunker-spot finisher', 'Finisseur sur la ligne de fond'),
  onball: b('On-ball defender', 'Défenseur sur le porteur'),
  nail: b('Nail helper', 'Aide au milieu (nail)'),
  low: b('Low man', 'Dernier défenseur (low man)'),
  rim: b('Rim protector', 'Protecteur du cercle'),
  wingD: b('Wing defender', 'Défenseur d’aile'),
  stunt: b('Help-side defender', 'Défenseur côté aide'),
  zoneTop: b('Top of the zone', 'Haut de la zone'),
  zoneWing: b('Back-line wing of the zone', 'Ailier arrière de la zone'),
  zoneMiddle: b('Middle of the zone', 'Centre de la zone'),
  you: b('You', 'Vous'),
};

export interface PArgs {
  id: string;
  team: Team;
  pos: Pos;
  name: string;
  number: number;
  role: Bi;
  heightCm?: number;
  guards?: string;
  a?: Partial<Attributes>;
  model?: Model;
  tendencies?: Bi[];
  strengths?: Bi[];
  weaknesses?: Bi[];
  scouting?: Scouting;
}

export function P(x: PArgs): PlayerDef {
  return {
    id: x.id,
    team: x.team,
    pos: x.pos,
    name: x.name,
    number: x.number,
    heightCm: x.heightCm ?? HEIGHT[x.pos],
    role: x.role,
    guards: x.guards,
    attrs: { ...BASE[x.pos], ...(x.a ?? {}) },
    model: x.model,
    tendencies: x.tendencies,
    strengths: x.strengths,
    weaknesses: x.weaknesses,
    scouting: x.scouting,
  };
}

/** Ready-made scouting table for a ball handler's left/right drive splits. */
export function driveSplits(r: { ppgL: number; ppgR: number; fgL: number; fgR: number; puL: number; puR: number; toL: number; toR: number }): Scouting {
  return {
    title: b('Drive splits', 'Statistiques de pénétration'),
    columns: [b('Left', 'Gauche'), b('Right', 'Droite')],
    rows: [
      { label: b('Points per game when driving', 'Points par match en pénétration'), values: [r.ppgL.toFixed(1), r.ppgR.toFixed(1)] },
      { label: b('Field goal percentage', 'Réussite aux tirs'), values: [`${Math.round(r.fgL * 100)}%`, `${Math.round(r.fgR * 100)}%`] },
      { label: b('Pull-up efficiency', 'Efficacité en tir après dribble'), values: [`${Math.round(r.puL * 100)}%`, `${Math.round(r.puR * 100)}%`] },
      { label: b('Turnover rate', 'Taux de pertes de balle'), values: [`${Math.round(r.toL * 100)}%`, `${Math.round(r.toR * 100)}%`] },
    ],
  };
}
