import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
const sim = new Simulation({ teams: {
  A: { players: TEAM_A, name: { en: 'Red', fr: 'R' }, offense: '5out', action: 'highPnR', defense: 'man', level: 'allstar' },
  B: { players: TEAM_B, name: { en: 'Blue', fr: 'B' }, offense: '4out1in', action: 'auto', defense: (process.argv[2] ?? 'hedge') as never, level: 'allstar' } }, first: 'A', start: 'set', seed: process.argv[3] ?? 'e1' });
sim.setExplore(true);
sim.begin();
const start = sim.snapshot();
const snaps = [];
for (let k = 0; k < 8; k++) {
  const out = sim.advance();
  if (out.decision) {
    const d = out.decision;
    snaps.push(sim.snapshot());
    console.log(`\nREAD @${d.t.toFixed(1)}s pass#${d.passNo} ${d.who}: ${d.read.en}`);
    for (const o of d.options) console.log(`   ${o.id === d.best ? '*' : ' '} ${o.ev.toFixed(2)}  ${o.label.en} — ${o.detail.en}`);
    // user picks the 2nd best pass if there is one, otherwise best
    const pick = d.options.find((o) => o.kind === 'pass' && o.id !== d.best) ?? d.options[0];
    console.log('   -> user picks', pick.label.en);
    sim.choose(pick.id);
  } else { console.log('\nEND', out.possession?.result, out.clip.log.map((l) => `${l.t.toFixed(1)} ${l.text.en}`).join(' | ')); break; }
}
const mw = Simulation.modelWay(start);
console.log('\nMODEL WAY', mw.result, mw.clip.log.map((l) => `${l.t.toFixed(1)} ${l.text.en}`).join(' | '));
// rewind to the 1st read and pick the best
sim.restore(snaps[0]);
const again = sim.advance();
console.log('\nREWIND pending again?', !!again.decision, again.decision?.options.length);
