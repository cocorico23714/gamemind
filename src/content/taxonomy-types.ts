import type { Bi } from '@/engine/types';

export interface Concept {
  id: string;
  tier: number;
  stage: string;
  name: Bi;
  definition: Bi;
  application: Bi;
  related: string[];
}

export interface Stage {
  id: string;
  tier: number;
  name: Bi;
  concepts: Concept[];
}

export interface Tier {
  n: number;
  name: Bi;
  tagline: Bi;
  stages: Stage[];
}

/** Compact concept constructor: id, names, definition, practical application, related ids. */
export function c(id: string, en: string, fr: string, defEn: string, defFr: string, appEn: string, appFr: string, related = ''): Omit<Concept, 'tier' | 'stage'> {
  return {
    id,
    name: { en, fr },
    definition: { en: defEn, fr: defFr },
    application: { en: appEn, fr: appFr },
    related: related.split(' ').filter(Boolean),
  };
}

export function stage(tier: number, id: string, en: string, fr: string, concepts: Omit<Concept, 'tier' | 'stage'>[]): Stage {
  return { id, tier, name: { en, fr }, concepts: concepts.map((x) => ({ ...x, tier, stage: id })) };
}
