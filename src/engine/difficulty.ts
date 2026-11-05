import type { Bi, Level } from './types';
import { LEVELS } from './types';

/**
 * Difficulty is behaviour, not speed. Each level changes how well players position,
 * rotate, read and punish. Offense and defense are configured independently.
 */
export interface DefenseParams {
  /** 0 = stays attached to his man, 1 = sits in the ideal help position. */
  helpDepth: number;
  /** Seconds before a defender reacts to a pass or drive. */
  react: number;
  /** How well a closeout contests (multiplies the contest effect). */
  contest: number;
  /** Extra reach into passing lanes from anticipation, metres. */
  anticipation: number;
  /** Rotations behind the first helper (x-outs, sinking the next man). */
  rotations: boolean;
  /** Shows a misleading look before the ball arrives. */
  disguise: boolean;
  /** How strongly an on-ball defender shades the scouted weakness, metres. */
  shade: number;
}

export interface OffenseParams {
  /** 0 = players drift toward the ball, 1 = perfect spacing. */
  spacing: number;
  /** Probability the offense finds the best available answer. */
  find: number;
  /** Metres of space shooters create by relocating when their defender helps. */
  relocate: number;
  /** Screen quality: how much the screen displaces the on-ball defender. */
  screen: number;
  /** Cutters punish ball-watching defenders. */
  cuts: boolean;
}

export const DEFENSE: Record<Level, DefenseParams> = {
  rookie: { helpDepth: 0.12, react: 0.66, contest: 0.55, anticipation: 0.15, rotations: false, disguise: false, shade: 0 },
  semipro: { helpDepth: 0.35, react: 0.54, contest: 0.66, anticipation: 0.3, rotations: false, disguise: false, shade: 0.15 },
  pro: { helpDepth: 0.6, react: 0.42, contest: 0.77, anticipation: 0.45, rotations: true, disguise: false, shade: 0.3 },
  allstar: { helpDepth: 0.78, react: 0.32, contest: 0.86, anticipation: 0.6, rotations: true, disguise: false, shade: 0.4 },
  superstar: { helpDepth: 0.9, react: 0.24, contest: 0.93, anticipation: 0.75, rotations: true, disguise: true, shade: 0.5 },
  hof: { helpDepth: 1, react: 0.16, contest: 1, anticipation: 0.9, rotations: true, disguise: true, shade: 0.6 },
};

export const OFFENSE: Record<Level, OffenseParams> = {
  rookie: { spacing: 0.5, find: 0.34, relocate: 0, screen: 0.5, cuts: false },
  semipro: { spacing: 0.66, find: 0.48, relocate: 0, screen: 0.62, cuts: false },
  pro: { spacing: 0.8, find: 0.62, relocate: 0.25, screen: 0.74, cuts: true },
  allstar: { spacing: 0.9, find: 0.74, relocate: 0.4, screen: 0.84, cuts: true },
  superstar: { spacing: 0.96, find: 0.85, relocate: 0.55, screen: 0.93, cuts: true },
  hof: { spacing: 1, find: 0.94, relocate: 0.7, screen: 1, cuts: true },
};

/** Decision window in seconds, set by the level of the side the user is reading. null = untimed. */
export const TIMER: Record<Level, number | null> = {
  rookie: null,
  semipro: null,
  pro: 14,
  allstar: 10,
  superstar: 7,
  hof: 4.5,
};

export const LEVEL_NAMES: Record<Level, Bi> = {
  rookie: { en: 'Rookie', fr: 'Recrue' },
  semipro: { en: 'Semi-Pro', fr: 'Semi-pro' },
  pro: { en: 'Pro', fr: 'Pro' },
  allstar: { en: 'All-Star', fr: 'All-Star' },
  superstar: { en: 'Superstar', fr: 'Superstar' },
  hof: { en: 'Hall of Fame', fr: 'Hall of Fame' },
};

export const LEVEL_PURPOSE: Record<Level, Bi> = {
  rookie: { en: 'Learn the principle. Predictable players, obvious passing windows, little help.', fr: 'Comprendre le principe. Joueurs prévisibles, lignes de passe évidentes, peu d’aide.' },
  semipro: { en: 'Help defense appears. More than one reasonable answer.', fr: 'L’aide défensive apparaît. Plus d’une réponse raisonnable.' },
  pro: { en: 'Disciplined defenders and real rotations. Find the mismatch.', fr: 'Défenseurs disciplinés, vraies rotations. Trouvez le mismatch.' },
  allstar: { en: 'Coordinated team defense. Read the whole floor.', fr: 'Défense collective coordonnée. Lisez tout le terrain.' },
  superstar: { en: 'Multiple threats, early rotations, decisions under pressure.', fr: 'Menaces multiples, rotations anticipées, décisions sous pression.' },
  hof: { en: 'Disguised coverages, instant help, minimal time. Think like a coach.', fr: 'Défenses déguisées, aide instantanée, temps minimal. Pensez en coach.' },
};

export const levelIndex = (l: Level) => LEVELS.indexOf(l);
