import { COURT, dist, isThree, lerp, spot, toward } from './court';
import { DEFENSE, OFFENSE } from './difficulty';
import type { DecisionPoint, Level, PlayerDef, Scenario, Vec2 } from './types';

export interface Frozen {
  scenario: Scenario;
  dp: DecisionPoint;
  off: Level;
  def: Level;
  pos: Record<string, Vec2>;
  ball: string;
  players: Record<string, PlayerDef>;
  /** defender id guarding each offensive player */
  guardOf: Record<string, string>;
}

export function playersById(s: Scenario): Record<string, PlayerDef> {
  return Object.fromEntries(s.players.map((p) => [p.id, p]));
}

/**
 * Resolve the positions of all ten players at a decision point for a pair of levels.
 * Authors write the ideal; the levels decide how close each side gets to it.
 */
export function freeze(s: Scenario, dpId: string, off: Level, def: Level): Frozen {
  const dp = s.decisions[dpId];
  if (!dp) throw new Error(`Unknown decision "${dpId}" in ${s.id}`);
  const players = playersById(s);
  const O = OFFENSE[off];
  const D = DEFENSE[def];
  const pos: Record<string, Vec2> = {};

  const ideal: Record<string, Vec2> = {};
  for (const [id, ref] of Object.entries(dp.offense)) ideal[id] = spot(ref);
  const ballPos = ideal[dp.ball];

  // Offense: lower levels drift toward the ball and crowd the action.
  for (const [id, p] of Object.entries(ideal)) {
    if (id === dp.ball || id === (dp.actor ?? s.user)) {
      pos[id] = p;
      continue;
    }
    const d = dist(p, ballPos);
    const drifted = toward(p, ballPos, Math.min(d * 0.28, 2.6));
    let q = lerp(drifted, p, O.spacing);
    // Shooters drift along the arc, never inside it.
    if (isThree(p) && !isThree(q)) {
      if (p.z <= 2.99) q = { x: Math.sign(p.x) * 6.8, z: Math.min(q.z, 2.8) };
      else {
        const d = dist(q, COURT.rim);
        q = { x: COURT.rim.x + ((q.x - COURT.rim.x) * 6.95) / d, z: COURT.rim.z + ((q.z - COURT.rim.z) * 6.95) / d };
      }
    }
    pos[id] = q;
  }

  const guardOf: Record<string, string> = {};
  for (const p of s.players) if (p.team === 'D' && p.guards) guardOf[p.guards] = p.id;

  // Defense: ball–you–man home spot, then toward the ideal help spot by help depth.
  for (const [id, plan] of Object.entries(dp.defense)) {
    const me = players[id];
    const manId = me?.guards;
    const man = manId ? pos[manId] : undefined;
    if (plan.at) {
      pos[id] = spot(plan.at);
      continue;
    }
    if (!man) {
      pos[id] = plan.help ? spot(plan.help) : { x: 0, z: 3 };
      continue;
    }
    if (plan.role === 'onball' || plan.role === 'trap') {
      const base = toward(man, COURT.rim, 1.0);
      const shade = (plan.shade ?? 0) * (D.shade / 0.6);
      pos[id] = { x: base.x + shade, z: base.z };
      continue;
    }
    // Home: slightly off the man toward the line between ball and rim.
    const ballLine = lerp(ballPos, COURT.rim, 0.55);
    const home = toward(man, ballLine, plan.role === 'stay' || plan.role === 'deny' ? 0.9 : 1.3);
    if (plan.role === 'stay' || !plan.help) {
      pos[id] = home;
      continue;
    }
    pos[id] = lerp(home, spot(plan.help), D.helpDepth);
  }

  separate(pos, players);
  return { scenario: s, dp, off, def, pos, ball: dp.ball, players, guardOf };
}

/** Disguised pre-position for the setup clip (Superstar and Hall of Fame defenses). */
export function disguisePositions(s: Scenario, dpId: string, def: Level): Record<string, Vec2> {
  if (!DEFENSE[def].disguise) return {};
  const dp = s.decisions[dpId];
  const out: Record<string, Vec2> = {};
  for (const [id, plan] of Object.entries(dp.defense)) if (plan.disguise) out[id] = spot(plan.disguise);
  return out;
}

/**
 * Two bodies cannot stand on the same spot. Teammates keep at least 0.9 m apart and
 * opponents may touch (0.6 m). The defender gives way to the offensive player.
 */
function separate(pos: Record<string, Vec2>, players: Record<string, { team: 'O' | 'D' }>) {
  const ids = Object.keys(pos);
  for (let iter = 0; iter < 6; iter++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i];
        const b = ids[j];
        const same = players[a]?.team === players[b]?.team;
        const min = same ? 0.9 : 0.6;
        const dx = pos[b].x - pos[a].x;
        const dz = pos[b].z - pos[a].z;
        const d = Math.hypot(dx, dz);
        if (d >= min) continue;
        const nx = d < 1e-4 ? 1 : dx / d;
        const nz = d < 1e-4 ? 0 : dz / d;
        const push = min - d;
        // Offense keeps its spot against a defender; teammates share the move.
        const ka = same ? 0.5 : players[a]?.team === 'D' ? 1 : 0;
        const kb = same ? 0.5 : players[b]?.team === 'D' ? 1 : 0;
        pos[a] = { x: pos[a].x - nx * push * ka, z: pos[a].z - nz * push * ka };
        pos[b] = { x: pos[b].x + nx * push * kb, z: pos[b].z + nz * push * kb };
        moved = true;
      }
    if (!moved) break;
  }
}
