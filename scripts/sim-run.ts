/** Headless simulator run: npx vite-node scripts/sim-run.ts [offAction] [defense] [start] [n] */
import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
import { auditClip } from '@/engine/motioncheck';
const [action = 'auto', defense = 'man', start = 'set', n = '6', seed = 'x1'] = process.argv.slice(2);
const sim = new Simulation({
  teams: {
    A: { players: TEAM_A, name: { en: 'Red', fr: 'Rouges' }, offense: '5out', action: action as never, defense: defense as never, level: 'allstar' },
    B: { players: TEAM_B, name: { en: 'Blue', fr: 'Bleus' }, offense: '4out1in', action: 'auto', defense: defense as never, level: 'allstar' },
  },
  first: 'A',
  start: start as never,
  seed,
});
for (let i = 0; i < +n; i++) {
  const t0 = performance.now();
  const p = sim.next();
  const a = auditClip(p.clip);
  console.log(`\n== possession ${i + 1} ${p.offense} ${p.result?.kind ?? '-'} ${p.clip.duration.toFixed(1)}s  [${(performance.now() - t0).toFixed(0)}ms] overlaps=${a.overlaps.length} vmax=${a.maxSpeed.toFixed(1)} jerks/s=${(a.jerks / p.clip.duration).toFixed(2)} score ${p.score.A}-${p.score.B}`);
  for (const l of p.clip.log) console.log(`  ${l.t.toFixed(1)}s ${l.text.en}`);
}
