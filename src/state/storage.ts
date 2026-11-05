import { createJSONStorage } from 'zustand/middleware';

/** Browser storage can be missing or throw (private windows, previews). Never let that break the app. */
const memory = new Map<string, string>();
export const safeStorage = createJSONStorage(() => ({
  getItem: (k: string) => {
    try {
      return window.localStorage.getItem(k) ?? memory.get(k) ?? null;
    } catch {
      return memory.get(k) ?? null;
    }
  },
  setItem: (k: string, v: string) => {
    memory.set(k, v);
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* in-memory only */
    }
  },
  removeItem: (k: string) => {
    memory.delete(k);
    try {
      window.localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
}));
