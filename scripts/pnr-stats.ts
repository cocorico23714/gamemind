import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
const mk = (d: string, a: string, seed: string) => new Simulation({ teams: {
  A: { players: TEAM_A, name: { en: 'Red', fr: 'R' }, offense: '5out', action: a as never, defense: 'man', level: 'allstar' },
  B: { players: TEAM_B, name: { en: 'Blue', fr: 'B' }, offense: '4out1in', action: 'auto', defense: d as never, level: 'allstar' } }, first: 'A', start: 'set', seed });
for (const a of ['highPnR', 'sidePnR', 'pop', 'emptyPnR']) for (const d of ['man', 'drop', 'hedge', 'blitz', 'switch', 'ice']) {
  const c: Record<string, number> = {};
  let pts = 0;
  for (let i = 0; i < 30; i++) {
    const p = mk(d, a, `${a}${d}${i}`).next();
    pts += p.result?.kind === 'made' ? p.result.pts : 0;
    const keys = Object.values(p.clip.reasons).flat().map((r) => r.why.key);
    for (const k of ['pnr-stuck', 'pnr-late-switch', 'pnr-tag', 'pnr-split', 'pnr-hedge', 'pnr-blitz', 'pnr-seal', 'pnr-short-roll', 'pnr-pop', 'pnr-under', 'pnr-iced']) if (keys.includes(k)) c[k] = (c[k] ?? 0) + 1;
    const shot = p.clip.log.find((l) => /shoots/.test(l.text.en));
    if (shot) { const who = shot.text.en.split(' ')[0]; c['shot:' + who] = (c['shot:' + who] ?? 0) + 1; }
  }
  console.log(a.padEnd(9), d.padEnd(7), 'ppp', (pts / 30).toFixed(2), JSON.stringify(c));
}
