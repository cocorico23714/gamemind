/**
 * Help and rotations: who does what when the ball beats its defender.
 *
 * The plan is worked out from positions only (each defender's man, his distance to the
 * ball and to the rim, which side he is on), so it applies to every drive, whatever the
 * play that produced it. The simulator executes the plan; nothing here moves a player.
 *
 *   on the ball   beaten: chase on the driver's hip
 *   helper        steps in front of the drive before the rim
 *   stunt         one pass away at the top: a jab at the ball, then straight back
 *   stay home     strong-side corner: never help off a shooter one pass away
 *   sink          "help the helper": drops onto the helper's man
 *   split         the last weak-side defender guards two until the ball chooses
 *
 * On the kick-out, the plan also says who runs at the catch (the first rotation) and the
 * others take the nearest open man behind him (the X-out).
 */
import { dist, distToRim } from '@/engine/court';
import type { Vec2 } from '@/engine/types';
import { RIM, posA, type World } from '@/sim/core';

export interface HelpPlan {
  kind: 'baseline' | 'middle';
  driver: string;
  onBall: string | null;
  helper: string;
  helperMan: string;
  stunt?: string;
  stay: string[];
  sink?: string;
  split?: string;
  /** The two players the split defender is guarding. */
  splitMen?: [string, string];
}

const toward = (a: Vec2, b: Vec2, d: number): Vec2 => {
  const L = dist(a, b) || 1;
  return { x: a.x + ((b.x - a.x) / L) * d, z: a.z + ((b.z - a.z) / L) * d };
};

/** Corner on the ball side, one pass away: his defender stays attached. */
export const strongCorner = (mp: Vec2, ball: Vec2) => Math.abs(mp.x) > 5.8 && mp.z < 3.2 && Math.sign(mp.x) === Math.sign(ball.x || 1) && dist(mp, ball) < 6.5;

export function planHelp(w: World, man: Record<string, string>, driver: string, kind: 'baseline' | 'middle', withRotations: boolean): HelpPlan | null {
  const hp = posA(w, driver);
  const r = distToRim(hp);
  const defs = w.agents.filter((a) => a.side !== w.offense && man[a.id]);
  const onBall = defs.find((d) => man[d.id] === driver)?.id ?? null;
  const rest = defs.filter((d) => d.id !== onBall);
  if (!rest.length) return null;
  const mp = (d: string) => posA(w, man[d]);
  const stay = rest.filter((d) => strongCorner(mp(d.id), hp)).map((d) => d.id);
  // Where the drive must be met: on its line, before the rim.
  const meet = toward(hp, RIM, Math.min(2.2, Math.max(0, r - 1.0)));
  const weak = rest.filter((d) => Math.sign(mp(d.id).x) !== Math.sign(hp.x || 1));
  const low = [...weak].sort((a, b) => mp(a.id).z - mp(b.id).z)[0];
  const top = rest.filter((d) => !stay.includes(d.id) && mp(d.id).z > 5.2).sort((a, b) => dist(posA(w, a.id), hp) - dist(posA(w, b.id), hp))[0];
  let helper = rest[0];
  let bs = Infinity;
  for (const d of rest) {
    let s = dist(posA(w, d.id), meet) / d.vmax;
    if (stay.includes(d.id)) s += 0.8;
    // Baseline drives belong to the low man; middle drives to whoever protects the rim.
    if (kind === 'baseline' && d.id === low?.id) s -= 0.5;
    if (kind === 'middle' && distToRim(posA(w, d.id)) < 3.2) s -= 0.4;
    // The defender at the top of a middle drive stunts instead of committing.
    if (kind === 'middle' && d.id === top?.id && distToRim(posA(w, d.id)) > 4.2) s += 0.35;
    if (s < bs) {
      bs = s;
      helper = d;
    }
  }
  const plan: HelpPlan = { kind, driver, onBall, helper: helper.id, helperMan: man[helper.id], stay: stay.filter((s) => s !== helper.id) };
  if (kind === 'middle' && top && top.id !== helper.id && dist(posA(w, top.id), hp) < 4.6) plan.stunt = top.id;
  if (!withRotations) return plan;
  const free = rest.filter((d) => d.id !== helper.id && !plan.stay.includes(d.id) && d.id !== plan.stunt);
  // Help the helper: the defender whose own man is farthest from the ball drops.
  const hm = posA(w, plan.helperMan);
  free.sort((a, b) => dist(posA(w, a.id), hm) - dist(mp(a.id), hp) * 0.35 - (dist(posA(w, b.id), hm) - dist(mp(b.id), hp) * 0.35));
  const sink = free[0];
  if (sink) {
    plan.sink = sink.id;
    const last = free[1];
    if (last) {
      plan.split = last.id;
      plan.splitMen = [man[sink.id], man[last.id]];
    } else if (plan.stunt && plan.stunt !== sink.id) {
      // Four defenders involved: the stunter comes back and covers two.
      plan.splitMen = [man[sink.id], man[plan.stunt]];
    }
  }
  return plan;
}

/** Who runs at the catch when the ball is kicked out, and the name of that rotation. */
export function planKick(w: World, plan: HelpPlan, man: Record<string, string>, to: string, catchAt: Vec2): { closer: string; rotation: 'recover' | 'first' | 'second' } | null {
  const own = Object.keys(man).find((d) => man[d] === to);
  const reach = (d: string) => dist(posA(w, d), catchAt) / w.byId[d].vmax;
  if (to === plan.helperMan) {
    // The helper is under the rim: the defender who sank takes his man.
    if (plan.sink) return { closer: plan.sink, rotation: 'first' };
    return own ? { closer: own, rotation: 'recover' } : null;
  }
  if (plan.sink && own === plan.sink) {
    // The sinker's man is open: the defender splitting two runs at him, or the stunter.
    const cands = [plan.split, plan.stunt, plan.sink].filter((x): x is string => !!x);
    cands.sort((a, b) => reach(a) - reach(b));
    const closer = cands[0];
    return { closer, rotation: closer === plan.sink ? 'recover' : 'second' };
  }
  return own ? { closer: own, rotation: 'recover' } : null;
}

/** Where each role stands while the drive is on. */
export function helpSpots(w: World, plan: HelpPlan, man: Record<string, string>, d: string): { to: Vec2; key: string; vars: Record<string, string> } | null {
  const hp = posA(w, plan.driver);
  if (d === plan.stunt) {
    const mp = posA(w, man[d]);
    return { to: { x: mp.x + (hp.x - mp.x) * 0.42, z: mp.z + (hp.z - mp.z) * 0.42 }, key: 'rot-stunt', vars: {} };
  }
  if (d === plan.split && plan.splitMen) {
    const [a, b] = plan.splitMen.map((m) => posA(w, m));
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    return { to: toward(mid, RIM, Math.min(1.4, dist(mid, RIM) * 0.3)), key: 'rot-split', vars: {} };
  }
  return null;
}
