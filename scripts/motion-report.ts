/**
 * Plays every read: the setup, and every outcome of every option at every decision,
 * and reports motion problems. Run: npx vite-node scripts/motion-report.ts
 */
import { ALL_SCENARIOS } from '@/content/scenarios';
import { evaluateDecision } from '@/engine/evaluate';
import { auditClip } from '@/engine/motioncheck';
import { freeze } from '@/engine/resolve';
import { consequenceClip, setupClip } from '@/engine/timeline';

let clips = 0;
let jerks = 0;
let frames = 0;
let overlaps = 0;
let oob = 0;
let foot = 0;
let maxSpeed = 0;
const worst: { id: string; what: string; score: number }[] = [];
const pairs: Record<string, number> = {};

for (const s of ALL_SCENARIOS) {
  const audit = (what: string, clip: ReturnType<typeof setupClip>['clip']) => {
    const a = auditClip(clip);
    clips++;
    frames += Math.round(clip.duration * 30);
    jerks += a.jerks;
    overlaps += a.overlaps.length;
    oob += a.outOfBounds.length;
    foot += a.footMismatch;
    maxSpeed = Math.max(maxSpeed, a.maxSpeed);
    for (const o of a.overlaps) {
      const k = `${s.players.find((p) => p.id === o.a)?.team}${s.players.find((p) => p.id === o.b)?.team}`;
      pairs[k] = (pairs[k] ?? 0) + 1;
    }
    const score = a.overlaps.length * 3 + a.outOfBounds.length * 5 + (a.maxSpeed > 8.2 ? 5 : 0) + a.footMismatch * 0.05;
    if (score > 0) worst.push({ id: s.id, what: `${what}: ${a.issues.join(', ')}${a.footMismatch ? `, foot ${a.footMismatch}` : ''}`, score });
  };
  const { clip } = setupClip(s, 'pro', 'pro');
  audit('setup', clip);
  for (const dpId of Object.keys(s.decisions)) {
    const f = freeze(s, dpId, 'pro', 'pro');
    const e = evaluateDecision(s, dpId, 'pro', 'pro');
    for (const o of e.options) {
      const nid = o.next ?? o.cont;
      const resps = o.responses.length ? o.responses : [null];
      resps.forEach((r, i) => {
        const adv = !!nid && (o.cont !== undefined || i === 0);
        const out = r
          ? { resp: r, made: i % 2 === 0, turnover: false, advanced: adv, stopped: false, option: o.optionId }
          : { resp: { key: 'resp.stopped', vars: {}, actor: '', pts: 0, p: 0, tov: 0 }, made: false, turnover: false, advanced: false, stopped: true, option: o.optionId };
        const next = out.advanced && nid ? freeze(s, nid, 'pro', 'pro') : undefined;
        audit(`${dpId}/${o.optionId}/${r?.key ?? 'stop'}`, consequenceClip(f, out as never, next));
      });
    }
  }
}
worst.sort((a, b) => b.score - a.score);
console.log(JSON.stringify({ clips, jerksPerSecond: +(jerks / (frames / 30)).toFixed(2), overlaps, overlapPairs: pairs, outOfBounds: oob, footMismatchFrames: foot, maxSpeed: +maxSpeed.toFixed(2) }, null, 1));
console.log('worst:');
for (const w of worst.slice(0, 15)) console.log(' ', w.id, '|', w.what);
