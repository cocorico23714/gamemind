/** Transition numbers: how breaks start, are counted and end (run: npx vite-node scripts/tr-stats.ts). */
import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
const KEYS = ['lane', 'rim-run', 'trail', 'tr-pitch-ahead', 'attack-advantage', 'tr-advantage-pass', 'tr-rim-wide', 'tr-wide-cut', 'tr-lone', 'tr-tandem-top', 'tr-tandem-low', 'tr-first-pass', 'tr-tandem-drop', 'protect-rim', 'stop-ball'];
for (const start of ['steal', 'break2on1', 'break3on2', 'defRebound']) {
  const n: Record<string, number> = {}; const res: Record<string, number> = {}; const cnt: Record<string, number> = {}; let pts = 0, dur = 0; const N = +(process.argv[2] ?? 120);
  for (let i = 0; i < N; i++) {
    const p = new Simulation({ teams: { A: { players: TEAM_A, name: { en: 'R', fr: 'R' }, offense: '5out', action: 'auto', defense: 'man', level: 'allstar' }, B: { players: TEAM_B, name: { en: 'B', fr: 'B' }, offense: '4out1in', action: 'auto', defense: 'man', level: 'allstar' } }, first: 'A', start: start as never, seed: `tr-${start}-${i}` }).next();
    const keys = new Set(Object.values(p.clip.reasons).flatMap((rs) => rs.map((r) => r.why.key)));
    for (const k of KEYS) if (keys.has(k)) n[k] = (n[k] ?? 0) + 1;
    for (const l of p.clip.log) { const m = /Fast break: (\d against \d)/.exec(l.text.en); if (m) cnt[m[1]] = (cnt[m[1]] ?? 0) + 1; }
    res[p.result?.kind ?? '?'] = (res[p.result?.kind ?? '?'] ?? 0) + 1; pts += p.result?.kind === 'made' ? p.result.pts : 0; dur += p.clip.duration;
  }
  console.log(start.padEnd(11), 'ppp', (pts / N).toFixed(2), 'dur', (dur / N).toFixed(1), JSON.stringify(res), JSON.stringify(cnt), '\n   ', JSON.stringify(n));
}
