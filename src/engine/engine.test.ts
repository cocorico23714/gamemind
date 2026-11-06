import { ALL_SCENARIOS, SIGNATURE, SCENARIO_BY_ID } from '@/content/scenarios';
import { evaluateDecision } from './evaluate';
import { freeze } from './resolve';
import { consequenceClip, setupClip } from './timeline';
import { sampleOutcome } from './play';
import { sampleAt } from './spacing';
import { rng } from './rng';
import { LEVELS, type Level } from './types';
import { validateScenario } from './schema';

const best = (id: string, dp: string, off: Level, def: Level) => {
  const e = evaluateDecision(SCENARIO_BY_ID[id], dp, off, def);
  const sorted = [...e.options].sort((a, b) => (e.userSide === 'O' ? b.ev - a.ev : a.ev - b.ev));
  return { top: sorted[0].optionId, e, grade: (o: string) => e.options.find((x) => x.optionId === o)!.grade };
};

const PAIRS: [Level, Level][] = [['rookie', 'hof'], ['pro', 'pro'], ['hof', 'rookie'], ['superstar', 'semipro']];

describe('every read is well-formed', () => {
  for (const s of ALL_SCENARIOS) {
    const full = SIGNATURE.includes(s);
    test(s.id, () => {
      const v = validateScenario(s);
      if (!v.success) throw new Error(v.error.issues.map((i) => i.path.join('.') + ': ' + i.message).join('; '));
      const pairs: [Level, Level][] = full ? LEVELS.flatMap((o) => LEVELS.map((d) => [o, d] as [Level, Level])) : PAIRS;
      for (const [off, def] of pairs) {
        for (const dp of Object.keys(s.decisions)) {
          const f = freeze(s, dp, off, def);
          for (const p of Object.values(f.pos)) {
            expect(Number.isFinite(p.x) && Number.isFinite(p.z)).toBe(true);
            expect(Math.abs(p.x)).toBeLessThan(8);
          }
          const e = evaluateDecision(s, dp, off, def);
          expect(e.options.length).toBeGreaterThan(1);
          expect(e.options.some((o) => o.grade === 'excellent')).toBe(true);
          for (const o of e.options) {
            expect(o.ev).toBeGreaterThanOrEqual(0);
            expect(o.ev).toBeLessThan(2.2);
          }
        }
      }
    });
  }
});

describe('clips compile for setup and every consequence', () => {
  for (const s of ALL_SCENARIOS) {
    test(s.id, () => {
      const { clip, frozen } = setupClip(s, 'pro', 'pro');
      expect(clip.duration).toBeGreaterThan(0.5);
      // the setup must end exactly on the freeze
      for (const p of s.players) {
        const end = sampleAt(clip, p.id, clip.duration);
        expect(Math.hypot(end.p.x - frozen.pos[p.id].x, end.p.z - frozen.pos[p.id].z)).toBeLessThan(0.05);
      }
      const e = evaluateDecision(s, s.first, 'pro', 'pro');
      for (const o of e.options) {
        const out = sampleOutcome(o, rng(o.optionId));
        const nid = o.next ?? o.cont;
        const next = out.advanced && nid ? freeze(s, nid, 'pro', 'pro') : undefined;
        const c = consequenceClip(frozen, out, next);
        expect(c.duration).toBeGreaterThan(0.3);
        for (const tr of Object.values(c.tracks)) for (let i = 1; i < tr.length; i++) expect(tr[i].t).toBeGreaterThanOrEqual(tr[i - 1].t);
      }
    });
  }
});

describe('the engine teaches the intended reads', () => {
  test('shade the drive: weak hand toward help', () => expect(best('shade-the-drive', 'iso', 'pro', 'pro').top).toBe('right'));
  test('weak hand trap: force into help against a good offense', () => {
    expect(best('weak-hand-trap', 'iso', 'pro', 'pro').top).toBe('left');
    expect(best('weak-hand-trap', 'iso', 'hof', 'pro').top).toBe('left');
  });
  test('read the low man: the answer depends on the defense level', () => {
    expect(best('read-the-low-man', 'catch', 'pro', 'pro').top).toBe('left');
    expect(best('read-the-low-man', 'paint', 'pro', 'rookie').top).toBe('rim');
    expect(best('read-the-low-man', 'paint', 'pro', 'pro').top).toBe('corner');
    expect(best('read-the-low-man', 'paint', 'pro', 'hof').top).toBe('corner');
  });
  test('pick coverage: blitz a pull-up shooter with a non-passing roller', () => {
    const r = best('pick-coverage', 'screen', 'pro', 'pro');
    expect(r.top).toBe('blitz');
    expect(r.grade('ice')).not.toBe('excellent');
  });
  test('low man tags the roller', () => expect(best('low-man-tag', 'roll', 'pro', 'pro').top).toBe('tag'));
  test('closeouts depend on the player', () => {
    expect(best('closeout-shooter', 'catch', 'pro', 'pro').top).toBe('hard');
    expect(best('closeout-slasher', 'catch', 'pro', 'pro').top).toBe('short');
  });
  test('post defense: never play behind a top post scorer', () => expect(['poor', 'risky']).toContain(best('post-defense', 'seal', 'pro', 'pro').grade('behind')));
  test('two-on-one: protect the rim', () => expect(best('two-on-one', 'twoone', 'pro', 'pro').top).toBe('protect'));
  test('three-on-two: hit the side the back defender left', () => expect(best('three-on-two', 'push', 'pro', 'pro').top).toBe('left'));
  test('switch: feed the mismatch', () => expect(best('exploit-the-switch', 'switch', 'pro', 'pro').top).toBe('post'));
  test('zone: high-low', () => expect(best('beat-the-zone', 'highlow', 'pro', 'pro').top).toBe('dunker'));
  test('drop: take the pull-up', () => expect(best('punish-the-drop', 'drop', 'pro', 'pro').top).toBe('pullup3'));
  test('short roll: corner when the low man helps', () => expect(best('short-roll', 'catch', 'pro', 'pro').top).toBe('corner'));
});

describe('open center at the top of the key', () => {
  test('leave a poor shooter, contest a good one when nobody else protects the rim', () => {
    expect(['show', 'stay']).toContain(best('gen-stretch-22-44-nohelp', 'pop', 'pro', 'pro').top);
    expect(best('gen-stretch-41-58-nohelp', 'pop', 'pro', 'pro').top).toBe('contest');
  });
  test('as the open center, shoot when you can shoot', () => {
    expect(best('gen-stretch-off-42-60', 'catch', 'pro', 'pro').top).toBe('shoot');
  });
});

describe('full possessions', () => {
  test('the hedge possession has three decisions with the user following the ball', () => {
    const s = SCENARIO_BY_ID['possession-hedge'];
    expect(Object.keys(s.decisions)).toHaveLength(3);
    expect(s.decisions.shortroll.actor).toBe('o5');
    expect(s.decisions.corner.actor).toBe('o3');
    expect(best('possession-hedge', 'hedge', 'pro', 'pro').top).toBe('pocket');
  });
  test('defensive choices continue the play', () => {
    const e = evaluateDecision(SCENARIO_BY_ID['possession-lowman'], 'roll', 'pro', 'pro');
    expect(e.options.every((o) => o.cont === 'closeout')).toBe(true);
    const out = sampleOutcome(e.options[0], rng(1));
    expect(out.advanced).toBe(true);
  });
  test('library has hundreds of reads', () => expect(ALL_SCENARIOS.length).toBeGreaterThanOrEqual(180));
});

describe('difficulty is behaviour, and offense and defense are independent', () => {
  test('defense level moves help defenders, not speed', () => {
    const s = SCENARIO_BY_ID['read-the-low-man'];
    const a = freeze(s, 'paint', 'pro', 'rookie').pos.d4;
    const b = freeze(s, 'paint', 'pro', 'hof').pos.d4;
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3);
  });
  test('offense level changes how hard mistakes are punished', () => {
    const s = 'low-man-tag';
    const rookie = evaluateDecision(SCENARIO_BY_ID[s], 'roll', 'rookie', 'pro').options.find((o) => o.optionId === 'sink')!;
    const hof = evaluateDecision(SCENARIO_BY_ID[s], 'roll', 'hof', 'pro').options.find((o) => o.optionId === 'sink')!;
    expect(hof.ev).toBeGreaterThan(rookie.ev);
  });
  test('rookie offense vs hall of fame defense differs from the reverse', () => {
    const s = SCENARIO_BY_ID['read-the-low-man'];
    const x = evaluateDecision(s, 'paint', 'rookie', 'hof').options.map((o) => o.ev);
    const y = evaluateDecision(s, 'paint', 'hof', 'rookie').options.map((o) => o.ev);
    expect(x).not.toEqual(y);
  });
});

describe('decision quality is separate from outcome', () => {
  test('an excellent shot still misses, at about the modelled rate', () => {
    const e = evaluateDecision(SCENARIO_BY_ID['three-on-two'], 'push', 'pro', 'pro');
    const o = e.options.find((x) => x.optionId === 'left')!;
    expect(o.grade).toBe('excellent');
    const r = rng(42);
    let made = 0;
    let shots = 0;
    for (let i = 0; i < 4000; i++) {
      const out = sampleOutcome(o, r);
      if (out.turnover) continue;
      shots++;
      if (out.made) made++;
    }
    const p = o.responses[0].p;
    expect(Math.abs(made / shots - p)).toBeLessThan(0.03);
    expect(made).toBeLessThan(shots); // good shots miss
  });
  test('sampling is reproducible', () => {
    const e = evaluateDecision(SCENARIO_BY_ID['pick-coverage'], 'screen', 'pro', 'pro');
    const a = sampleOutcome(e.options[0], rng('seed'));
    const b = sampleOutcome(e.options[0], rng('seed'));
    expect(a).toEqual(b);
  });
});
