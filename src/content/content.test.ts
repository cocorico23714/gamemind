import { CONCEPTS, CONCEPT_BY_ID, LEVELS_ALL, questionsForLevel, TIERS } from './curriculum';
import { SCENARIOS } from './scenarios';
import { DEEP } from './encyclopedia';
import { DEMO_IDS, demoFor } from './demos';
import { scenariosFor } from './curriculum';

test('curriculum has eight tiers and more than 1,000 levels', () => {
  expect(TIERS).toHaveLength(8);
  expect(LEVELS_ALL.length).toBeGreaterThan(1000);
  expect(new Set(LEVELS_ALL.map((l) => l.id)).size).toBe(LEVELS_ALL.length);
});

test('every concept id is unique, bilingual and its related links resolve', () => {
  expect(new Set(CONCEPTS.map((c) => c.id)).size).toBe(CONCEPTS.length);
  const missing: string[] = [];
  for (const c of CONCEPTS) {
    for (const f of [c.name, c.definition, c.application]) expect(f.en.length && f.fr.length).toBeTruthy();
    for (const r of c.related) if (!CONCEPT_BY_ID[r]) missing.push(`${c.id} -> ${r}`);
  }
  expect(missing).toEqual([]);
});

test('scenario and encyclopedia concepts exist', () => {
  const missing: string[] = [];
  for (const s of SCENARIOS) {
    for (const id of s.concepts) if (!CONCEPT_BY_ID[id]) missing.push(`${s.id}: ${id}`);
    for (const d of Object.values(s.decisions)) for (const o of d.options) for (const id of o.concepts ?? []) if (!CONCEPT_BY_ID[id]) missing.push(`${s.id}/${o.id}: ${id}`);
  }
  for (const id of Object.keys(DEEP)) if (!CONCEPT_BY_ID[id]) missing.push(`deep: ${id}`);
  expect(missing).toEqual([]);
});

test('every quiz level produces answerable questions with four distinct options', () => {
  for (const l of LEVELS_ALL) {
    if (l.kind === 'learn' || l.kind === 'scenario') continue;
    const qs = questionsForLevel(l);
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(4);
      expect(q.options.some((o) => o.id === q.answer)).toBe(true);
    }
  }
});

test('3D demonstrations point at real concepts and cover at least 40% of the library', () => {
  for (const id of DEMO_IDS) expect(CONCEPT_BY_ID[id], id).toBeDefined();
  const with3d = CONCEPTS.filter((c) => demoFor(c.id) || scenariosFor(c.id).length > 0).length;
  expect(with3d / CONCEPTS.length).toBeGreaterThan(0.4);
});
