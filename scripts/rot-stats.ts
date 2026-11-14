/** How often each rotation role shows up on drives (run: npx vite-node scripts/rot-stats.ts). */
import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
const KEYS = ['help', 'rotate', 'rot-stunt', 'rot-stay-home', 'rot-split', 'rot-closeout', 'rot-second', 'rot-xout', 'closeout'];
for (const action of ['wingDrive', 'cornerDrive', 'baselineDrive', 'topDrive', 'auto']) {
  const n: Record<string, number> = {}; const res: Record<string, number> = {}; let pts = 0; const N = 150;
  for (let i = 0; i < N; i++) {
    const p = new Simulation({ teams: { A: { players: TEAM_A, name: { en: 'R', fr: 'R' }, offense: '5out', action: action as never, defense: 'man', level: 'allstar' }, B: { players: TEAM_B, name: { en: 'B', fr: 'B' }, offense: '4out1in', action: 'auto', defense: 'man', level: 'allstar' } }, first: 'A', start: 'set', seed: `rot-${action}-${i}` }).next();
    const keys = new Set(Object.values(p.clip.reasons).flatMap((rs) => rs.map((r) => r.why.key)));
    for (const k of KEYS) if (keys.has(k)) n[k] = (n[k] ?? 0) + 1;
    res[p.result?.kind ?? '?'] = (res[p.result?.kind ?? '?'] ?? 0) + 1; pts += p.result?.kind === 'made' ? p.result.pts : 0;
  }
  console.log(action.padEnd(14), 'ppp', (pts / N).toFixed(2), JSON.stringify(res), JSON.stringify(n));
}
