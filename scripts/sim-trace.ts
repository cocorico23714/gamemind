import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
import { holder, posA } from '@/sim/core';
const [action = 'auto', defense = 'man', start = 'set', seed = 'x1', np = '2'] = process.argv.slice(2);
const sim = new Simulation({
  teams: {
    A: { players: TEAM_A, name: { en: 'Red', fr: 'Rouges' }, offense: '5out', action: action as never, defense: defense as never, level: 'allstar' },
    B: { players: TEAM_B, name: { en: 'Blue', fr: 'Bleus' }, offense: '4out1in', action: 'auto', defense: defense as never, level: 'allstar' },
  },
  first: 'A', start: start as never, seed,
});
const w = sim.w;
// monkey-patch: sample during next()
const origNext = sim.next.bind(sim);
for (let k = 0; k < +np; k++) {
  const p = origNext();
  console.log(`--- poss ${k + 1} off=${p.offense} result=${p.result?.kind} dur=${p.clip.duration.toFixed(1)}`);
  for (const l of p.clip.log) console.log('   LOG', l.t.toFixed(1), l.text.en);
  // reasons of each offensive player
  for (const [id, rs] of Object.entries(p.clip.reasons)) {
    const a = w.byId[id];
    console.log(`   ${a.side}${a.def.pos} ${a.def.name.split(' ')[1]}:`, rs.slice(0, 14).map((r) => `${r.t.toFixed(1)}:${r.why.key}`).join(' '));
  }
}
void holder; void posA;
