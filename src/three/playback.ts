import { create } from 'zustand';
import type { Clip, Mark, Vec2 } from '@/engine/types';

/**
 * Playback clock shared by the 3D scene and the interface. The scene advances
 * `t`; the interface reads it at low frequency.
 */
interface Playback {
  clip: Clip | null;
  t: number;
  playing: boolean;
  speed: number;
  /** Increments each time a new clip is loaded, so listeners can reset. */
  serial: number;
  ended: boolean;
  load: (clip: Clip, autoplay?: boolean) => void;
  setT: (t: number) => void;
  play: () => void;
  pause: () => void;
  setSpeed: (s: number) => void;
  restart: () => void;
}

export const usePlayback = create<Playback>((set, get) => ({
  clip: null,
  t: 0,
  playing: false,
  speed: 1,
  serial: 0,
  ended: false,
  load: (clip, autoplay = true) => set((s) => ({ clip, t: 0, playing: autoplay, serial: s.serial + 1, ended: false })),
  setT: (t) => {
    const c = get().clip;
    if (!c) return;
    const clamped = Math.max(0, Math.min(c.duration, t));
    set({ t: clamped, ended: clamped >= c.duration });
  },
  play: () => {
    const { clip, t } = get();
    if (clip && t >= clip.duration) set({ t: 0, ended: false });
    set({ playing: true });
  },
  pause: () => set({ playing: false }),
  setSpeed: (speed) => set({ speed }),
  restart: () => set({ t: 0, playing: true, ended: false }),
}));

/** Per-frame values written by the scene (not React state). */
export const live = {
  pos: {} as Record<string, Vec2>,
  heading: {} as Record<string, number>,
  hand: {} as Record<string, { x: number; y: number; z: number }>,
  /** Eye position and gaze direction (yaw, radians) of every player, for player-lock cameras. */
  eye: {} as Record<string, { x: number; y: number; z: number }>,
  gaze: {} as Record<string, number>,
  marks: [] as Mark[],
};

// Debug: with ?debug in the address, the replay can be stepped from the browser console.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')) (window as unknown as { __pb: typeof usePlayback }).__pb = usePlayback;
