import { useEffect, useMemo, useState } from 'react';
import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useProgress } from '@/state/progress';
import { useSettings } from '@/state/settings';
import { SCENARIOS } from '@/content/scenarios';
import type { Attributes, Scenario } from '@/engine/types';
import { evaluateDecision } from '@/engine/evaluate';
import { freeze } from '@/engine/resolve';
import { validateScenario } from '@/engine/schema';
import { ClipBuilder } from '@/engine/timeline';
import { Stage } from '@/three/Stage';
import { usePlayback } from '@/three/playback';
import { Button, GradePill, LevelPicker } from '@/ui/kit';
import { IPlay } from '@/ui/icons';
import { ModeMark } from '../home/Home';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const EDIT_ATTRS: (keyof Attributes)[] = ['three', 'finishing', 'passing', 'handle', 'perimeterD', 'rimProtect', 'speed', 'iq'];

export function Studio() {
  const { t, tr } = useT();
  const custom = useProgress((s) => s.custom);
  const [draft, setDraft] = useState<Scenario | null>(null);
  return (
    <div className="mx-auto max-w-6xl py-6 gutter lg:py-10">
      <h1 className="display text-[44px] font-extrabold uppercase sm:text-[56px]">{t('studio.title')}</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-mute">{t('studio.sub')}</p>
      {draft ? (
        <Editor key={draft.id} initial={draft} onClose={() => setDraft(null)} />
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-2">
          <section>
            <h2 className="eyebrow mb-3">{t('studio.new')}</h2>
            <ul className="divide-y divide-line border-y border-line">
              {SCENARIOS.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => setDraft({ ...clone(s), id: `custom-${Date.now().toString(36)}`, custom: true, title: { en: `${s.title.en} (copy)`, fr: `${s.title.fr} (copie)` } })}
                    className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-ink/[0.03]"
                  >
                    <ModeMark mode={s.mode} />
                    <span className="min-w-0 flex-1 truncate text-[14px]">{tr(s.title)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="eyebrow mb-3">{t('studio.mine')}</h2>
            {custom.length ? (
              <ul className="divide-y divide-line border-y border-line">
                {custom.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => setDraft(clone(s))} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-ink/[0.03]">
                      <ModeMark mode={s.mode} />
                      <span className="min-w-0 flex-1 truncate text-[14px]">{tr(s.title)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[14px] text-mute">{t('studio.none')}</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Editor({ initial, onClose }: { initial: Scenario; onClose: () => void }) {
  const { t, tr } = useT();
  const open = useNav((s) => s.open);
  const save = useProgress((s) => s.saveCustom);
  const remove = useProgress((s) => s.deleteCustom);
  const off = useSettings((s) => s.off);
  const def = useSettings((s) => s.def);
  const setS = useSettings((s) => s.set);
  const [draft, setDraft] = useState<Scenario>(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [json, setJson] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [savedAt, setSavedAt] = useState(0);
  const dpId = draft.first;
  const dp = draft.decisions[dpId];

  const frozen = useMemo(() => {
    try {
      return freeze(draft, dpId, off, def);
    } catch {
      return null;
    }
  }, [draft, dpId, off, def]);
  const evalr = useMemo(() => {
    try {
      return evaluateDecision(draft, dpId, off, def);
    } catch {
      return null;
    }
  }, [draft, dpId, off, def]);

  useEffect(() => {
    if (!frozen) return;
    const teams = Object.fromEntries(draft.players.map((p) => [p.id, p.team])) as Record<string, 'O' | 'D'>;
    usePlayback.getState().load(new ClipBuilder(frozen.pos, frozen.ball, teams).build(0.1), false);
  }, [frozen, draft.players]);

  useEffect(() => {
    setJson(JSON.stringify(draft, null, 2));
    const v = validateScenario(draft);
    setErrors(v.success ? [] : v.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
  }, [draft]);

  const onDrag = (id: string, x: number, z: number) => {
    setDraft((d) => {
      const n = clone(d);
      const p = n.players.find((pp) => pp.id === id)!;
      const ref = { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 };
      if (p.team === 'O') n.decisions[n.first].offense[id] = ref;
      else n.decisions[n.first].defense[id] = { ...n.decisions[n.first].defense[id], at: ref };
      return n;
    });
  };

  const pl = draft.players.find((p) => p.id === selected);
  const updatePlayer = (patch: Partial<Scenario['players'][number]>) =>
    setDraft((d) => ({ ...d, players: d.players.map((p) => (p.id === selected ? { ...p, ...patch } : p)) }));

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>
          ← {t('studio.title')}
        </Button>
        <div className="flex-1" />
        <Button
          variant="secondary"
          size="sm"
          disabled={errors.length > 0}
          onClick={() => {
            save(draft);
            setSavedAt(Date.now());
          }}
        >
          {savedAt ? t('studio.saved') : t('studio.save')}
        </Button>
        <Button
          size="sm"
          disabled={errors.length > 0}
          onClick={() => {
            save(draft);
            open({ kind: 'scenario', id: draft.id, off, def, source: 'studio' });
          }}
        >
          <IPlay size={14} /> {t('studio.play')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            remove(draft.id);
            onClose();
          }}
        >
          {t('studio.delete')}
        </Button>
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0">
          <div className="arena relative h-[48vh] min-h-[320px] overflow-hidden rounded-md">
            <Stage scenario={draft} frozen={frozen} showOverlays camera="overhead" selected={selected} onSelect={setSelected} onDrag={onDrag} />
          </div>
          <p className="mt-2 text-[12.5px] text-mute">{t('studio.drag')}</p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <LevelPicker compact label={t('lab.offense')} value={off} onChange={(v) => setS({ off: v })} tone="off" />
            <LevelPicker compact label={t('lab.defense')} value={def} onChange={(v) => setS({ def: v })} tone="def" />
          </div>

          <h2 className="eyebrow mb-2 mt-6">{t('studio.options')}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {dp.options.map((o) => {
              const e = evalr?.options.find((x) => x.optionId === o.id);
              return (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 text-[14px]">{tr(o.label)}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[12px] text-mute num">{e ? e.ev.toFixed(2) : '—'}</span>
                    {e && <GradePill grade={e.grade} />}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="min-w-0 space-y-6">
          <div className="space-y-3">
            {(['en', 'fr'] as const).map((l) => (
              <div key={l}>
                <label htmlFor={`title-${l}`} className="eyebrow">
                  {t('studio.title.field')} · {l.toUpperCase()}
                </label>
                <input id={`title-${l}`} value={draft.title[l]} onChange={(e) => setDraft((d) => ({ ...d, title: { ...d.title, [l]: e.target.value } }))} className="mt-1 h-9 w-full rounded border border-line bg-panel px-3 text-[14px] outline-none focus:border-ink/50" />
              </div>
            ))}
            {(['en', 'fr'] as const).map((l) => (
              <div key={l}>
                <label htmlFor={`prompt-${l}`} className="eyebrow">
                  {t('studio.prompt')} · {l.toUpperCase()}
                </label>
                <input
                  id={`prompt-${l}`}
                  value={dp.prompt[l]}
                  onChange={(e) => setDraft((d) => ({ ...d, decisions: { ...d.decisions, [dpId]: { ...d.decisions[dpId], prompt: { ...d.decisions[dpId].prompt, [l]: e.target.value } } } }))}
                  className="mt-1 h-9 w-full rounded border border-line bg-panel px-3 text-[14px] outline-none focus:border-ink/50"
                />
              </div>
            ))}
          </div>

          <div>
            <h2 className="eyebrow mb-2">{t('studio.players')}</h2>
            <div className="flex flex-wrap gap-1">
              {draft.players.map((p) => (
                <button key={p.id} onClick={() => setSelected(p.id)} className={`h-8 rounded-sm px-2 font-mono text-[11.5px] font-semibold ${selected === p.id ? 'bg-ink text-board' : p.team === 'O' ? 'bg-off/10 text-off' : 'bg-def/10 text-def'}`}>
                  #{p.number} {p.pos}
                </button>
              ))}
            </div>
            {pl ? (
              <div className="mt-3 space-y-2 rounded-md border border-line bg-panel p-3">
                <input id="pl-name" aria-label="name" value={pl.name} onChange={(e) => updatePlayer({ name: e.target.value })} className="h-9 w-full rounded border border-line bg-board px-3 text-[14px] outline-none" />
                <div className="eyebrow pt-1">{t('studio.attrs')}</div>
                {EDIT_ATTRS.map((k) => (
                  <label key={k} className="grid grid-cols-[90px_1fr_32px] items-center gap-2 text-[12px]">
                    <span className="text-mute">{k}</span>
                    <input id={`attr-${k}`} type="range" min={0} max={100} value={pl.attrs[k]} onChange={(e) => updatePlayer({ attrs: { ...pl.attrs, [k]: parseInt(e.target.value, 10) } })} className="accent-[rgb(var(--ink))]" />
                    <span className="text-right font-mono num">{pl.attrs[k]}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-mute">{t('studio.select')}</p>
            )}
          </div>

          <div>
            <h2 className="eyebrow mb-2">{t('studio.json')}</h2>
            <textarea id="studio-json" value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} className="thin-scroll h-56 w-full rounded border border-line bg-panel p-3 font-mono text-[11.5px] leading-relaxed outline-none focus:border-ink/50" />
            <div className="mt-2 flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  try {
                    const parsed = JSON.parse(json);
                    const v = validateScenario(parsed);
                    if (v.success) setDraft({ ...(parsed as Scenario), custom: true });
                    else setErrors(v.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`));
                  } catch (e) {
                    setErrors([(e as Error).message]);
                  }
                }}
              >
                {t('studio.apply')}
              </Button>
              <span className={`text-[12.5px] ${errors.length ? 'text-poor' : 'text-excellent'}`}>{errors.length ? t('studio.invalid') : t('studio.valid')}</span>
            </div>
            {errors.length > 0 && (
              <ul className="mt-2 space-y-1 font-mono text-[11.5px] text-poor">
                {errors.slice(0, 6).map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
