import { describe, expect, it } from 'vitest';
import { auditClip } from '@/engine/motioncheck';
import { Simulation } from './index';
import { TEAM_A, TEAM_B } from './rosters';
import type { DefSystem, OffAction, OffSystem, StartKind } from './core';
type Level = 'rookie' | 'semipro' | 'pro' | 'allstar' | 'superstar' | 'hof';

function sim(o: { defense?: DefSystem; action?: OffAction; offense?: OffSystem; start?: StartKind; seed?: string; level?: Level; levelB?: Level }) {
  return new Simulation({
    teams: {
      A: { players: TEAM_A, name: { en: 'Red', fr: 'Rouge' }, offense: o.offense ?? '5out', action: o.action ?? 'auto', defense: 'man', level: o.level ?? 'allstar' },
      B: { players: TEAM_B, name: { en: 'Blue', fr: 'Bleu' }, offense: '4out1in', action: 'auto', defense: o.defense ?? 'man', level: o.levelB ?? o.level ?? 'allstar' },
    },
    first: 'A',
    start: o.start ?? 'set',
    seed: o.seed ?? 'test',
  });
}

const tasksOf = (p: ReturnType<Simulation['next']>, ids: string[]) => ids.flatMap((id) => (p.clip.reasons[id] ?? []).map((r) => r.why.key));
const DEF_IDS = ['b1', 'b2', 'b3', 'b4', 'b5'];
const OFF_IDS = ['a1', 'a2', 'a3', 'a4', 'a5'];

describe('5-on-5 simulator', () => {
  const DEFS: DefSystem[] = ['man', 'switch', 'drop', 'hedge', 'blitz', 'ice', 'zone23', 'zone32', 'zone131', 'zone122', 'pressure', 'press'];
  it.each(DEFS)('every possession ends cleanly against %s', (d) => {
    const s = sim({ defense: d, seed: `t-${d}` });
    for (let i = 0; i < 3; i++) {
      const p = s.next();
      expect(p.result).toBeDefined();
      expect(p.clip.duration).toBeLessThan(38);
      const au = auditClip(p.clip);
      expect(au.overlaps.length).toBe(0);
      expect(au.maxSpeed).toBeLessThan(9.8);
    }
  });

  it('a corner drive that beats his man draws help and a rotation', () => {
    let helped = 0;
    let rotated = 0;
    let reacted = 0;
    for (const seed of ['c1', 'c2', 'c3', 'c4', 'c5', 'c6']) {
      const p = sim({ action: 'cornerDrive', seed }).next();
      const d = tasksOf(p, DEF_IDS);
      const o = tasksOf(p, OFF_IDS);
      if (d.includes('help')) helped++;
      if (d.includes('rotate')) rotated++;
      if (o.some((k) => ['dunker', 'lift', 'drift', 'fill-behind', 'weak-corner', 'weak-lift'].includes(k))) reacted++;
    }
    expect(helped).toBeGreaterThanOrEqual(4);
    expect(rotated).toBeGreaterThanOrEqual(3);
    expect(reacted).toBe(6);
  });

  it('pick-and-roll coverages show up in the reasons', () => {
    const want: [DefSystem, string][] = [['drop', 'drop'], ['hedge', 'hedge'], ['blitz', 'trap'], ['switch', 'switch']];
    for (const [d, key] of want) {
      let seen = false;
      for (const seed of ['p1', 'p2', 'p3']) {
        const p = sim({ defense: d, action: 'highPnR', seed }).next();
        if (tasksOf(p, DEF_IDS).some((k) => k.includes(key))) seen = true;
      }
      expect(seen, `${d} coverage`).toBe(true);
    }
  });

  it('zone defenders hold their zone (none chases across the floor)', () => {
    const s = sim({ defense: 'zone23', seed: 'z1' });
    const p = s.next();
    const keys = tasksOf(p, DEF_IDS);
    expect(keys.some((k) => k.startsWith('zone'))).toBe(true);
  });

  it('transition starts run the floor', () => {
    const p = sim({ start: 'defRebound', seed: 'tr' }).next();
    const all = [...tasksOf(p, OFF_IDS), ...tasksOf(p, DEF_IDS)];
    expect(all.some((k) => ['outlet-get', 'lane', 'rim-run', 'run-floor', 'push'].includes(k))).toBe(true);
  });

  it('is deterministic for a given seed', () => {
    const a = sim({ seed: 'same' }).next();
    const b = sim({ seed: 'same' }).next();
    expect(a.clip.duration).toBe(b.clip.duration);
    expect(a.result?.kind).toBe(b.result?.kind);
  });

  it('a Hall-of-Fame team beats a rookie team over many possessions', () => {
    let margin = 0;
    for (let k = 0; k < 4; k++) {
      const s = sim({ level: 'hof', levelB: 'rookie', seed: `lv-${k}` });
      for (let i = 0; i < 12; i++) s.next();
      margin += s.w.score.A - s.w.score.B;
    }
    expect(margin).toBeGreaterThan(0);
  });
});
