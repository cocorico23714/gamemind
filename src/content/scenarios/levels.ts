import { ALL_SCENARIOS, SIGNATURE } from './index';
export { ALL_SCENARIOS, SIGNATURE };
export const GENERATED_IDS = new Set(ALL_SCENARIOS.filter((s) => s.id.startsWith('gen-')).map((s) => s.id));
