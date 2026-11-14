/**
 * GameMind scenario engine — core types.
 *
 * Coordinates are metres on a FIBA half court seen from the offense:
 *   x = lateral position, positive = the offense's right when facing the basket
 *   z = distance from the baseline, the basket sits at z = 1.575
 * Everything the engine knows is data. No scenario is hard-coded in a component.
 */

export type Lang = 'en' | 'fr';
export type Bi = { en: string; fr: string };
export type Team = 'O' | 'D';
export type Pos = 'PG' | 'SG' | 'SF' | 'PF' | 'C';
export type Vec2 = { x: number; z: number };
export type Side = 'left' | 'right';

export const LEVELS = ['rookie', 'semipro', 'pro', 'allstar', 'superstar', 'hof'] as const;
export type Level = (typeof LEVELS)[number];

/** 0–100 ratings. Percentages elsewhere are 0–1. */
export interface Attributes {
  three: number;
  mid: number;
  finishing: number;
  passing: number;
  handle: number;
  perimeterD: number;
  interiorD: number;
  rimProtect: number;
  speed: number;
  iq: number;
}

/** Numbers the evaluator uses directly. All optional; sensible values are derived from attributes when missing. */
export interface Model {
  drive?: Partial<Record<Side, { fg: number; tov: number; pullup: number }>>;
  /** How well this defender stops drives going to each side (0–1, higher = better). */
  stopDrive?: Partial<Record<Side, number>>;
  catchShoot3?: number;
  pullup3?: number;
  pullup2?: number;
  rollFinish?: number;
  postPPP?: number;
}

export interface ScoutRow {
  label: Bi;
  values: string[];
}

export interface Scouting {
  title: Bi;
  columns: Bi[];
  rows: ScoutRow[];
  note?: Bi;
}

export interface PlayerDef {
  id: string;
  team: Team;
  pos: Pos;
  name: string;
  number: number;
  heightCm: number;
  role: Bi;
  /** Defensive assignment (id of the offensive player this defender guards). */
  guards?: string;
  attrs: Attributes;
  model?: Model;
  tendencies?: Bi[];
  strengths?: Bi[];
  weaknesses?: Bi[];
  scouting?: Scouting;
}

export type SpotRef = string | Vec2;

/** How a defender behaves at a decision point. Difficulty resolves the final position from this. */
export interface DefenderPlan {
  role: 'onball' | 'help' | 'low' | 'nail' | 'rim' | 'deny' | 'stay' | 'trap' | 'zone';
  /** Ideal help position. Higher defensive levels sit closer to it; lower levels stay attached to their man. */
  help?: SpotRef;
  /** Lateral shade for an on-ball defender, in metres (positive = toward the offense's right). */
  shade?: number;
  /** Optional misleading pre-position shown during the setup at Superstar and Hall of Fame. */
  disguise?: SpotRef;
}

export type Shot = 'rim' | 'floater' | 'mid' | 'three' | 'pullup2' | 'pullup3';
export type PassType = 'chest' | 'bounce' | 'skip' | 'lob' | 'pocket' | 'kick' | 'dump';

export type OptionAction =
  // offense
  | { kind: 'shoot'; shot: Shot }
  | { kind: 'pass'; to: string; pass: PassType; then: 'shoot' | 'finish' | 'attack' | 'post'; next?: string }
  | { kind: 'drive'; side: Side; to: SpotRef; next?: string; screen?: 'use' | 'reject' }
  | { kind: 'reset' }
  // defense
  | { kind: 'force'; side: Side | 'straight' }
  | { kind: 'coverage'; coverage: 'drop' | 'hedge' | 'switch' | 'blitz' | 'ice' }
  | { kind: 'lowman'; action: 'tag' | 'stay' | 'sink' | 'stunt' }
  | { kind: 'closeout'; style: 'hard' | 'short' | 'flyby' | 'stay' }
  | { kind: 'post'; style: 'front' | 'three-quarter' | 'behind' | 'double' }
  | { kind: 'transition'; style: 'stop-ball' | 'protect-rim' | 'split' }
  | { kind: 'chase'; style: 'trail' | 'under' | 'top-lock' | 'switch' }
  | { kind: 'stretch'; style: 'contest' | 'show' | 'stay' };

export interface DecisionOption {
  id: string;
  label: Bi;
  action: OptionAction;
  /** Coaching insight shown with the computed reasons. */
  insight: Bi;
  concepts?: string[];
  /** The play continues to this decision after the choice, whatever its kind (multi-step reads). */
  next?: string;
}

export interface DecisionPoint {
  id: string;
  prompt: Bi;
  /** Ball handler at the freeze. */
  ball: string;
  /** Ideal (Hall of Fame spacing) offensive positions and the ball handler. */
  offense: Record<string, SpotRef>;
  defense: Record<string, DefenderPlan & { at?: SpotRef }>;
  options: DecisionOption[];
  /** Where a drive ends up if it goes each way (used by defensive force models). */
  driveTargets?: Partial<Record<Side, SpotRef>>;
  /** Teaching variation introduced after this decision. */
  variation?: Bi;
  /** The player the user controls at this decision (defaults to the scenario's user). */
  actor?: string;
}

export type SetupOp =
  | { op: 'pass'; from: string; to: string; pass?: PassType }
  | { op: 'move'; id: string; to: SpotRef; anim?: Anim }
  | { op: 'screen'; id: string; at: SpotRef }
  | { op: 'dribble'; id: string; to: SpotRef }
  | { op: 'wait'; dur: number }
  | { op: 'together'; ops: SetupOp[] };

export interface Scenario {
  id: string;
  mode: 'offense' | 'defense';
  tier: number;
  title: Bi;
  summary: Bi;
  situation: Bi;
  clock: { quarter: number; game: string; shot: number; score: [number, number] };
  user: string;
  players: PlayerDef[];
  /** Positions when the clip starts. Players not listed start at their first-decision position. */
  start?: Record<string, SpotRef>;
  startBall?: string;
  setup: SetupOp[];
  first: string;
  decisions: Record<string, DecisionPoint>;
  concepts: string[];
  /** Whether the scenario was authored in GameMind Studio (stored locally). */
  custom?: boolean;
}

/* ---------- Timeline ---------- */

export type Anim =
  | 'idle'
  | 'stance'
  | 'run'
  | 'jog'
  | 'slide'
  | 'dribble'
  | 'screen'
  | 'shoot'
  | 'pass'
  | 'catch'
  | 'closeout'
  | 'post'
  | 'box'
  | 'contest'
  // finishes and moves
  | 'layup'
  | 'reverse'
  | 'euro'
  | 'dunk'
  | 'alleyoop'
  | 'floater'
  | 'stepback'
  | 'crossover'
  | 'spin'
  | 'hesi'
  | 'btl'
  | 'btb'
  | 'rebound'
  | 'dropstep'
  | 'hook'
  | 'upunder';

export interface Key {
  t: number;
  p: Vec2;
  anim: Anim;
}

export interface BallSeg {
  t0: number;
  t1: number;
  /** 'free': the ball flying or bouncing on its own (rebounds, through the net), along `pts`. */
  type: 'hold' | 'pass' | 'shot' | 'free';
  holder?: string;
  from?: string;
  to?: string;
  pass?: PassType;
  made?: boolean;
  /** The basket a shot goes at (world). Defaults to the half-court rim. */
  rim?: Vec2;
  /** Where the ball leaves the hand (world). Defaults to the shooter's position. */
  at?: Vec2;
  /** A dunk: the ball goes straight down from the hand into the rim. */
  flat?: boolean;
  pts?: { t: number; x: number; y: number; z: number }[];
}

export interface Mark {
  t: number;
  dur: number;
  at: string;
  text: Bi;
  tone: 'off' | 'def' | 'neutral';
}

export interface Clip {
  duration: number;
  tracks: Record<string, Key[]>;
  ball: BallSeg[];
  marks: Mark[];
  /**
   * Spacing corrections, sampled every `dt` seconds: how far each body steps aside
   * from its authored path so players go around each other instead of through.
   */
  adjust?: { dt: number; off: Record<string, number[]> };
}

/* ---------- Evaluation ---------- */

export const GRADES = ['excellent', 'good', 'acceptable', 'risky', 'poor'] as const;
export type Grade = (typeof GRADES)[number];

export interface Reason {
  key: string;
  vars: Record<string, string | number>;
  /** + helps the user's team, − hurts it */
  sign: 1 | -1 | 0;
}

/** One way the possession can continue after the decision. */
export interface Response {
  key: string;
  vars: Record<string, string | number>;
  /** Player who finishes the play. */
  actor: string;
  /** Points if successful (2 or 3) and the probability of success. */
  pts: number;
  p: number;
  /** Turnover probability for this branch. */
  tov: number;
  /** Optional pass target before the finish. */
  via?: string;
  /** Where the finish happens. */
  at?: Vec2;
  shot?: Shot;
  /** The ball handler drives here before anything else happens. */
  drive?: Vec2;
  /** Defender who rotates over to help on that drive. */
  helper?: string;
}

export interface OptionEval {
  optionId: string;
  /** Expected points for the offense. */
  ev: number;
  /** Turnover probability. */
  tov: number;
  grade: Grade;
  reasons: Reason[];
  responses: Response[];
  /** Probability the offense finds the best branch (offensive IQ). */
  find: number;
  /** If this option creates an advantage that continues to another decision. */
  next?: string;
  pAdvance?: number;
  /** Decision the play continues to after this option, independent of success. */
  cont?: string;
}

export interface DecisionEval {
  decisionId: string;
  userSide: Team;
  options: OptionEval[];
  bestEv: number;
}
