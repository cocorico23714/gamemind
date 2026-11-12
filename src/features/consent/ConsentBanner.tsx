/**
 * Cookie choice for Google Analytics. Shown once; the choice is kept on this device.
 * Vercel Analytics uses no cookies and is not affected.
 */
import { useState } from 'react';
import { setConsent, storedConsent } from '@/analytics';
import { useT } from '@/i18n';

export function ConsentBanner() {
  const { tr } = useT();
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && location.hostname === 'gamemind-app.vercel.app' && storedConsent() === null);
  if (!open) return null;
  const choose = (c: 'granted' | 'denied') => {
    setConsent(c);
    setOpen(false);
  };
  return (
    <div role="dialog" aria-label="Cookies" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-[560px] rounded border border-white/15 bg-[#111824]/95 p-3.5 text-white shadow-2xl backdrop-blur sm:inset-x-auto sm:right-4">
      <p className="text-[13px] leading-snug text-white/85">
        {tr({
          en: 'GameMind uses analytics cookies to understand how the app is used (pages, country, device) and make it better. No ads, nothing sold.',
          fr: 'GameMind utilise des cookies de mesure d’audience pour comprendre l’usage de l’application (pages, pays, appareil) et l’améliorer. Pas de publicité, rien n’est vendu.',
        })}
      </p>
      <div className="mt-3 flex gap-2">
        <button onClick={() => choose('granted')} className="h-9 flex-1 rounded bg-[#f2b33d] text-[13px] font-semibold text-black hover:bg-[#f5c25f]">
          {tr({ en: 'Accept', fr: 'Accepter' })}
        </button>
        <button onClick={() => choose('denied')} className="h-9 flex-1 rounded border border-white/20 text-[13px] font-semibold hover:bg-white/10">
          {tr({ en: 'Decline', fr: 'Refuser' })}
        </button>
      </div>
    </div>
  );
}
