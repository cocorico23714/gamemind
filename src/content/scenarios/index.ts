import type { Scenario } from '@/engine/types';
import { closeoutShooter, closeoutSlasher, lowManTag, pickCoverage, pinDownChase, postDefense, shadeTheDrive, twoOnOne, weakHandTrap } from './defense';
import { CHAINS } from './chains';
import { GENERATED } from './generators';
import { attackCloseout, beatTheZone, exploitTheSwitch, punishTheDrop, readTheLowMan, shortRoll, threeOnTwo } from './offense';

/** Built-in scenario library, ordered roughly by tier. */
export const SCENARIOS: Scenario[] = [
  threeOnTwo,
  attackCloseout,
  punishTheDrop,
  shadeTheDrive,
  closeoutShooter,
  pickCoverage,
  postDefense,
  twoOnOne,
  beatTheZone,
  exploitTheSwitch,
  readTheLowMan,
  shortRoll,
  lowManTag,
  closeoutSlasher,
  pinDownChase,
  weakHandTrap,
];

/** Signature reads: hand-written, including full possessions. */
export const SIGNATURE: Scenario[] = [...SCENARIOS, ...CHAINS];
/** Every read: signature reads plus the generated families. */
export const ALL_SCENARIOS: Scenario[] = [...SIGNATURE, ...GENERATED];
export const SCENARIO_BY_ID: Record<string, Scenario> = Object.fromEntries(ALL_SCENARIOS.map((s) => [s.id, s]));

/** Read family, used to group the library: signature reads are their own family. */
export function familyOf(s: Scenario): string {
  if (!s.id.startsWith('gen-')) return s.id.startsWith('possession-') ? 'possession' : 'signature';
  return s.id.split('-')[1];
}
