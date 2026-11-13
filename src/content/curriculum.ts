/**
 * The curriculum is generated from content, never hand-numbered. Every concept
 * produces five levels; every scenario produces nine difficulty levels; every
 * stage ends with a checkpoint and every tier with an exam. Adding a concept or a
 * scenario grows the journey automatically.
 */
import type { Bi, Level as Diff } from '@/engine/types';
import { rng } from '@/engine/rng';
import { ALL_SCENARIOS, GENERATED_IDS, SIGNATURE } from './scenarios/levels';
import { T1, T2, T3, T4 } from './taxonomy-a';
import { T5, T6, T7, T8 } from './taxonomy-b';
import { X1, X2, X3, X4, X5, X6, X7 } from './taxonomy-c';
import type { Concept, Tier } from './taxonomy-types';
import { b } from './kit';

export const TIERS: Tier[] = [
  { n: 1, name: b('Basketball Foundations', 'Les fondations'), tagline: b('The court, the rules, the five positions and the core skills.', 'Le terrain, les règles, les cinq postes et les fondamentaux.'), stages: [...T1, ...X1] },
  { n: 2, name: b('Offensive Fundamentals', 'Fondamentaux offensifs'), tagline: b('Screens, cuts and the two-player actions every offense is built on.', 'Écrans, coupes et actions à deux sur lesquels repose toute attaque.'), stages: [...T2, ...X2] },
  { n: 3, name: b('Defensive Fundamentals', 'Fondamentaux défensifs'), tagline: b('Guarding the ball, helping, recovering and defending screens.', 'Défendre le porteur, aider, revenir et défendre les écrans.'), stages: [...T3, ...X3] },
  { n: 4, name: b('Offensive Systems', 'Systèmes offensifs'), tagline: b('How actions combine into offenses, sets and counters.', 'Comment les actions se combinent en attaques, systèmes et réponses.'), stages: [...T4, ...X4] },
  { n: 5, name: b('Defensive Systems', 'Systèmes défensifs'), tagline: b('Man, zone, presses and the rules that hold them together.', 'Individuelle, zones, presses et les règles qui les tiennent.'), stages: [...T5, ...X5] },
  { n: 6, name: b('Advanced Tactics', 'Tactique avancée'), tagline: b('Creating, preserving and taking away advantages.', 'Créer, conserver et retirer des avantages.'), stages: [...T6, ...X6] },
  { n: 7, name: b('Game Intelligence', 'Intelligence de jeu'), tagline: b('Reading tendencies, the clock and the scouting report.', 'Lire les tendances, le chrono et le scouting.'), stages: [...T7, ...X7] },
  { n: 8, name: b('Elite Basketball Intelligence', 'Intelligence d’élite'), tagline: b('Building systems and thinking like a coach.', 'Construire des systèmes et penser comme un coach.'), stages: T8 },
];

export const CONCEPTS: Concept[] = TIERS.flatMap((t) => t.stages.flatMap((s) => s.concepts));
export const CONCEPT_BY_ID: Record<string, Concept> = Object.fromEntries(CONCEPTS.map((c) => [c.id, c]));

/** Scenarios that show a concept in 3D. */
export function scenariosFor(conceptId: string) {
  const hit = (s: (typeof ALL_SCENARIOS)[number]) => s.concepts.includes(conceptId) || Object.values(s.decisions).some((d) => d.options.some((o) => o.concepts?.includes(conceptId)));
  return [...SIGNATURE.filter(hit), ...ALL_SCENARIOS.filter((s) => GENERATED_IDS.has(s.id) && hit(s))];
}

export type LevelKind = 'learn' | 'recognize' | 'define' | 'apply' | 'review' | 'scenario' | 'checkpoint' | 'exam';

export interface LevelDef {
  id: string;
  n: number;
  tier: number;
  stage: string;
  kind: LevelKind;
  concept?: string;
  scenario?: string;
  off?: Diff;
  def?: Diff;
  title: Bi;
  xp: number;
}

const KIND_XP: Record<LevelKind, number> = { learn: 10, recognize: 15, define: 15, apply: 20, review: 20, scenario: 40, checkpoint: 50, exam: 120 };
const KIND_NAME: Record<LevelKind, Bi> = {
  learn: b('Learn', 'Découvrir'),
  recognize: b('Recognize', 'Reconnaître'),
  define: b('Define', 'Définir'),
  apply: b('Apply', 'Appliquer'),
  review: b('Review', 'Réviser'),
  scenario: b('Court read', 'Lecture terrain'),
  checkpoint: b('Checkpoint', 'Point d’étape'),
  exam: b('Tier exam', 'Examen de niveau'),
};
export const kindName = (k: LevelKind) => KIND_NAME[k];

const GENERATED_LEVELS: [Diff, Diff][] = [
  ['semipro', 'semipro'],
  ['pro', 'pro'],
  ['superstar', 'superstar'],
];

const SCENARIO_LEVELS: [Diff, Diff][] = [
  ['rookie', 'rookie'],
  ['semipro', 'semipro'],
  ['pro', 'pro'],
  ['allstar', 'allstar'],
  ['superstar', 'superstar'],
  ['hof', 'hof'],
  ['rookie', 'hof'],
  ['hof', 'rookie'],
  ['allstar', 'pro'],
];

function build(): LevelDef[] {
  const out: LevelDef[] = [];
  let n = 0;
  const push = (l: Omit<LevelDef, 'n' | 'xp'>) => out.push({ ...l, n: ++n, xp: KIND_XP[l.kind] });
  const pushReads = (s: (typeof ALL_SCENARIOS)[number], tier: number, stage: string) => {
    const pairs = GENERATED_IDS.has(s.id) ? GENERATED_LEVELS : SCENARIO_LEVELS;
    for (const [off, def] of pairs) push({ id: `scenario:${s.id}:${off}:${def}`, tier, stage, kind: 'scenario', scenario: s.id, off, def, title: s.title });
  };
  for (const tier of TIERS) {
    const tierScenarios = ALL_SCENARIOS.filter((s) => s.tier === tier.n);
    const placed = new Set<string>();
    tier.stages.forEach((stage, si) => {
      for (const c of stage.concepts) {
        for (const kind of ['learn', 'recognize', 'apply'] as const) {
          push({ id: `${kind}:${c.id}`, tier: tier.n, stage: stage.id, kind, concept: c.id, title: c.name });
        }
        // Court reads come right after the concept they train.
        for (const s of tierScenarios) {
          if (placed.has(s.id) || s.concepts[0] !== c.id) continue;
          placed.add(s.id);
          pushReads(s, tier.n, stage.id);
        }
      }
      // Reads that touch this stage, or leftovers in the last stage.
      const here = tierScenarios.filter((s) => !placed.has(s.id) && (s.concepts.some((id) => stage.concepts.some((c) => c.id === id)) || si === tier.stages.length - 1));
      for (const s of here) {
        placed.add(s.id);
        pushReads(s, tier.n, stage.id);
      }
      for (const c of stage.concepts) push({ id: `review:${c.id}`, tier: tier.n, stage: stage.id, kind: 'review', concept: c.id, title: c.name });
      push({ id: `checkpoint:${stage.id}`, tier: tier.n, stage: stage.id, kind: 'checkpoint', title: stage.name });
    });
    push({ id: `exam:${tier.n}`, tier: tier.n, stage: tier.stages[tier.stages.length - 1].id, kind: 'exam', title: tier.name });
  }
  return out;
}

export const LEVELS_ALL: LevelDef[] = build();
export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(LEVELS_ALL.map((l) => [l.id, l]));

/* ---------------- quiz generation ---------------- */

export interface Question {
  id: string;
  concept: string;
  prompt: Bi;
  body?: Bi;
  options: { id: string; text: Bi }[];
  answer: string;
}

const shuffle = <T,>(arr: T[], r: () => number) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function distractors(c: Concept, r: () => number, n = 3): Concept[] {
  const sameStage = CONCEPTS.filter((x) => x.stage === c.stage && x.id !== c.id && !c.related.includes(x.id));
  const sameTier = CONCEPTS.filter((x) => x.tier === c.tier && x.stage !== c.stage && x.id !== c.id);
  const pool = shuffle(sameStage, r).concat(shuffle(sameTier, r)).concat(shuffle(CONCEPTS.filter((x) => x.id !== c.id), r));
  const seen = new Set<string>();
  const res: Concept[] = [];
  for (const x of pool) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    res.push(x);
    if (res.length === n) break;
  }
  return res;
}

function blank(text: string, name: string) {
  const words = name.replace(/\(.*?\)/g, '').trim();
  const re = new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/s\b/i, 's?'), 'gi');
  return text.replace(re, '____');
}

export function questionFor(kind: 'recognize' | 'define' | 'apply', c: Concept, seed: string): Question {
  const r = rng(seed);
  const ds = distractors(c, r);
  if (kind === 'recognize') {
    const opts = shuffle([c, ...ds], r).map((x) => ({ id: x.id, text: x.name }));
    return { id: `${seed}`, concept: c.id, prompt: b('Which concept matches this definition?', 'Quel concept correspond à cette définition ?'), body: c.definition, options: opts, answer: c.id };
  }
  if (kind === 'define') {
    const opts = shuffle([c, ...ds], r).map((x) => ({ id: x.id, text: x.definition }));
    return { id: `${seed}`, concept: c.id, prompt: { en: `What is ${c.name.en.toLowerCase().startsWith('the ') ? c.name.en : c.name.en}?`, fr: `Qu’est-ce que : ${c.name.fr} ?` }, options: opts, answer: c.id };
  }
  const opts = shuffle([c, ...ds], r).map((x) => ({ id: x.id, text: x.name }));
  return {
    id: `${seed}`,
    concept: c.id,
    prompt: b('Which concept is this coaching point about?', 'De quel concept parle ce conseil de coach ?'),
    body: { en: blank(c.application.en, c.name.en), fr: blank(c.application.fr, c.name.fr) },
    options: opts,
    answer: c.id,
  };
}

export function questionsForLevel(l: LevelDef, attempt = 0): Question[] {
  const seed = `${l.id}#${attempt}`;
  const r = rng(seed);
  const kinds = ['recognize', 'define', 'apply'] as const;
  if (l.kind === 'recognize' || l.kind === 'define' || l.kind === 'apply') {
    const c = CONCEPT_BY_ID[l.concept!];
    // Three questions: the level's own form plus two framings of the same concept.
    const own = questionFor(l.kind, c, `${seed}:a`);
    const others = kinds.filter((k) => k !== l.kind).map((k, i) => questionFor(k, c, `${seed}:${i}`));
    return [own, ...others];
  }
  if (l.kind === 'review') {
    const c = CONCEPT_BY_ID[l.concept!];
    const pool = [c, ...c.related.map((id) => CONCEPT_BY_ID[id]).filter(Boolean)].slice(0, 4);
    while (pool.length < 4) pool.push(c);
    return pool.map((x, i) => questionFor(kinds[Math.floor(r() * 3)], x, `${seed}:${i}`));
  }
  if (l.kind === 'checkpoint') {
    const stage = TIERS.flatMap((t) => t.stages).find((s) => s.id === l.stage)!;
    return shuffle(stage.concepts, r).slice(0, 6).map((x, i) => questionFor(kinds[i % 3], x, `${seed}:${i}`));
  }
  if (l.kind === 'exam') {
    const tier = TIERS.find((t) => t.n === l.tier)!;
    const all = tier.stages.flatMap((s) => s.concepts);
    return shuffle(all, r).slice(0, 10).map((x, i) => questionFor(kinds[i % 3], x, `${seed}:${i}`));
  }
  return [];
}

export const PASS_MARK = 0.7;

/* ---------------- challenges ---------------- */

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${Math.ceil(((+t - +y0) / 86400000 + 1) / 7)}`;
}

const DIFFS: Diff[] = ['rookie', 'semipro', 'pro', 'allstar', 'superstar', 'hof'];

export function dailyChallenge(d = new Date()) {
  const r = rng(`daily:${dayKey(d)}`);
  const s = ALL_SCENARIOS[Math.floor(r() * ALL_SCENARIOS.length)];
  const off = DIFFS[2 + Math.floor(r() * 4)];
  const def = DIFFS[2 + Math.floor(r() * 4)];
  return { key: dayKey(d), scenario: s.id, off, def };
}

export function weeklyChallenge(d = new Date()) {
  const key = isoWeek(d);
  const r = rng(`weekly:${key}`);
  const picks = shuffle(ALL_SCENARIOS, r).slice(0, 5);
  const lvl = DIFFS[3 + Math.floor(r() * 3)];
  return { key, scenarios: picks.map((s) => s.id), off: lvl, def: lvl };
}
