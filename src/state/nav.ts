import { create } from 'zustand';
import type { Level } from '@/engine/types';

export type Tab = 'today' | 'journey' | 'lab' | 'library' | 'profile' | 'studio' | 'coach';

export type View =
  | { kind: 'tab' }
  | { kind: 'level'; id: string }
  | { kind: 'concept'; id: string }
  | { kind: 'scenario'; id: string; off: Level; def: Level; source: 'lab' | 'level' | 'daily' | 'weekly' | 'studio' | 'recommend'; levelId?: string }
  | { kind: 'sim' };

interface Nav {
  tab: Tab;
  view: View;
  stack: View[];
  go: (tab: Tab) => void;
  open: (v: View) => void;
  back: () => void;
}

const TABS: Tab[] = ['today', 'journey', 'lab', 'library', 'profile', 'studio', 'coach'];

function writeHash(tab: Tab, view: View) {
  try {
    const h = view.kind === 'concept' ? `concept-${view.id}` : view.kind === 'sim' ? 'sim' : tab;
    if (location.hash.slice(1) !== h) history.replaceState(null, '', `#${h}`);
  } catch {
    /* ignore */
  }
}

function readHash(): { tab: Tab; view: View } {
  try {
    const h = location.hash.slice(1);
    if (h.startsWith('concept-')) return { tab: 'library', view: { kind: 'concept', id: h.slice(8) } };
    if (h === 'sim') return { tab: 'lab', view: { kind: 'sim' } };
    if ((TABS as string[]).includes(h)) return { tab: h as Tab, view: { kind: 'tab' } };
  } catch {
    /* ignore */
  }
  return { tab: 'today', view: { kind: 'tab' } };
}

export const useNav = create<Nav>((set, get) => ({
  ...readHash(),
  stack: [],
  go: (tab) => {
    set({ tab, view: { kind: 'tab' }, stack: [] });
    writeHash(tab, { kind: 'tab' });
    window.scrollTo?.({ top: 0 });
  },
  open: (v) => {
    const { view, stack, tab } = get();
    set({ view: v, stack: view.kind === 'tab' ? [] : [...stack, view] });
    writeHash(tab, v);
    if (v.kind !== 'scenario') window.scrollTo?.({ top: 0 });
  },
  back: () => {
    const { stack, tab } = get();
    const prev = stack[stack.length - 1] ?? { kind: 'tab' };
    set({ view: prev, stack: stack.slice(0, -1) });
    writeHash(tab, prev);
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const r = readHash();
    const cur = useNav.getState();
    if (r.view.kind === 'concept' && (cur.view.kind !== 'concept' || cur.view.id !== r.view.id)) useNav.setState({ tab: 'library', view: r.view });
    else if (r.view.kind === 'sim' && cur.view.kind !== 'sim') useNav.setState({ tab: 'lab', view: r.view, stack: [] });
    else if (r.view.kind === 'tab' && r.tab !== cur.tab) useNav.setState({ tab: r.tab, view: { kind: 'tab' }, stack: [] });
  });
}

// Debug: with ?debug in the address, screens can be opened from the browser console.
if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('debug')) (window as unknown as { __nav: typeof useNav }).__nav = useNav;
