import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
import { auditClip } from '@/engine/motioncheck';
const acts = ['pindown', 'flare', 'backscreen', 'ucla', 'stagger', 'zipper', 'iverson', 'floppy', 'elevator', 'hammer', 'chicago'];
for (const a of acts) for (const d of (process.argv[2] ?? 'man,switch,pressure').split(',')) {
  const c: Record<string, number> = {}; let pts = 0, ov = 0, long = 0, toCut = 0;
  for (let i = 0; i < 30; i++) {
    const p = new Simulation({ teams: { A: { players: TEAM_A, name: { en: 'R', fr: 'R' }, offense: '5out', action: a as never, defense: 'man', level: 'allstar' }, B: { players: TEAM_B, name: { en: 'B', fr: 'B' }, offense: '4out1in', action: 'auto', defense: d as never, level: 'allstar' } }, first: 'A', start: 'set', seed: `${a}${d}${i}` }).next();
    pts += p.result?.kind === 'made' ? p.result.pts : 0; ov += auditClip(p.clip).overlaps.length; if (p.clip.duration > 23) long++;
    const rs = p.clip.reasons;
    const keys = new Set(Object.values(rs).flat().map((r) => r.why.key));
    for (const k of ['os-curl', 'os-fade', 'os-straight', 'os-backdoor', 'os-stuck', 'os-gap', 'os-trail', 'os-bump-curl', 'os-pop', 'os-dive', 'os-doors', 'os-handoff', 'switch']) if (keys.has(k)) c[k.replace('os-', '')] = (c[k.replace('os-', '')] ?? 0) + 1;
    // did the cutter catch the ball within 2.5 s of his exit?
    const cutId = Object.keys(rs).find((id) => rs[id].some((r) => r.why.key === 'os-run'));
    if (cutId) { const off = rs[cutId].find((r) => /^os-(curl|fade|straight|backdoor)$/.test(r.why.key)); const cat = off && rs[cutId].find((r) => r.why.key === 'catch' && r.t > off.t && r.t < off.t + 3); if (cat) toCut++; }
  }
  console.log(a.padEnd(10), d.padEnd(8), 'ppp', (pts / 30).toFixed(2), 'toCutter', toCut, 'overlaps', ov, 'long', long, JSON.stringify(c));
}
