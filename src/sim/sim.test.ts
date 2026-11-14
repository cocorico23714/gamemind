import { describe, expect, it } from 'vitest';
import { auditClip } from '@/engine/motioncheck';
import { Simulation } from './index';
import { TEAM_A, TEAM_B } from './rosters';
import type { DefSystem, OffAction, OffSystem, StartKind } from './core';
import { planHelp } from '@/brain/rotations';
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
  const DEFS: DefSystem[] = ['man', 'switch', 'drop', 'hedge', 'blitz', 'ice', 'zone23', 'zone32', 'zone131', 'zone122', 'zone212', 'zone113', 'zoneBox1', 'zoneDiamond1', 'zoneTri2', 'pressure', 'press'];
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
    const want: [DefSystem, string][] = [['drop', 'pnr-sd-drop'], ['hedge', 'pnr-hedge'], ['blitz', 'pnr-blitz'], ['switch', 'switch']];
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
    for (let k = 0; k < 20; k++) {
      const s = sim({ level: 'hof', levelB: 'rookie', seed: `lv-${k}` });
      for (let i = 0; i < 16; i++) s.next();
      margin += s.w.score.A - s.w.score.B;
    }
    expect(margin).toBeGreaterThan(0);
  });
});

describe('basketball brain: pick-and-roll and reads', () => {
  it('a stuck guard leads to a late switch and a called mismatch', () => {
    let lateSwitch = 0;
    for (let i = 0; i < 30; i++) {
      const p = sim({ action: 'highPnR', defense: 'drop', seed: `ls${i}` }).next();
      const keys = tasksOf(p, DEF_IDS);
      if (keys.includes('pnr-stuck')) {
        expect(keys).toContain('pnr-late-switch');
        lateSwitch++;
      }
    }
    expect(lateSwitch).toBeGreaterThan(0);
  });

  it('against a hedge the low man tags the roller and the next man splits', () => {
    let tags = 0;
    for (let i = 0; i < 12; i++) {
      const keys = tasksOf(sim({ action: 'highPnR', defense: 'hedge', seed: `hg${i}` }).next(), DEF_IDS);
      if (keys.includes('pnr-tag')) tags++;
    }
    expect(tags).toBeGreaterThanOrEqual(3);
  });

  it('spacers fill both corners and the weak 45 during the pick-and-roll', () => {
    const keys = tasksOf(sim({ action: 'highPnR', defense: 'drop', seed: 'sp1' }).next(), OFF_IDS);
    for (const k of ['pnr-strong-corner', 'pnr-weak-corner', 'pnr-weak-45', 'pnr-screen', 'pnr-use']) expect(keys).toContain(k);
  });

  it('explore mode stops at reads, continues after a choice, and rewinds', () => {
    const s = sim({ action: 'highPnR', defense: 'hedge', seed: 'ex1' });
    s.setExplore(true);
    s.begin();
    const first = s.advance();
    expect(first.decision).toBeDefined();
    expect(first.decision!.options.length).toBeGreaterThan(2);
    const snap = s.snapshot();
    const pass = first.decision!.options.find((o) => o.kind === 'pass')!;
    s.choose(pass.id);
    const second = s.advance();
    expect(second.clip.duration).toBeGreaterThan(first.clip.duration);
    // Rewind: the same read comes back with the same options.
    s.restore(snap);
    const again = s.advance();
    expect(again.decision?.options.map((o) => o.id)).toEqual(first.decision!.options.map((o) => o.id));
  });

  it('the model’s way finishes the possession from a snapshot', () => {
    const s = sim({ action: 'highPnR', defense: 'drop', seed: 'mw1' });
    s.setExplore(true);
    s.begin();
    const snap = s.snapshot();
    const m = Simulation.modelWay(snap);
    expect(m.result).toBeDefined();
  });
});

describe('basketball brain: off-ball screens', () => {
  const ACTS: OffAction[] = ['pindown', 'flare', 'backscreen', 'ucla', 'stagger', 'zipper', 'iverson', 'floppy', 'elevator', 'hammer', 'chicago'];
  it.each(ACTS)('%s runs cleanly: screen set, cutter comes off it, nobody overlaps', (a) => {
    for (let i = 0; i < 4; i++) {
      const p = sim({ action: a, seed: `os-${a}-${i}` }).next();
      expect(p.result).toBeDefined();
      expect(auditClip(p.clip).overlaps.length).toBe(0);
      if (p.result?.kind === 'turnover') continue; // a stolen first pass ends the play early
      const keys = tasksOf(p, OFF_IDS);
      expect(keys).toContain('os-set-screen');
      expect(keys.some((k) => ['os-curl', 'os-fade', 'os-straight', 'os-backdoor'].includes(k))).toBe(true);
    }
  });

  it('the cutter reads his defender: denied on top means back door, a switch means the defenders trade', () => {
    const deny = tasksOf(sim({ action: 'pindown', defense: 'pressure', seed: 'tl1' }).next(), [...OFF_IDS, ...DEF_IDS]);
    expect(deny).toContain('os-toplock');
    expect(deny).toContain('os-backdoor');
    const sw = tasksOf(sim({ action: 'stagger', defense: 'switch', seed: 'sw1' }).next(), DEF_IDS);
    expect(sw).toContain('switch');
  });

  it('a curl is bumped by the screener’s defender and the screener pops', () => {
    let seen = 0;
    for (let i = 0; i < 12; i++) {
      const keys = tasksOf(sim({ action: 'pindown', seed: `cb${i}` }).next(), [...OFF_IDS, ...DEF_IDS]);
      if (keys.includes('os-curl')) {
        expect(keys).toContain('os-bump-curl');
        expect(keys).toContain('os-pop');
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('basketball brain: Horns, Spain, ram, drag and handoffs', () => {
  const run = (offense: OffSystem, action: OffAction, defense: DefSystem, start: StartKind, need: string[]) => {
    let ok = 0;
    for (let i = 0; i < 6; i++) {
      const p = sim({ offense, action, defense, start, seed: `hx-${action}-${i}` }).next();
      expect(auditClip(p.clip).overlaps.length).toBe(0);
      const keys = tasksOf(p, [...OFF_IDS, ...DEF_IDS]);
      if (need.every((k) => keys.includes(k))) ok++;
    }
    return ok;
  };
  it('Horns: bigs at the elbows, one screens and the other pops', () => expect(run('horns', 'highPnR', 'drop', 'set', ['horns-elbow', 'horns-pop', 'pnr-screen'])).toBeGreaterThanOrEqual(5));
  it('Horns twist: a second screen the other way', () => expect(run('horns', 'hornsTwist', 'drop', 'set', ['pnr-rescreen'])).toBeGreaterThanOrEqual(5));
  it('Spain: the back screen hits the big’s defender, then the screener pops', () => expect(run('5out', 'spain', 'drop', 'set', ['spain-back-screen', 'spain-screened', 'spain-pop'])).toBeGreaterThanOrEqual(5));
  it('Ram: the big’s defender is screened before the ball screen', () => expect(run('5out', 'ram', 'drop', 'set', ['ram-screen', 'ram-screened', 'pnr-screen'])).toBeGreaterThanOrEqual(5));
  it('Drag: the ball screen comes in the flow of the break', () => expect(run('5out', 'drag', 'drop', 'defRebound', ['lane', 'pnr-screen'])).toBeGreaterThanOrEqual(5));
  it('Double drag: two screens, first rolls, second pops', () => expect(run('5out', 'doubleDrag', 'drop', 'defRebound', ['pnr-second-screen', 'pnr-roll', 'pnr-pop'])).toBeGreaterThanOrEqual(5));
  it('Handoff: the guard takes it from the big, who rolls; denied, he goes back door', () => {
    expect(run('5out', 'dho', 'man', 'set', ['os-handoff', 'pnr-roll'])).toBeGreaterThanOrEqual(5);
    expect(run('5out', 'dho', 'pressure', 'set', ['os-backdoor'])).toBeGreaterThanOrEqual(4);
  });
});

describe('basketball brain: post play', () => {
  const keysOf = (action: OffAction, defense: DefSystem, n = 10) => {
    const all = new Set<string>();
    for (let i = 0; i < n; i++) {
      const p = sim({ offense: '4out1in', action, defense, seed: `po-${action}-${defense}-${i}` }).next();
      expect(auditClip(p.clip).overlaps.length).toBe(0);
      for (const k of tasksOf(p, [...OFF_IDS, ...DEF_IDS])) all.add(k);
    }
    return all;
  };
  it('post-up: seal, entry, back-down, and a move chosen from how the defender plays', () => {
    const k = keysOf('post', 'man', 16);
    for (const need of ['post-seal', 'post-entry-angle', 'post-behind', 'post-backdown']) expect(k.has(need), need).toBe(true);
    expect(['finish-dropstep', 'finish-hook', 'finish-upunder', 'finish-faceup'].filter((m) => k.has(m)).length).toBeGreaterThanOrEqual(2);
    expect(k.has('post-dig') || k.has('post-double')).toBe(true);
  });
  it('a pressing defense fronts the post with help behind for the lob', () => {
    const k = keysOf('post', 'pressure', 4);
    expect(k.has('post-front')).toBe(true);
    expect(k.has('post-lob-help')).toBe(true);
  });
  it('duck-in and post split run their extra actions', () => {
    expect(keysOf('duckIn', 'man', 4).has('post-duck-in')).toBe(true);
    const k = keysOf('postSplit', 'man', 6);
    expect(k.has('post-split-screen') && k.has('post-split-cut')).toBe(true);
  });
});

describe('zones, junk defenses and zone presses', () => {
  it('junk defenses: the chaser denies the scorer while the others play zone', () => {
    for (const d of ['zoneBox1', 'zoneDiamond1', 'zoneTri2'] as DefSystem[]) {
      const keys = tasksOf(sim({ offense: 'motion', defense: d, seed: `jk-${d}` }).next(), DEF_IDS);
      expect(keys, d).toContain('junk-deny');
      expect(keys.some((k) => k.startsWith('zone')), d).toBe(true);
    }
  });
  it('zone presses: shape, trap, then everyone gets back once the ball crosses half court', () => {
    for (const d of ['press221', 'press1211'] as DefSystem[]) {
      let traps = 0;
      for (let i = 0; i < 6; i++) {
        const p = sim({ defense: d, start: 'madeBasket', seed: `zp-${d}-${i}` }).next();
        expect(p.result).toBeDefined();
        expect(auditClip(p.clip).overlaps.length).toBe(0);
        const keys = tasksOf(p, DEF_IDS);
        expect(keys).toContain('zp-safety');
        if (keys.includes('zp-trap')) traps++;
      }
      expect(traps, d).toBeGreaterThanOrEqual(3);
    }
  });
  it('press break: the trapped handler picks the ball up and finds an outlet; the press takes the ball away sometimes, not always', () => {
    for (const d of ['press221', 'press1211'] as DefSystem[]) {
      let outs = 0;
      let lost = 0;
      const N = 40;
      for (let i = 0; i < N; i++) {
        const p = sim({ defense: d, start: 'madeBasket', seed: `pb-${d}-${i}` }).next();
        const keys = tasksOf(p, OFF_IDS);
        if (keys.includes('pb-pickup') && keys.includes('pb-pass')) outs++;
        if (keys.includes('pb-pickup')) expect(keys.some((k) => k === 'pb-middle' || k === 'pb-sideline' || k === 'pb-reverse'), d).toBe(true);
        if (p.result?.kind === 'turnover') lost++;
      }
      expect(outs, d).toBeGreaterThanOrEqual(8);
      expect(lost, d).toBeGreaterThan(0);
      expect(lost, d).toBeLessThan(N / 2);
    }
  });
});

describe('basketball brain: help and rotations', () => {
  const keysFor = (action: OffAction, n: number) => Array.from({ length: n }, (_, i) => tasksOf(sim({ action, seed: `rt-${action}-${i}` }).next(), DEF_IDS));
  it('a drive brings a helper and a second defender who sinks onto the helper’s man', () => {
    for (const action of ['wingDrive', 'cornerDrive', 'baselineDrive', 'topDrive'] as OffAction[]) {
      const runs = keysFor(action, 10);
      expect(runs.filter((k) => k.includes('help') && k.includes('rotate')).length, action).toBeGreaterThanOrEqual(7);
    }
  });
  it('middle drives draw a stunt from one pass away; the strong-side corner stays home', () => {
    expect(keysFor('topDrive', 10).filter((k) => k.includes('rot-stunt')).length).toBeGreaterThanOrEqual(6);
    expect(keysFor('wingDrive', 10).filter((k) => k.includes('rot-stay-home')).length).toBeGreaterThanOrEqual(6);
  });
  it('the weak side splits two, the sinker closes out on the kick-out, the others X-out', () => {
    const runs = keysFor('baselineDrive', 24);
    expect(runs.filter((k) => k.includes('rot-split')).length).toBeGreaterThanOrEqual(12);
    expect(runs.filter((k) => k.includes('rot-closeout')).length).toBeGreaterThanOrEqual(5);
    expect(runs.filter((k) => k.includes('rot-xout')).length).toBeGreaterThanOrEqual(5);
  });
  it('nobody holds two roles in a help plan, and the helper is not the strong-side corner defender', () => {
    const man = Object.fromEntries(DEF_IDS.map((d, i) => [d, OFF_IDS[i]]));
    for (const driver of OFF_IDS) {
      for (const kind of ['baseline', 'middle'] as const) {
        const s = sim({ offense: '5out', seed: `rp-${driver}` });
        const p = planHelp(s.w, man, driver, kind, true)!;
        expect(p).toBeTruthy();
        const roles = [p.helper, p.sink, p.split, p.stunt, ...p.stay].filter(Boolean);
        expect(new Set(roles).size, `${driver} ${kind}`).toBe(roles.length);
        expect(roles).not.toContain(p.onBall);
        expect(p.sink).toBeTruthy();
        // The helper's man and the sinker's man are different players.
        expect(man[p.sink!]).not.toBe(p.helperMan);
      }
    }
  });
});

describe('basketball brain: transition', () => {
  const runs = (start: StartKind, n: number) => Array.from({ length: n }, (_, i) => sim({ start, seed: `tb-${start}-${i}` }).next());
  const keys = (p: ReturnType<Simulation['next']>) => tasksOf(p, [...OFF_IDS, ...DEF_IDS]);
  it('after a rebound the five corridors are filled: two wide, a rim run, a trailer', () => {
    for (const p of runs('defRebound', 5)) {
      const k = keys(p);
      expect(k).toContain('lane');
      expect(k).toContain('rim-run');
      expect(k).toContain('trail');
      expect(auditClip(p.clip).overlaps.length).toBe(0);
    }
  });
  it('two against one: the count is called, the lone defender delays, the ball is dished and it usually scores', () => {
    const ps = runs('break2on1', 20);
    for (const p of ps) expect(p.clip.log.some((l) => l.text.en.includes('2 against 1'))).toBe(true);
    expect(ps.filter((p) => keys(p).includes('tr-lone')).length).toBe(20);
    expect(ps.filter((p) => keys(p).includes('tr-advantage-pass')).length).toBeGreaterThanOrEqual(12);
    expect(ps.filter((p) => p.result?.kind === 'made').length).toBeGreaterThanOrEqual(13);
  });
  it('three against two: the defense plays a tandem and the wings cut to the rim', () => {
    const ps = runs('break3on2', 12);
    for (const p of ps) {
      expect(p.clip.log.some((l) => l.text.en.includes('3 against 2'))).toBe(true);
      expect(keys(p)).toContain('tr-tandem-top');
      expect(keys(p)).toContain('tr-tandem-low');
      expect(auditClip(p.clip).overlaps.length).toBe(0);
    }
    expect(ps.filter((p) => keys(p).includes('tr-wide-cut')).length).toBeGreaterThanOrEqual(9);
  });
  it('in explore mode the break is a read: the count is in the question', () => {
    const s = sim({ start: 'break3on2', seed: 'tb-ex' });
    s.setExplore(true);
    s.begin();
    const first = s.advance();
    expect(first.decision).toBeDefined();
    expect(first.decision!.read.en).toContain('3 against 2');
    expect(first.decision!.options.some((o) => o.kind === 'pass')).toBe(true);
  });
  it('no numbers, no break: a set defense is not attacked as a fast break', () => {
    for (const p of runs('defRebound', 6)) expect(p.clip.log.some((l) => l.text.en.startsWith('Fast break'))).toBe(false);
  });
});
