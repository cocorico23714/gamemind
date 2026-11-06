import { ALL_SCENARIOS } from '@/content/scenarios';
import { evaluateDecision } from './evaluate';
import { auditClip } from './motioncheck';
import { sampleOutcome } from './play';
import { freeze } from './resolve';
import { rng } from './rng';
import { consequenceClip, setupClip } from './timeline';

/** Every setup and every option of every read must move like real bodies. */
describe('players move like athletes', () => {
  for (const s of ALL_SCENARIOS) {
    test(s.id, () => {
      const clips = [setupClip(s, 'pro', 'pro').clip];
      const f = freeze(s, s.first, 'pro', 'pro');
      for (const o of evaluateDecision(s, s.first, 'pro', 'pro').options) {
        const out = sampleOutcome(o, rng(o.optionId));
        const nid = o.next ?? o.cont;
        clips.push(consequenceClip(f, out, out.advanced && nid ? freeze(s, nid, 'pro', 'pro') : undefined));
      }
      for (const c of clips) {
        const a = auditClip(c);
        expect(a.overlaps, 'bodies inside each other').toEqual([]);
        expect(a.maxSpeed, 'faster than a sprinter').toBeLessThan(9.6);
        expect(a.jerks / Math.max(1, c.duration), 'instant changes of speed per second').toBeLessThan(2.5);
      }
    });
  }
});
