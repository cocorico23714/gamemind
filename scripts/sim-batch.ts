import { Simulation } from '@/sim';
import { TEAM_A, TEAM_B } from '@/sim/rosters';
import { auditClip } from '@/engine/motioncheck';
const DEF = ['man', 'switch', 'drop', 'hedge', 'blitz', 'ice', 'zone23', 'zone32', 'zone131', 'zone122', 'pressure', 'press'];
const ACT = ['auto', 'highPnR', 'sidePnR', 'pop', 'slip', 'spain', 'dho', 'pindown', 'stagger', 'flare', 'backscreen', 'iso', 'post', 'giveGo', 'cornerDrive', 'wingDrive', 'topDrive', 'baselineDrive'];
const START = ['set', 'defRebound', 'madeBasket', 'steal', 'break2on1', 'break3on2'];
let n = 0, overl = 0, slow = 0, long = 0, errors = 0, shots = 0, made = 0, tov = 0, viol = 0, maxV = 0, jerk = 0, dur = 0;
const res: Record<string, number> = {};
const bad: string[] = [];
const t0 = performance.now();
for (const d of DEF) for (const a of ACT) {
  const start = START[(DEF.indexOf(d) + ACT.indexOf(a)) % START.length];
  try {
    const sim = new Simulation({ teams: {
      A: { players: TEAM_A, name: { en: 'Red', fr: 'R' }, offense: '5out', action: a as never, defense: d as never, level: 'allstar' },
      B: { players: TEAM_B, name: { en: 'Blue', fr: 'B' }, offense: '4out1in', action: 'auto', defense: d as never, level: 'pro' } }, first: 'A', start: start as never, seed: `${d}-${a}` });
    for (let i = 0; i < 3; i++) {
      const p = sim.next();
      n++; dur += p.clip.duration;
      const au = auditClip(p.clip);
      overl += au.overlaps.length; maxV = Math.max(maxV, au.maxSpeed); jerk += au.jerks;
      if (au.maxSpeed > 9.6) slow++;
      if (p.clip.duration > 36) { long++; bad.push(`${d}/${a}/${start} #${i} long ${p.clip.duration.toFixed(0)}s`); }
      const k = p.result?.kind ?? 'none'; res[k] = (res[k] ?? 0) + 1;
      for (const l of p.clip.log) { if (/shoots/.test(l.text.en)) shots++; if (/^Good/.test(l.text.en)) made++; }
      if (k === 'turnover') tov++; if (k === 'violation') viol++;
      if (au.overlaps.length) bad.push(`${d}/${a} #${i} overlaps ${au.overlaps.length}`);
    }
  } catch (e) { errors++; bad.push(`${d}/${a}/${start} ERROR ${(e as Error).message}`); }
}
console.log(JSON.stringify({ possessions: n, ms: Math.round(performance.now() - t0), avgDur: +(dur / n).toFixed(1), results: res, shots, fgPct: +(made / Math.max(1, shots)).toFixed(2), overlaps: overl, maxSpeed: +maxV.toFixed(1), jerksPerSec: +(jerk / dur).toFixed(2), tooLong: long, errors }));
console.log(bad.slice(0, 25).join('\n'));
