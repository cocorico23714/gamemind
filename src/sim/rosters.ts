/**
 * Two default teams for the simulator. Invented players with distinct profiles, so
 * the decisions they make (who shoots, who drives, who protects the rim) differ.
 */
import type { PlayerDef, Pos } from '@/engine/types';

type Row = [string, Pos, number, number, Partial<PlayerDef['attrs']>];

function team(prefix: 'a' | 'b', rows: Row[], opp: 'a' | 'b'): PlayerDef[] {
  return rows.map(([name, pos, number, heightCm, attrs], i) => ({
    id: `${prefix}${i + 1}`,
    team: prefix === 'a' ? 'O' : 'D',
    pos,
    name,
    number,
    heightCm,
    role: { en: pos, fr: pos },
    guards: `${opp}${i + 1}`,
    attrs: { three: 60, mid: 60, finishing: 65, passing: 60, handle: 60, perimeterD: 62, interiorD: 55, rimProtect: 40, speed: 70, iq: 72, ...attrs },
  }));
}

export const TEAM_A: PlayerDef[] = team(
  'a',
  [
    ['Malik Etoundi', 'PG', 3, 188, { three: 80, mid: 76, finishing: 74, passing: 88, handle: 90, perimeterD: 70, speed: 90, iq: 88 }],
    ['Jules Martin', 'SG', 11, 196, { three: 86, mid: 78, finishing: 66, passing: 66, handle: 72, perimeterD: 72, speed: 82, iq: 78 }],
    ['Andre Ngono', 'SF', 7, 203, { three: 72, mid: 70, finishing: 80, passing: 70, handle: 72, perimeterD: 80, interiorD: 64, speed: 80, iq: 80 }],
    ['Theo Lambert', 'PF', 21, 206, { three: 70, mid: 64, finishing: 76, passing: 64, handle: 56, perimeterD: 66, interiorD: 76, rimProtect: 60, speed: 70, iq: 76 }],
    ['Samuel Biya', 'C', 34, 213, { three: 30, mid: 52, finishing: 86, passing: 58, handle: 40, perimeterD: 50, interiorD: 86, rimProtect: 88, speed: 62, iq: 78 }],
  ],
  'b',
);

export const TEAM_B: PlayerDef[] = team(
  'b',
  [
    ['Luca Ferrand', 'PG', 5, 185, { three: 76, mid: 72, finishing: 70, passing: 84, handle: 86, perimeterD: 76, speed: 88, iq: 84 }],
    ['Kofi Mensah', 'SG', 2, 193, { three: 82, mid: 74, finishing: 70, passing: 62, handle: 74, perimeterD: 74, speed: 84, iq: 74 }],
    ['Nolan Okafor', 'SF', 9, 201, { three: 66, mid: 68, finishing: 76, passing: 66, handle: 66, perimeterD: 82, interiorD: 66, speed: 82, iq: 78 }],
    ['Marc Duval', 'PF', 15, 205, { three: 74, mid: 66, finishing: 72, passing: 66, handle: 58, perimeterD: 64, interiorD: 72, rimProtect: 54, speed: 68, iq: 74 }],
    ['Yann Abessolo', 'C', 44, 211, { three: 26, mid: 50, finishing: 84, passing: 54, handle: 36, perimeterD: 48, interiorD: 84, rimProtect: 84, speed: 60, iq: 74 }],
  ],
  'a',
);
