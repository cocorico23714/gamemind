/**
 * Every number the decision engine relies on, in one place, so a coach can review
 * and adjust them (GameMind → Coach → Model review). Values are FIBA-level
 * defaults chosen from public shot-quality research; they are assumptions until a
 * coach signs them off.
 */
export interface ModelParams {
  /** Contest curve: make-rate multiplier = base + slope × (space − 0.5 m), capped. */
  contestBase: number;
  contestSlope: number;
  contestMax: number;
  /** Closeout speed in m/s once the defender reacts. */
  closeSpeed: number;
  /** Ball handler speed when driving, m/s. */
  driveSpeed: number;
  /** Help defender speed, m/s. */
  helpSpeed: number;
  /** A helper within this many metres of the drive target (after travel) affects the finish. */
  helpRadius: number;
  /** How much full help cuts a finish (0–1). */
  helpFinishCut: number;
  /** Base chance to beat an on-ball defender, and how strongly handle vs stopping skill moves it. */
  beatBase: number;
  beatSlope: number;
  /** Interception risk when a defender is inside, near, or close to a passing lane. */
  laneRiskIn: number;
  laneRiskNear: number;
  laneRiskClose: number;
  /** Value of resetting the offense by shot clock: >14 s, ≤14 s, ≤10 s, ≤6 s. */
  reset: [number, number, number, number];
  /** Grade bands: expected-point gap from the best option. */
  gradeExcellent: number;
  gradeGood: number;
  gradeAcceptable: number;
  gradeRisky: number;
  /** Turnover probability above which an otherwise close option is Risky. */
  riskyTurnover: number;
}

export const DEFAULT_MODEL: ModelParams = {
  contestBase: 0.6,
  contestSlope: 0.22,
  contestMax: 1.08,
  closeSpeed: 4.2,
  driveSpeed: 6.2,
  helpSpeed: 5.2,
  helpRadius: 2.4,
  helpFinishCut: 0.5,
  beatBase: 0.56,
  beatSlope: 0.9,
  laneRiskIn: 0.2,
  laneRiskNear: 0.07,
  laneRiskClose: 0.02,
  reset: [0.84, 0.8, 0.74, 0.6],
  gradeExcellent: 0.07,
  gradeGood: 0.17,
  gradeAcceptable: 0.3,
  gradeRisky: 0.45,
  riskyTurnover: 0.17,
};

/** Live model. Coach review writes overrides here; tests use defaults. */
export const MODEL: ModelParams = { ...DEFAULT_MODEL };

export function setModel(p: Partial<ModelParams>) {
  Object.assign(MODEL, DEFAULT_MODEL, p);
}

export const MODEL_FIELDS: { key: keyof ModelParams; min: number; max: number; step: number; group: 'shot' | 'move' | 'pass' | 'grade' }[] = [
  { key: 'contestBase', min: 0.4, max: 0.85, step: 0.01, group: 'shot' },
  { key: 'contestSlope', min: 0.05, max: 0.4, step: 0.01, group: 'shot' },
  { key: 'contestMax', min: 1, max: 1.2, step: 0.01, group: 'shot' },
  { key: 'closeSpeed', min: 2.5, max: 6, step: 0.1, group: 'move' },
  { key: 'driveSpeed', min: 4, max: 8, step: 0.1, group: 'move' },
  { key: 'helpSpeed', min: 3.5, max: 7, step: 0.1, group: 'move' },
  { key: 'helpRadius', min: 1.2, max: 3.6, step: 0.1, group: 'move' },
  { key: 'helpFinishCut', min: 0.2, max: 0.8, step: 0.01, group: 'move' },
  { key: 'beatBase', min: 0.35, max: 0.75, step: 0.01, group: 'move' },
  { key: 'beatSlope', min: 0.3, max: 1.5, step: 0.05, group: 'move' },
  { key: 'laneRiskIn', min: 0.05, max: 0.5, step: 0.01, group: 'pass' },
  { key: 'laneRiskNear', min: 0.01, max: 0.2, step: 0.01, group: 'pass' },
  { key: 'laneRiskClose', min: 0, max: 0.08, step: 0.005, group: 'pass' },
  { key: 'gradeExcellent', min: 0.02, max: 0.15, step: 0.01, group: 'grade' },
  { key: 'gradeGood', min: 0.08, max: 0.3, step: 0.01, group: 'grade' },
  { key: 'gradeAcceptable', min: 0.15, max: 0.45, step: 0.01, group: 'grade' },
  { key: 'gradeRisky', min: 0.25, max: 0.7, step: 0.01, group: 'grade' },
  { key: 'riskyTurnover', min: 0.08, max: 0.35, step: 0.01, group: 'grade' },
];
