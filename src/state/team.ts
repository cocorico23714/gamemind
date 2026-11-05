import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Level } from '@/engine/types';
import { setModel, type ModelParams } from '@/engine/model';
import { switchProgress } from './progress';
import { safeStorage } from './storage';

export interface Profile {
  id: string;
  name: string;
  position: string;
  createdAt: number;
}

export interface Assignment {
  id: string;
  title: string;
  reads: string[];
  off: Level;
  def: Level;
  players: string[];
  due?: string;
  createdAt: number;
}

export type ReviewStatus = 'unreviewed' | 'approved' | 'changes';

export interface ReadReview {
  status: ReviewStatus;
  note: string;
  at: number;
}

interface Team {
  profiles: Profile[];
  active: string;
  assignments: Assignment[];
  reviews: Record<string, ReadReview>;
  model: Partial<ModelParams>;
  addProfile: (name: string, position: string) => void;
  removeProfile: (id: string) => void;
  setActive: (id: string) => void;
  saveAssignment: (a: Assignment) => void;
  removeAssignment: (id: string) => void;
  review: (readId: string, r: Omit<ReadReview, 'at'>) => void;
  setModelParam: (p: Partial<ModelParams>) => void;
  resetModel: () => void;
}

export const useTeam = create<Team>()(
  persist(
    (set, get) => ({
      profiles: [{ id: 'default', name: '', position: '', createdAt: Date.now() }],
      active: 'default',
      assignments: [],
      reviews: {},
      model: {},
      addProfile: (name, position) => {
        const p: Profile = { id: `p${Date.now().toString(36)}`, name, position, createdAt: Date.now() };
        set((s) => ({ profiles: [...s.profiles, p] }));
      },
      removeProfile: (id) => {
        if (id === 'default') return;
        if (get().active === id) get().setActive('default');
        set((s) => ({ profiles: s.profiles.filter((p) => p.id !== id) }));
        try {
          window.localStorage.removeItem(`gamemind.progress.${id}`);
        } catch {
          /* ignore */
        }
      },
      setActive: (id) => {
        switchProgress(id);
        set({ active: id });
      },
      saveAssignment: (a) => set((s) => ({ assignments: [a, ...s.assignments.filter((x) => x.id !== a.id)] })),
      removeAssignment: (id) => set((s) => ({ assignments: s.assignments.filter((x) => x.id !== id) })),
      review: (readId, r) => set((s) => ({ reviews: { ...s.reviews, [readId]: { ...r, at: Date.now() } } })),
      setModelParam: (p) => {
        const model = { ...get().model, ...p };
        setModel(model);
        set({ model });
      },
      resetModel: () => {
        setModel({});
        set({ model: {} });
      },
    }),
    {
      name: 'gamemind.team',
      storage: safeStorage,
      version: 1,
      onRehydrateStorage: () => (state) => {
        if (state?.model) setModel(state.model);
      },
    },
  ),
);
