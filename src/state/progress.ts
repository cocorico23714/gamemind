import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Grade, Level, Scenario } from '@/engine/types';
import { CONCEPTS, LEVELS_ALL, LEVEL_BY_ID, TIERS, type LevelDef } from '@/content/curriculum';
import { SCENARIO_BY_ID } from '@/content/scenarios';
import { safeStorage } from './storage';

/** Leitner boxes: days until the next review. */
const BOX_DAYS = [0, 1, 2, 4, 9, 21];
const DAY = 86400000;

export interface Mastery {
  /** 0–1 rolling estimate of understanding. */
  score: number;
  box: number;
  due: number;
  seen: number;
  correct: number;
}

export interface DecisionRecord {
  at: number;
  scenario: string;
  decision: string;
  option: string;
  grade: Grade;
  ev: number;
  bestEv: number;
  made: boolean | null;
  off: Level;
  def: Level;
  mode: 'offense' | 'defense';
}

interface Progress {
  xp: number;
  levels: Record<string, { best: number; at: number }>;
  mastery: Record<string, Mastery>;
  decisions: DecisionRecord[];
  records: Record<string, Grade>;
  quiz: { seen: number; correct: number };
  streak: { last: string; count: number; best: number };
  badges: Record<string, number>;
  views: string[];
  custom: Scenario[];
  daily: Record<string, Grade>;

  addXp: (n: number) => void;
  completeLevel: (id: string, score: number) => void;
  answer: (concept: string, correct: boolean) => void;
  recordDecision: (r: DecisionRecord, concepts: string[]) => void;
  view: (concept: string) => void;
  saveCustom: (s: Scenario) => void;
  deleteCustom: (id: string) => void;
  reset: () => void;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const yesterday = () => {
  const d = new Date(Date.now() - DAY);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const GRADE_SCORE: Record<Grade, number> = { excellent: 1, good: 0.8, acceptable: 0.55, risky: 0.3, poor: 0 };
export const GRADE_XP: Record<Grade, number> = { excellent: 40, good: 30, acceptable: 18, risky: 8, poor: 4 };
const GRADE_RANK: Record<Grade, number> = { excellent: 5, good: 4, acceptable: 3, risky: 2, poor: 1 };

export const fresh = () => ({
  xp: 0,
  levels: {} as Record<string, { best: number; at: number }>,
  mastery: {} as Record<string, Mastery>,
  decisions: [] as DecisionRecord[],
  records: {} as Record<string, Grade>,
  quiz: { seen: 0, correct: 0 },
  streak: { last: '', count: 0, best: 0 },
  badges: {} as Record<string, number>,
  views: [] as string[],
  custom: [] as Scenario[],
  daily: {} as Record<string, Grade>,
});

function bumpStreak(s: Progress['streak']): Progress['streak'] {
  const t = today();
  if (s.last === t) return s;
  const count = s.last === yesterday() ? s.count + 1 : 1;
  return { last: t, count, best: Math.max(s.best, count) };
}

function updateMastery(m: Mastery | undefined, quality: number): Mastery {
  const prev = m ?? { score: 0, box: 0, due: 0, seen: 0, correct: 0 };
  const ok = quality >= 0.55;
  const box = ok ? Math.min(5, prev.box + 1) : 1;
  return {
    score: prev.seen === 0 ? quality * 0.6 : prev.score * 0.65 + quality * 0.35,
    box,
    due: Date.now() + BOX_DAYS[box] * DAY,
    seen: prev.seen + 1,
    correct: prev.correct + (ok ? 1 : 0),
  };
}

export const useProgress = create<Progress>()(
  persist(
    (set, get) => ({
      ...fresh(),
      addXp: (n) => set((s) => ({ xp: s.xp + n, streak: bumpStreak(s.streak) })),
      completeLevel: (id, score) =>
        set((s) => {
          const prev = s.levels[id];
          const first = !prev;
          const lvl = LEVEL_BY_ID[id];
          const xp = first && lvl ? lvl.xp : 0;
          const levels = { ...s.levels, [id]: { best: Math.max(prev?.best ?? 0, score), at: Date.now() } };
          const badges = { ...s.badges };
          if (lvl?.kind === 'exam' && score >= 0.7) badges[`tier${lvl.tier}`] ??= Date.now();
          return { levels, xp: s.xp + xp, streak: bumpStreak(s.streak), badges };
        }),
      answer: (concept, correct) =>
        set((s) => ({
          mastery: { ...s.mastery, [concept]: updateMastery(s.mastery[concept], correct ? 1 : 0) },
          quiz: { seen: s.quiz.seen + 1, correct: s.quiz.correct + (correct ? 1 : 0) },
        })),
      recordDecision: (r, concepts) =>
        set((s) => {
          const mastery = { ...s.mastery };
          for (const c of new Set(concepts)) mastery[c] = updateMastery(mastery[c], GRADE_SCORE[r.grade]);
          const key = `${r.scenario}:${r.off}:${r.def}`;
          const records = { ...s.records };
          if (!records[key] || GRADE_RANK[r.grade] > GRADE_RANK[records[key]]) records[key] = r.grade;
          const decisions = [r, ...s.decisions].slice(0, 400);
          const badges = { ...s.badges };
          const now = Date.now();
          badges.firstRead ??= now;
          if (r.grade === 'excellent' && r.made === false) badges.decisionOverOutcome ??= now;
          if (r.grade === 'excellent' && r.scenario === 'weak-hand-trap' && r.off !== 'rookie' && r.off !== 'semipro') badges.helpReader ??= now;
          if (r.grade === 'excellent' && ((r.mode === 'offense' && r.def === 'hof') || (r.mode === 'defense' && r.off === 'hof'))) badges.hof ??= now;
          const ex = decisions.filter((d) => d.grade === 'excellent');
          if (['read-the-low-man', 'low-man-tag'].every((id) => ex.some((d) => d.scenario === id))) badges.lowMan ??= now;
          const offN = new Set(ex.filter((d) => d.mode === 'offense').map((d) => d.scenario)).size;
          const defN = new Set(ex.filter((d) => d.mode === 'defense').map((d) => d.scenario)).size;
          if (offN >= 5 && defN >= 5) badges.twoWay ??= now;
          if (Object.values(mastery).filter((m) => m.score >= 0.8).length >= 25) badges.scholar ??= now;
          const streak = bumpStreak(s.streak);
          if (streak.count >= 7) badges.streak7 ??= now;
          const daily = { ...s.daily };
          return { mastery, records, decisions, badges, streak, daily, xp: s.xp + GRADE_XP[r.grade] };
        }),
      view: (concept) =>
        set((s) => {
          if (s.views.includes(concept)) return s;
          const views = [...s.views, concept];
          const badges = { ...s.badges };
          if (views.length >= 30) badges.librarian ??= Date.now();
          return { views, badges };
        }),
      saveCustom: (sc) =>
        set((s) => ({ custom: [sc, ...s.custom.filter((x) => x.id !== sc.id)], badges: { ...s.badges, studio: s.badges.studio ?? Date.now() } })),
      deleteCustom: (id) => set((s) => ({ custom: s.custom.filter((x) => x.id !== id) })),
      reset: () => set(fresh()),
    }),
    { name: progressKey(activeProfileId()), storage: safeStorage, version: 1 },
  ),
);

/* ---------------- profiles ---------------- */


export function progressKey(profile: string) {
  return profile === 'default' ? 'gamemind.progress' : `gamemind.progress.${profile}`;
}

function activeProfileId(): string {
  try {
    const raw = window.localStorage.getItem('gamemind.team');
    if (raw) return JSON.parse(raw).state?.active ?? 'default';
  } catch {
    /* ignore */
  }
  return 'default';
}

/** Read any profile's saved progress without switching to it (coach dashboard). */
export function readProgress(profile: string): ReturnType<typeof fresh> {
  try {
    const raw = window.localStorage.getItem(progressKey(profile));
    if (raw) return { ...fresh(), ...JSON.parse(raw).state };
  } catch {
    /* ignore */
  }
  return fresh();
}

/** Point the progress store at another profile's saved data. */
export function switchProgress(profile: string) {
  const data = readProgress(profile);
  useProgress.persist.setOptions({ name: progressKey(profile) });
  useProgress.setState(data);
}

/* ---------------- derived helpers ---------------- */

export function getScenario(id: string): Scenario | undefined {
  return SCENARIO_BY_ID[id] ?? useProgress.getState().custom.find((s) => s.id === id);
}

export const userLevel = (xp: number) => Math.floor(Math.sqrt(xp / 60)) + 1;
export const xpForLevel = (lvl: number) => (lvl - 1) * (lvl - 1) * 60;

export function tierProgress(levels: Progress['levels'], tier: number) {
  const all = LEVELS_ALL.filter((l) => l.tier === tier);
  const done = all.filter((l) => levels[l.id]).length;
  return { done, total: all.length, ratio: all.length ? done / all.length : 0 };
}

export function tierUnlocked(levels: Progress['levels'], tier: number, unlockAll: boolean) {
  if (unlockAll || tier === 1) return true;
  return tierProgress(levels, tier - 1).ratio >= 0.6;
}

export function levelUnlocked(levels: Progress['levels'], l: LevelDef, unlockAll: boolean) {
  if (unlockAll) return true;
  if (!tierUnlocked(levels, l.tier, false)) return false;
  // Within a tier, levels open in order: the previous level must be done.
  const idx = LEVELS_ALL.findIndex((x) => x.id === l.id);
  const prev = LEVELS_ALL[idx - 1];
  return !prev || prev.tier !== l.tier || !!levels[prev.id];
}

export function nextLevel(levels: Progress['levels'], unlockAll: boolean): LevelDef {
  return LEVELS_ALL.find((l) => !levels[l.id] && levelUnlocked(levels, l, unlockAll)) ?? LEVELS_ALL[0];
}

export function dueConcepts(mastery: Progress['mastery']) {
  const now = Date.now();
  return Object.entries(mastery)
    .filter(([, m]) => m.due <= now && m.seen > 0)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
}

/** Concepts where recent decisions or answers show a weakness, with the scenarios that train them. */
export function weaknesses(p: Pick<Progress, 'mastery' | 'decisions'>) {
  const weak = Object.entries(p.mastery)
    .filter(([, m]) => m.seen >= 1 && m.score < 0.55)
    .sort((a, b) => a[1].score - b[1].score)
    .map(([id]) => id);
  const fromDecisions = p.decisions.filter((d) => d.grade === 'risky' || d.grade === 'poor').map((d) => d.scenario);
  return { concepts: weak.slice(0, 6), scenarios: [...new Set(fromDecisions)].slice(0, 3) };
}

export function masteredCount(mastery: Progress['mastery']) {
  return Object.values(mastery).filter((m) => m.score >= 0.8).length;
}

export function tierMastery(mastery: Progress['mastery'], tier: number) {
  const cs = CONCEPTS.filter((c) => c.tier === tier);
  const sum = cs.reduce((s, c) => s + (mastery[c.id]?.score ?? 0), 0);
  return cs.length ? sum / cs.length : 0;
}

export const BADGE_LIST = [
  'firstRead',
  'decisionOverOutcome',
  'helpReader',
  'lowMan',
  'twoWay',
  'hof',
  'scholar',
  'streak7',
  'librarian',
  'studio',
  ...TIERS.map((t) => `tier${t.n}`),
];
