/**
 * Runtime validation for scenario configurations. Studio imports and custom
 * scenarios go through this before the engine sees them.
 */
import { z } from 'zod';

const bi = z.object({ en: z.string().min(1), fr: z.string().min(1) });
const vec = z.object({ x: z.number().min(-8).max(8), z: z.number().min(-0.5).max(14.5) });
const spotRef = z.union([z.string(), vec]);
const side = z.enum(['left', 'right']);
const pass = z.enum(['chest', 'bounce', 'skip', 'lob', 'pocket', 'kick', 'dump']);
const shot = z.enum(['rim', 'floater', 'mid', 'three', 'pullup2', 'pullup3']);
const anim = z.enum(['idle', 'stance', 'run', 'jog', 'slide', 'dribble', 'screen', 'shoot', 'pass', 'catch', 'closeout', 'post', 'box', 'contest']);
const r100 = z.number().min(0).max(100);
const p01 = z.number().min(0).max(1);

const attrs = z.object({
  three: r100, mid: r100, finishing: r100, passing: r100, handle: r100,
  perimeterD: r100, interiorD: r100, rimProtect: r100, speed: r100, iq: r100,
});

const model = z
  .object({
    drive: z.object({ left: z.object({ fg: p01, tov: p01, pullup: p01 }).optional(), right: z.object({ fg: p01, tov: p01, pullup: p01 }).optional() }).optional(),
    stopDrive: z.object({ left: p01.optional(), right: p01.optional() }).optional(),
    catchShoot3: p01.optional(),
    pullup3: p01.optional(),
    pullup2: p01.optional(),
    rollFinish: p01.optional(),
    postPPP: z.number().min(0).max(2).optional(),
  })
  .optional();

const scouting = z.object({ title: bi, columns: z.array(bi), rows: z.array(z.object({ label: bi, values: z.array(z.string()) })), note: bi.optional() });

const player = z.object({
  id: z.string().min(1),
  team: z.enum(['O', 'D']),
  pos: z.enum(['PG', 'SG', 'SF', 'PF', 'C']),
  name: z.string().min(1),
  number: z.number().int().min(0).max(99),
  heightCm: z.number().min(160).max(235),
  role: bi,
  guards: z.string().optional(),
  attrs,
  model,
  tendencies: z.array(bi).optional(),
  strengths: z.array(bi).optional(),
  weaknesses: z.array(bi).optional(),
  scouting: scouting.optional(),
});

const action = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('shoot'), shot }),
  z.object({ kind: z.literal('pass'), to: z.string(), pass, then: z.enum(['shoot', 'finish', 'attack', 'post']), next: z.string().optional() }),
  z.object({ kind: z.literal('drive'), side, to: spotRef, next: z.string().optional(), screen: z.enum(['use', 'reject']).optional() }),
  z.object({ kind: z.literal('reset') }),
  z.object({ kind: z.literal('force'), side: z.enum(['left', 'right', 'straight']) }),
  z.object({ kind: z.literal('coverage'), coverage: z.enum(['drop', 'hedge', 'switch', 'blitz', 'ice']) }),
  z.object({ kind: z.literal('lowman'), action: z.enum(['tag', 'stay', 'sink', 'stunt']) }),
  z.object({ kind: z.literal('closeout'), style: z.enum(['hard', 'short', 'flyby', 'stay']) }),
  z.object({ kind: z.literal('post'), style: z.enum(['front', 'three-quarter', 'behind', 'double']) }),
  z.object({ kind: z.literal('transition'), style: z.enum(['stop-ball', 'protect-rim', 'split']) }),
  z.object({ kind: z.literal('chase'), style: z.enum(['trail', 'under', 'top-lock', 'switch']) }),
  z.object({ kind: z.literal('stretch'), style: z.enum(['contest', 'show', 'stay']) }),
]);

const defender = z.object({
  role: z.enum(['onball', 'help', 'low', 'nail', 'rim', 'deny', 'stay', 'trap', 'zone']),
  help: spotRef.optional(),
  shade: z.number().optional(),
  disguise: spotRef.optional(),
  at: spotRef.optional(),
});

const decision = z.object({
  id: z.string(),
  prompt: bi,
  ball: z.string(),
  offense: z.record(spotRef),
  defense: z.record(defender),
  options: z.array(z.object({ id: z.string(), label: bi, action, insight: bi, concepts: z.array(z.string()).optional(), next: z.string().optional() })).min(2),
  driveTargets: z.object({ left: spotRef.optional(), right: spotRef.optional() }).optional(),
  variation: bi.optional(),
  actor: z.string().optional(),
});

type SetupOpShape = { op: string; [k: string]: unknown };
const setupOp: z.ZodType<SetupOpShape> = z.lazy(() =>
  z.union([
    z.object({ op: z.literal('pass'), from: z.string(), to: z.string(), pass: pass.optional() }),
    z.object({ op: z.literal('move'), id: z.string(), to: spotRef, anim: anim.optional() }),
    z.object({ op: z.literal('screen'), id: z.string(), at: spotRef }),
    z.object({ op: z.literal('dribble'), id: z.string(), to: spotRef }),
    z.object({ op: z.literal('wait'), dur: z.number().min(0).max(5) }),
    z.object({ op: z.literal('together'), ops: z.array(setupOp) }),
  ]),
);

export const scenarioSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/),
    mode: z.enum(['offense', 'defense']),
    tier: z.number().int().min(1).max(8),
    title: bi,
    summary: bi,
    situation: bi,
    clock: z.object({ quarter: z.number().int().min(1).max(5), game: z.string(), shot: z.number().min(0).max(24), score: z.tuple([z.number(), z.number()]) }),
    user: z.string(),
    players: z.array(player).length(10),
    start: z.record(spotRef).optional(),
    startBall: z.string().optional(),
    setup: z.array(setupOp),
    first: z.string(),
    decisions: z.record(decision),
    concepts: z.array(z.string()),
    custom: z.boolean().optional(),
  })
  .superRefine((s, ctx) => {
    const ids = new Set(s.players.map((p) => p.id));
    if (s.players.filter((p) => p.team === 'O').length !== 5) ctx.addIssue({ code: 'custom', message: 'Exactly five offensive players are required.' });
    if (!ids.has(s.user)) ctx.addIssue({ code: 'custom', message: `The user player "${s.user}" is not in the roster.` });
    if (!s.decisions[s.first]) ctx.addIssue({ code: 'custom', message: `The first decision "${s.first}" does not exist.` });
    for (const p of s.players) if (p.guards && !ids.has(p.guards)) ctx.addIssue({ code: 'custom', message: `${p.id} guards an unknown player.` });
    for (const d of Object.values(s.decisions)) {
      if (!ids.has(d.ball)) ctx.addIssue({ code: 'custom', message: `Decision ${d.id}: the ball handler is unknown.` });
      for (const o of d.options) {
        const n = 'next' in o.action ? o.action.next : undefined;
        if (n && !s.decisions[n]) ctx.addIssue({ code: 'custom', message: `Option ${o.id} leads to an unknown decision "${n}".` });
        if (o.next && !s.decisions[o.next]) ctx.addIssue({ code: 'custom', message: `Option ${o.id} continues to an unknown decision "${o.next}".` });
        if (o.action.kind === 'pass' && !ids.has(o.action.to)) ctx.addIssue({ code: 'custom', message: `Option ${o.id} passes to an unknown player.` });
      }
    }
  });

export function validateScenario(input: unknown) {
  return scenarioSchema.safeParse(input);
}
