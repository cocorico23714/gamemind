import { deviceProfile } from '@/three/device';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Lang, Level } from '@/engine/types';
import { safeStorage } from './storage';

export type Role = 'player' | 'coach' | 'enthusiast' | 'scout' | 'analyst';
export type Theme = 'system' | 'light' | 'dark';

interface Settings {
  lang: Lang;
  theme: Theme;
  quality: 'high' | 'low';
  unlockAll: boolean;
  name: string;
  role: Role;
  off: Level;
  def: Level;
  overlays: Record<'lanes' | 'drives' | 'help' | 'assign' | 'mismatch' | 'open', boolean>;
  set: (p: Partial<Omit<Settings, 'set'>>) => void;
}

const guessLang = (): Lang => {
  try {
    return navigator.language?.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  } catch {
    return 'en';
  }
};

const guessQuality = (): 'high' | 'low' => {
  try {
    return deviceProfile().tier === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
};

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      lang: guessLang(),
      theme: 'system',
      quality: guessQuality(),
      unlockAll: true,
      name: '',
      role: 'player',
      off: 'pro',
      def: 'pro',
      overlays: { lanes: false, drives: false, help: true, assign: false, mismatch: true, open: true },
      set: (p) => set(p),
    }),
    {
      name: 'gamemind.settings',
      storage: safeStorage,
      version: 2,
      // v2: graphics quality is re-detected (older builds could leave phones stuck on low).
      migrate: (state, version) => {
        const st = (state ?? {}) as Partial<Settings>;
        if (version < 2) st.quality = guessQuality();
        return st as Settings;
      },
    },
  ),
);
