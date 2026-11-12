/**
 * Visitor analytics: Vercel Web Analytics, and Google Analytics 4 (stream "GameMind",
 * measurement ID G-KD2054E86Y): country, city, device, browser, traffic sources,
 * engagement time, screens and simulator events.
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

const GA_ID = 'G-KD2054E86Y';
const CONSENT_KEY = 'gamemind.consent';
const EEA = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IT', 'LV', 'LI', 'LT', 'LU', 'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'GB', 'CH'];

type W = Window & { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void };

export type Consent = 'granted' | 'denied';
export function storedConsent(): Consent | null {
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}
/** Called by the cookie banner. */
export function setConsent(c: Consent) {
  try {
    localStorage.setItem(CONSENT_KEY, c);
  } catch {
    /* private mode */
  }
  (window as W).gtag?.('consent', 'update', { analytics_storage: c });
}

/**
 * Google Analytics 4 (gtag.js), with Consent Mode: in Europe (EEA, UK, Switzerland)
 * analytics cookies wait for the visitor's "Accept"; elsewhere they are on unless he
 * declines in the banner. Page views are sent per screen (the app never reloads).
 */
function loadGa() {
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  const ads = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  w.gtag('consent', 'default', { ...ads, analytics_storage: 'denied', region: EEA, wait_for_update: 500 });
  w.gtag('consent', 'default', { ...ads, analytics_storage: 'granted' });
  const stored = storedConsent();
  if (stored) w.gtag('consent', 'update', { analytics_storage: stored });
  w.gtag('js', new Date());
  w.gtag('config', GA_ID, { send_page_view: false });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);
}

/** A named event in Google Analytics (simulator plays, reads...). Vercel Hobby has no custom events. */
export function track(name: string, params: Record<string, string | number | boolean> = {}) {
  (window as W).gtag?.('event', name, params);
}

const SCREEN_TITLES: Record<string, string> = {
  '/today': 'Today',
  '/journey': 'Journey',
  '/lab': 'Lab',
  '/library': 'Library',
  '/profile': 'Profile',
  '/studio': 'Studio',
  '/coach': 'Coach',
  '/simulator': '5-on-5 Simulator',
};

/** Only the live site reports (not local development or preview builds). */
const isLive = () => typeof location !== 'undefined' && location.hostname === 'gamemind-app.vercel.app';

if (typeof window !== 'undefined' && !excluded()) {
  inject({ framework: 'vite', disableAutoTrack: true });
  if (isLive()) loadGa();

  let last = '';
  const send = () => {
    const { tab, view } = useNav.getState();
    const p = pathOf(tab, view);
    if (p.path === last) return;
    last = p.path;
    pageview(p);
    // Google: one page view per screen.
    const title = SCREEN_TITLES[p.route] ?? p.route.replace('/[id]', '').replace('/', '');
    (window as W).gtag?.('event', 'page_view', { page_path: p.path, page_location: `${location.origin}${p.path}`, page_title: `GameMind · ${title}` });
  };
  send();
  useNav.subscribe(send);
}
