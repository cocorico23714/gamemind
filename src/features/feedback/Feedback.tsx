/**
 * Feedback board. Anyone can write what they think, pick what kind of note it is,
 * and send it. The message is delivered to the GameMind inbox by Web3Forms (no server
 * needed). Without a key it falls back to opening the visitor's mail app.
 *
 * Every message carries the context needed to act on it: the screen and read the
 * visitor was on, the difficulty, the device, the browser and the language.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useNav } from '@/state/nav';
import { useSettings } from '@/state/settings';
import { useT } from '@/i18n';
import { deviceProfile } from '@/three/device';
import { ICheck, IClose } from '@/ui/icons';
import { Button } from '@/ui/kit';

export const FEEDBACK_EMAIL = 'courtsenseanalytics@gmail.com';
const ENV = (import.meta as unknown as { env: Record<string, string | undefined> }).env;
const KEY = ENV.VITE_WEB3FORMS_KEY;

type Kind = 'bug' | 'idea' | 'like' | 'other';

export const useFeedback = create<{ open: boolean; show: () => void; hide: () => void }>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));

function context(): Record<string, string> {
  const { tab, view } = useNav.getState();
  const d = deviceProfile();
  const screen =
    view.kind === 'scenario' ? `Read ${view.id} (offense ${view.off}, defense ${view.def})` : view.kind === 'concept' ? `Concept ${view.id}` : view.kind === 'level' ? `Level ${view.id}` : tab;
  return {
    Screen: screen,
    Language: useSettings.getState().lang,
    Graphics: `${useSettings.getState().quality} (device tier ${d.tier})`,
    Device: `${d.mobile ? 'Phone/tablet' : 'Computer'}, ${window.innerWidth}×${window.innerHeight}, pixel ratio ${window.devicePixelRatio}`,
    GPU: d.gpu || 'unknown',
    Browser: navigator.userAgent,
    Page: location.href,
    Time: new Date().toISOString(),
  };
}

export function FeedbackPanel() {
  const open = useFeedback((s) => s.open);
  const hide = useFeedback((s) => s.hide);
  const { tr, lang } = useT();
  const [kind, setKind] = useState<Kind>('bug');
  const [rating, setRating] = useState(0);
  const [msg, setMsg] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [details, setDetails] = useState(true);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const trap = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setState('idle');
      setTimeout(() => area.current?.focus(), 250);
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, hide]);

  const KINDS: { id: Kind; label: { en: string; fr: string } }[] = [
    { id: 'bug', label: { en: 'Something broke', fr: 'Un problème' } },
    { id: 'idea', label: { en: 'An idea', fr: 'Une idée' } },
    { id: 'like', label: { en: 'What I liked', fr: 'Ce que j’ai aimé' } },
    { id: 'other', label: { en: 'Other', fr: 'Autre' } },
  ];
  const kindName = KINDS.find((k) => k.id === kind)!.label.en;
  const valid = msg.trim().length >= 5 && (email === '' || /^\S+@\S+\.\S+$/.test(email));

  const send = async () => {
    if (!valid || state === 'sending') return;
    if (trap.current?.value) return; // a bot filled the hidden field
    const ctx = details ? context() : {};
    const subject = `GameMind feedback: ${kindName}${rating ? ` (${rating}/5)` : ''}`;
    const body = [
      msg.trim(),
      '',
      rating ? `Rating: ${rating}/5` : '',
      name ? `Name: ${name}` : '',
      email ? `Reply to: ${email}` : '',
      ...Object.entries(ctx).map(([k, v]) => `${k}: ${v}`),
    ]
      .filter((l, i) => l !== '' || i === 1)
      .join('\n');
    if (!KEY) {
      window.location.href = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      setState('sent');
      return;
    }
    setState('sending');
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: KEY,
          subject,
          from_name: name ? `${name} (GameMind)` : 'GameMind visitor',
          ...(email ? { replyto: email, email } : {}),
          Type: kindName,
          Rating: rating ? `${rating}/5` : 'not given',
          Message: msg.trim(),
          ...ctx,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { success?: boolean };
      if (!res.ok || j.success === false) throw new Error('send failed');
      setState('sent');
      setMsg('');
      setRating(0);
    } catch {
      setState('error');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button aria-label="close" className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" onClick={hide} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="fb-title"
            className="relative max-h-[92vh] w-full overflow-y-auto rounded-t-xl border border-line bg-panel p-5 text-ink shadow-2xl sm:max-w-[480px] sm:rounded-xl"
            style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom, 0px))' }}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="eyebrow text-clock">{tr({ en: 'Feedback', fr: 'Votre avis' })}</div>
                <h2 id="fb-title" className="display mt-1 text-[30px]">
                  {tr({ en: 'Tell us what you think', fr: 'Dites-nous ce que vous en pensez' })}
                </h2>
              </div>
              <button onClick={hide} aria-label={tr({ en: 'Close', fr: 'Fermer' })} className="-mr-2 inline-flex h-9 w-9 items-center justify-center rounded text-mute hover:bg-ink/5">
                <IClose size={18} />
              </button>
            </div>

            {state === 'sent' ? (
              <div className="py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-excellent/15 text-excellent">
                  <ICheck size={24} />
                </div>
                <p className="mt-4 text-[17px] font-semibold">{tr({ en: 'Thank you, it’s on its way.', fr: 'Merci, c’est envoyé.' })}</p>
                <p className="mt-1 text-[14px] text-mute">
                  {KEY
                    ? tr({ en: 'Every message is read and shapes the next version.', fr: 'Chaque message est lu et guide la prochaine version.' })
                    : tr({ en: 'Your mail app opened with the message ready. Just press send.', fr: 'Votre messagerie s’est ouverte avec le message prêt. Il suffit d’envoyer.' })}
                </p>
                <div className="mt-6 flex justify-center gap-2">
                  <Button variant="secondary" onClick={() => setState('idle')}>
                    {tr({ en: 'Write another', fr: 'Écrire un autre' })}
                  </Button>
                  <Button onClick={hide}>{tr({ en: 'Back to GameMind', fr: 'Retour à GameMind' })}</Button>
                </div>
              </div>
            ) : (
              <form
                className="mt-4 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send();
                }}
              >
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={tr({ en: 'Type', fr: 'Type' })}>
                  {KINDS.map((k) => (
                    <button
                      type="button"
                      key={k.id}
                      role="radio"
                      aria-checked={kind === k.id}
                      onClick={() => setKind(k.id)}
                      className={`h-9 rounded-full px-3.5 text-[13.5px] font-medium transition-colors ${kind === k.id ? 'bg-ink text-board' : 'border border-line text-ink/80 hover:border-ink/40'}`}
                    >
                      {tr(k.label)}
                    </button>
                  ))}
                </div>

                <label className="block">
                  <span className="text-[13px] font-semibold">{tr({ en: 'Your message', fr: 'Votre message' })}</span>
                  <textarea
                    ref={area}
                    value={msg}
                    onChange={(e) => setMsg(e.target.value.slice(0, 4000))}
                    rows={6}
                    placeholder={
                      kind === 'bug'
                        ? tr({ en: 'What happened, and what did you expect? Which read or screen?', fr: 'Que s’est-il passé, et qu’attendiez-vous ? Quelle situation ou quel écran ?' })
                        : kind === 'idea'
                          ? tr({ en: 'What would you like GameMind to do next?', fr: 'Que voudriez-vous que GameMind fasse ensuite ?' })
                          : tr({ en: 'Write anything you want…', fr: 'Écrivez ce que vous voulez…' })
                    }
                    className="mt-1.5 w-full resize-y rounded border border-line bg-board px-3 py-2.5 text-[15px] leading-relaxed outline-none focus:border-ink/50"
                  />
                  <span className="mt-1 block text-right font-mono text-[11px] text-mute">{msg.length}/4000</span>
                </label>

                <div>
                  <span className="text-[13px] font-semibold">{tr({ en: 'Overall, how is it? (optional)', fr: 'Globalement, qu’en pensez-vous ? (facultatif)' })}</span>
                  <div className="mt-1.5 flex gap-1" role="radiogroup">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        role="radio"
                        aria-checked={rating === n}
                        aria-label={`${n}/5`}
                        onClick={() => setRating(rating === n ? 0 : n)}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded transition-colors ${n <= rating ? 'text-clock' : 'text-ink/25 hover:text-ink/45'}`}
                      >
                        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" fill={n <= rating ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                        </svg>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[13px] font-semibold">{tr({ en: 'Name (optional)', fr: 'Nom (facultatif)' })}</span>
                    <input value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} autoComplete="name" className="mt-1.5 h-10 w-full rounded border border-line bg-board px-3 text-[15px] outline-none focus:border-ink/50" />
                  </label>
                  <label className="block">
                    <span className="text-[13px] font-semibold">{tr({ en: 'Email, to get a reply (optional)', fr: 'Email, pour une réponse (facultatif)' })}</span>
                    <input value={email} onChange={(e) => setEmail(e.target.value.trim().slice(0, 120))} type="email" inputMode="email" autoComplete="email" className="mt-1.5 h-10 w-full rounded border border-line bg-board px-3 text-[15px] outline-none focus:border-ink/50" />
                  </label>
                </div>
                <input ref={trap} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" name="botcheck" />

                <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink/80">
                  <input type="checkbox" checked={details} onChange={(e) => setDetails(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#f2b33d]" />
                  <span>{tr({ en: 'Include the screen I’m on and my device details, to help fix problems.', fr: 'Joindre l’écran où je suis et les détails de mon appareil, pour aider à corriger les problèmes.' })}</span>
                </label>

                {state === 'error' && (
                  <p className="rounded border border-off/30 bg-off/10 px-3 py-2 text-[13px]">
                    {tr({ en: 'It didn’t send. Check your connection and try again, or write to ', fr: 'L’envoi a échoué. Vérifiez votre connexion et réessayez, ou écrivez à ' })}
                    <a className="font-semibold underline" href={`mailto:${FEEDBACK_EMAIL}`}>
                      {FEEDBACK_EMAIL}
                    </a>
                    .
                  </p>
                )}

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-[12px] text-mute">{lang === 'fr' ? 'Envoyé à l’équipe GameMind' : 'Sent to the GameMind team'}</span>
                  <Button type="submit" size="lg" disabled={!valid || state === 'sending'}>
                    {state === 'sending' ? tr({ en: 'Sending…', fr: 'Envoi…' }) : tr({ en: 'Send', fr: 'Envoyer' })}
                  </Button>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
