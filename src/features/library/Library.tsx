import { ConceptDemo } from './ConceptDemo';
import { demoFor } from '@/content/demos';
import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useProgress } from '@/state/progress';
import { CONCEPTS, CONCEPT_BY_ID, TIERS, scenariosFor } from '@/content/curriculum';
import { DEEP } from '@/content/encyclopedia';
import { Bar, Button } from '@/ui/kit';
import { IBack, IPlay, ISearch } from '@/ui/icons';
import { ModeMark } from '../home/Home';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Library() {
  const { t, tr, lang } = useT();
  const open = useNav((s) => s.open);
  const [q, setQ] = useState('');
  const [tier, setTier] = useState(0);
  const results = useMemo(() => {
    const nq = norm(q.trim());
    return CONCEPTS.filter((c) => (tier ? c.tier === tier : true)).filter((c) => {
      if (!nq) return true;
      return [c.name.en, c.name.fr, c.definition[lang], c.id].some((x) => norm(x).includes(nq));
    });
  }, [q, tier, lang]);
  const byTier = TIERS.map((tt) => ({ tier: tt, items: results.filter((c) => c.tier === tt.n) })).filter((x) => x.items.length);

  return (
    <div className="mx-auto max-w-5xl py-6 gutter lg:py-10">
      <h1 className="display text-[44px] font-extrabold uppercase sm:text-[56px]">{t('lib.title')}</h1>
      <p className="mt-2 max-w-xl text-[15px] text-mute">{t('lib.sub')}</p>

      <div className="sticky top-[calc(52px+env(safe-area-inset-top,0px))] z-20 -mx-4 mt-6 bg-board/95 px-4 py-3 backdrop-blur lg:top-0">
        <label htmlFor="lib-search" className="flex h-12 items-center gap-3 rounded-md border border-line bg-panel px-4 focus-within:border-ink/50">
          <ISearch className="shrink-0 text-mute" />
          <input id="lib-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('lib.search')} className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-mute" />
          <span className="shrink-0 font-mono text-[11px] text-mute num">{t('lib.count', { n: results.length })}</span>
        </label>
        <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
          {[0, ...TIERS.map((x) => x.n)].map((n) => (
            <button key={n} onClick={() => setTier(n)} className={`h-7 shrink-0 rounded-sm px-2.5 font-mono text-[11px] font-semibold ${tier === n ? 'bg-ink text-board' : 'text-mute hover:bg-ink/5'}`}>
              {n === 0 ? t('journey.allTiers') : t('lib.tier', { n })}
            </button>
          ))}
        </div>
      </div>

      {results.length === 0 && <p className="mt-8 text-[15px] text-mute">{t('lib.none', { q })}</p>}

      <div className="mt-4 space-y-10">
        {byTier.map(({ tier: tt, items }) => (
          <section key={tt.n}>
            <h2 className="flex items-baseline gap-3 border-b border-line pb-2">
              <span className="display text-[24px] font-extrabold text-ink/30 num">{String(tt.n).padStart(2, '0')}</span>
              <span className="text-[15px] font-semibold">{tr(tt.name)}</span>
            </h2>
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {items.map((c) => (
                <li key={c.id} className="border-b border-line">
                  <button onClick={() => open({ kind: 'concept', id: c.id })} className="block w-full py-3 text-left">
                    <span className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold hover:underline">{tr(c.name)}</span>
                      {DEEP[c.id] && <span className="rounded-sm bg-ink/5 px-1 font-mono text-[9.5px] uppercase text-mute">+</span>}
                      {(scenariosFor(c.id).length > 0 || demoFor(c.id)) && <span className="rounded-sm bg-off/10 px-1 font-mono text-[9.5px] uppercase text-off">3D</span>}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-[13.5px] leading-snug text-mute">{tr(c.definition)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ConceptPage({ id }: { id: string }) {
  const { t, tr } = useT();
  const back = useNav((s) => s.back);
  const go = useNav((s) => s.go);
  const open = useNav((s) => s.open);
  const stackLen = useNav((s) => s.stack.length);
  const m = useProgress((s) => s.mastery[id]);
  const view = useProgress((s) => s.view);
  const c = CONCEPT_BY_ID[id];
  useEffect(() => {
    if (c) view(c.id);
  }, [c, view]);
  if (!c) return null;
  const deep = DEEP[c.id];
  const scen = scenariosFor(c.id);
  const tier = TIERS.find((x) => x.n === c.tier)!;
  const stage = tier.stages.find((s) => s.id === c.stage)!;
  const List = ({ title, items }: { title: string; items: { en: string; fr: string }[] }) => (
    <div>
      <h3 className="eyebrow">{title}</h3>
      <ul className="mt-2 space-y-2">
        {items.map((x, i) => (
          <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
            <span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-ink/40" />
            {tr(x)}
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <article className="mx-auto max-w-3xl py-6 gutter lg:py-10">
      <button onClick={() => (stackLen ? back() : go('library'))} className="inline-flex items-center gap-1 text-[13px] font-medium text-mute hover:text-ink">
        <IBack size={16} /> {t('lib.back')}
      </button>
      <div className="mt-4 font-mono text-[11px] uppercase tracking-wider text-mute">
        {t('lib.tier', { n: c.tier })} · {tr(tier.name)} · {tr(stage.name)}
      </div>
      <h1 className="display mt-2 text-[46px] font-extrabold uppercase leading-[0.95] sm:text-[60px]">{tr(c.name)}</h1>

      <div className="mt-6 grid gap-8 md:grid-cols-[1fr_220px]">
        <div className="min-w-0 space-y-7">
          <div>
            <h2 className="eyebrow">{t('lib.definition')}</h2>
            <p className="mt-1.5 text-[19px] leading-relaxed">{tr(c.definition)}</p>
          </div>
          <div className="border-l-2 border-clock pl-4">
            <h2 className="eyebrow">{t('lib.application')}</h2>
            <p className="mt-1 text-[16px] leading-relaxed">{tr(c.application)}</p>
          </div>
          <ConceptDemo conceptId={c.id} />
          {deep && (
            <>
              <div>
                <h2 className="eyebrow">{t('lib.explanation')}</h2>
                <p className="mt-1.5 text-[16px] leading-relaxed">{tr(deep.explanation)}</p>
              </div>
              <div>
                <h2 className="eyebrow">{t('lib.purpose')}</h2>
                <p className="mt-1.5 text-[16px] leading-relaxed">{tr(deep.purpose)}</p>
              </div>
              <List title={t('lib.execution')} items={deep.execution} />
              <List title={t('lib.responsibilities')} items={deep.responsibilities} />
              <List title={t('lib.mistakes')} items={deep.mistakes} />
            </>
          )}
        </div>
        <aside className="space-y-7">
          <div>
            <h2 className="eyebrow">{t('lib.mastery')}</h2>
            <div className="mt-2 flex items-baseline justify-between font-mono text-[12px] num">
              <span>{Math.round((m?.score ?? 0) * 100)}%</span>
              <span className="text-mute">{m ? `${m.correct}/${m.seen}` : '—'}</span>
            </div>
            <Bar value={m?.score ?? 0} className="mt-1.5" tone="excellent" />
            <Button variant="secondary" size="sm" className="mt-3 w-full" onClick={() => open({ kind: 'level', id: `review:${c.id}` })}>
              {tr({ en: 'Test yourself', fr: 'Se tester' })}
            </Button>
          </div>
          <div>
            <h2 className="eyebrow">{t('lib.see3d')}</h2>
            {scen.length ? (
              <ul className="mt-2 space-y-2">
                {scen.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => open({ kind: 'scenario', id: s.id, off: 'pro', def: 'pro', source: 'lab' })} className="flex w-full items-center gap-2.5 rounded-md border border-line bg-panel p-2.5 text-left hover:border-ink/30">
                      <ModeMark mode={s.mode} />
                      <span className="min-w-0 flex-1 text-[13.5px] font-medium leading-snug">{tr(s.title)}</span>
                      <IPlay size={14} className="shrink-0 text-mute" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] text-mute">{t('lib.no3d')}</p>
            )}
          </div>
          {c.related.length > 0 && (
            <div>
              <h2 className="eyebrow">{t('lib.related')}</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {c.related.map((r) => (
                  <button key={r} onClick={() => open({ kind: 'concept', id: r })} className="rounded-sm border border-line px-2 py-1 text-[13px] hover:border-ink/40">
                    {tr(CONCEPT_BY_ID[r]?.name)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </article>
  );
}
