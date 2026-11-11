/**
 * Visitor analytics (Vercel Web Analytics).
 *
 * Turn it on in Vercel: project → Analytics → Enable. Nothing else to configure.
 * It only sends data from the live site, never from local development.
 *
 * GameMind changes screens without loading a new page, so Vercel would see one page
 * only. Each screen is therefore reported as its own page:
 *   /today  /journey  /lab  /library  /profile  /studio  /coach
 *   /concept/<id>   /level/<id>   /read/<id>
 * In the Vercel dashboard, "Routes" groups them (/read/[id]) and "Pages" lists each one.
 *
 * To keep your own visits out, open the site once with ?notrack on each browser.
 */
import { inject, pageview } from '@vercel/analytics';
import { useNav, type View } from '@/state/nav';

function pathOf(tab: string, v: View): { route: string; path: string } {
  switch (v.kind) {
    case 'concept':
      return { route: '/concept/[id]', path: `/concept/${v.id}` };
    case 'level':
      return { route: '/level/[id]', path: `/level/${v.id}` };
    case 'scenario':
      return { route: '/read/[id]', path: `/read/${v.id}` };
    case 'sim':
      return { route: '/simulator', path: '/simulator' };
    default:
      return { route: `/${tab}`, path: `/${tab}` };
  }
}

/** Your own visits: open the site once with ?notrack to stop counting this browser, ?track to undo. */
function excluded(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has('notrack')) localStorage.setItem('gamemind.notrack', '1');
    if (q.has('track')) localStorage.removeItem('gamemind.notrack');
    return localStorage.getItem('gamemind.notrack') === '1';
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined' && !excluded()) {
  inject({ framework: 'vite', disableAutoTrack: true });

  let last = '';
  const send = () => {
    const { tab, view } = useNav.getState();
    const p = pathOf(tab, view);
    if (p.path === last) return;
    last = p.path;
    pageview(p);
  };
  send();
  useNav.subscribe(send);
}
