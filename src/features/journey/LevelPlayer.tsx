import { demoFor } from '@/content/demos';
import { ConceptDemo } from '@/features/library/ConceptDemo';
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useSettings } from '@/state/settings';
import { getScenario, levelUnlocked, useProgress } from '@/state/progress';
import { CONCEPT_BY_ID, LEVELS_ALL, LEVEL_BY_ID, PASS_MARK, TIERS, kindName, questionsForLevel, scenariosFor, type LevelDef } from '@/content/curriculum';
import { DEEP } from '@/content/encyclopedia';
import { LEVEL_NAMES } from '@/engine/difficulty';
import { Bar, Button } from '@/ui/kit';
import { IBack, ICheck, IClose } from '@/ui/icons';
import { ScenarioPlayer } from '../lab/ScenarioPlayer';

function Frame({ l, children, onBack }: { l: LevelDef; children: React.ReactNode; onBack: () => void }) {
  const { t, tr } = useT();
  const tier = TIERS.find((x) => x.n === l.tier)!;
  const stage = tier.stages.find((s) => s.id === l.stage)!;
  return (
    <div className="mx-auto max-w-2xl py-6 gutter lg:py-10">
      <button onClick={onBack} className="inline-flex items-center gap-1 text-[13px] font-medium text-mute hover:text-ink">
        <IBack size={16} /> {t('level.back')}
      </button>
      <div className="mt-4 font-mono text-[11px] uppercase tracking-wider text-mute">
        {t('journey.tier', { n: tier.n })} · {tr(stage.name)} · {tr(kindName(l.kind))} · #{l.n}
      </div>
      {children}
    </div>
  );
}

export function LevelPlayer({ id }: { id: string }) {
  const l = LEVEL_BY_ID[id];
  const back = useNav((s) => s.back);
  if (!l) return null;
  if (l.kind === 'learn') return <Learn l={l} onBack={back} />;
  if (l.kind === 'scenario') return <ScenarioLevel l={l} onBack={back} />;
  return <Quiz l={l} onBack={back} />;
}

function useNext(l: LevelDef) {
  const levels = useProgress((s) => s.levels);
  const unlockAll = useSettings((s) => s.unlockAll);
  const idx = LEVELS_ALL.findIndex((x) => x.id === l.id);
  return LEVELS_ALL.slice(idx + 1).find((x) => levelUnlocked({ ...levels, [l.id]: { best: 1, at: 0 } }, x, unlockAll));
}

function NextButton({ l }: { l: LevelDef }) {
  const { t } = useT();
  const open = useNav((s) => s.open);
  const go = useNav((s) => s.go);
  const next = useNext(l);
  if (!next) return <Button onClick={() => go('journey')}>{t('level.back')}</Button>;
  return (
    <Button
      onClick={() => {
        useNav.setState((s) => ({ stack: s.stack }));
        open({ kind: 'level', id: next.id });
      }}
    >
      {t('level.next')}
    </Button>
  );
}

/* ---------------- learn ---------------- */

function Learn({ l, onBack }: { l: LevelDef; onBack: () => void }) {
  const { t, tr } = useT();
  const open = useNav((s) => s.open);
  const complete = useProgress((s) => s.completeLevel);
  const answer = useProgress((s) => s.answer);
  const view = useProgress((s) => s.view);
  const done = useProgress((s) => !!s.levels[l.id]);
  const c = CONCEPT_BY_ID[l.concept!];
  const deep = DEEP[c.id];
  const scen = scenariosFor(c.id);
  const [finished, setFinished] = useState(done);
  return (
    <Frame l={l} onBack={onBack}>
      <h1 className="display mt-2 text-[44px] font-extrabold uppercase leading-[0.95] sm:text-[52px]">{tr(c.name)}</h1>
      <p className="mt-5 text-[19px] leading-relaxed">{tr(c.definition)}</p>
      <div className="mt-6 border-l-2 border-clock pl-4">
        <div className="eyebrow">{t('lib.application')}</div>
        <p className="mt-1 text-[16px] leading-relaxed">{tr(c.application)}</p>
      </div>
      <div className="mt-6">
        <ConceptDemo conceptId={c.id} />
      </div>
      {deep && (
        <div className="mt-6">
          <div className="eyebrow">{t('lib.explanation')}</div>
          <p className="mt-1 text-[15px] leading-relaxed text-ink/85">{tr(deep.explanation)}</p>
        </div>
      )}
      {scen.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {scen.slice(0, 2).map((s) => (
            <Button key={s.id} variant="secondary" size="sm" onClick={() => open({ kind: 'scenario', id: s.id, off: 'pro', def: 'pro', source: 'level' })}>
              {t('lib.see3d')}: {tr(s.title)}
            </Button>
          ))}
        </div>
      )}
      <p className="mt-8 text-[13px] text-mute">{t('level.learnFooter')}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {!finished ? (
          <Button
            size="lg"
            onClick={() => {
              complete(l.id, 1);
              answer(c.id, true);
              view(c.id);
              setFinished(true);
            }}
          >
            <ICheck size={18} /> {t('level.gotIt')}
          </Button>
        ) : (
          <NextButton l={l} />
        )}
        <Button variant="ghost" size="lg" onClick={() => open({ kind: 'concept', id: c.id })}>
          {t('level.readConcept')}
        </Button>
      </div>
    </Frame>
  );
}

/* ---------------- quiz ---------------- */

function Quiz({ l, onBack }: { l: LevelDef; onBack: () => void }) {
  const { t, tr } = useT();
  const complete = useProgress((s) => s.completeLevel);
  const answer = useProgress((s) => s.answer);
  const [attempt, setAttempt] = useState(0);
  const qs = useMemo(() => questionsForLevel(l, attempt), [l, attempt]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  // Which option's 3D demonstration is open.
  const [preview, setPreview] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = qs[i];

  const check = () => {
    if (!picked) return;
    const ok = picked === q.answer;
    setChecked(true);
    if (ok) setCorrect((n) => n + 1);
    answer(q.concept, ok);
  };
  const advance = () => {
    if (i + 1 >= qs.length) {
      const score = correct / qs.length;
      if (score >= PASS_MARK) complete(l.id, score);
      setFinished(true);
      return;
    }
    setI(i + 1);
    setPicked(null);
    setChecked(false);
    setPreview(null);
  };
  const retry = () => {
    setAttempt((a) => a + 1);
    setPreview(null);
    setI(0);
    setPicked(null);
    setChecked(false);
    setCorrect(0);
    setFinished(false);
  };

  if (finished) {
    const score = correct / qs.length;
    const passed = score >= PASS_MARK;
    return (
      <Frame l={l} onBack={onBack}>
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className={`display mt-4 text-[56px] font-extrabold uppercase ${passed ? 'text-excellent' : 'text-risky'}`}>{passed ? t('level.passed') : t('level.failed')}</h1>
          <p className="mt-2 text-[16px]">{t('level.score', { n: correct, total: qs.length })}</p>
          {passed && <p className="mt-1 font-mono text-[13px] text-clock">{t('level.xp', { n: l.xp })}</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            {passed ? <NextButton l={l} /> : <Button onClick={retry}>{t('level.retry')}</Button>}
            <Button variant="ghost" onClick={onBack}>
              {t('level.back')}
            </Button>
          </div>
        </motion.div>
      </Frame>
    );
  }

  const ansName = tr(CONCEPT_BY_ID[q.answer].name);
  return (
    <Frame l={l} onBack={onBack}>
      <div className="mt-3 flex items-center gap-3">
        <Bar value={(i + (checked ? 1 : 0)) / qs.length} />
        <span className="shrink-0 font-mono text-[11px] text-mute num">{t('level.question', { n: i + 1, total: qs.length })}</span>
      </div>
      <h1 className="mt-6 text-[22px] font-semibold leading-snug">{tr(q.prompt)}</h1>
      {q.body && <p className="mt-3 rounded-md border border-line bg-panel p-4 text-[16px] leading-relaxed">{tr(q.body)}</p>}
      <div className="mt-5 space-y-2" role="radiogroup">
        {q.options.map((o) => {
          const isPick = picked === o.id;
          const isAns = o.id === q.answer;
          let cls = 'border-line bg-panel hover:border-ink/40';
          if (checked && isAns) cls = 'border-excellent bg-excellent/10';
          else if (checked && isPick) cls = 'border-poor bg-poor/10';
          else if (isPick) cls = 'border-ink bg-panel';
          return (
            <div key={o.id} className="flex items-stretch gap-2">
              <button
                role="radio"
                aria-checked={isPick}
                disabled={checked}
                onClick={() => setPicked(o.id)}
                className={`flex min-w-0 flex-1 items-start gap-3 rounded-md border px-4 py-3 text-left text-[15px] leading-snug transition-colors ${cls}`}
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${isPick ? 'border-ink bg-ink text-board' : 'border-line'}`}>
                  {checked && isAns ? <ICheck size={13} /> : checked && isPick ? <IClose size={12} /> : null}
                </span>
                <span>{tr(o.text)}</span>
              </button>
              {demoFor(o.id) && (
                <button
                  onClick={() => setPreview(preview === o.id ? null : o.id)}
                  aria-label={tr({ en: 'Watch this option in 3D', fr: 'Voir cette option en 3D' })}
                  aria-pressed={preview === o.id}
                  className={`flex w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border font-mono text-[11px] font-semibold transition-colors ${preview === o.id ? 'border-clock bg-clock/15 text-ink' : 'border-line bg-panel text-mute hover:border-ink/40 hover:text-ink'}`}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                  3D
                </button>
              )}
            </div>
          );
        })}
      </div>
      {preview && (
        <div className="mt-4">
          <ConceptDemo key={preview} conceptId={preview} autoPlay title={`${tr({ en: 'Option', fr: 'Option' })} ${q.options.findIndex((o) => o.id === preview) + 1} · 3D`} />
        </div>
      )}
      {checked && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5 border-l-2 pl-4" style={{ borderColor: picked === q.answer ? 'rgb(var(--g-excellent))' : 'rgb(var(--g-poor))' }}>
          <div className={`text-[15px] font-semibold ${picked === q.answer ? 'text-excellent' : 'text-poor'}`}>{picked === q.answer ? t('level.correct') : t('level.incorrect')}</div>
          <p className="mt-1 text-[14px] leading-relaxed text-ink/85">
            {picked !== q.answer && <>{t('level.answer', { name: ansName })} </>}
            {tr(CONCEPT_BY_ID[q.answer].definition)}
          </p>
        </motion.div>
      )}
      <div className="sticky bottom-[calc(66px+env(safe-area-inset-bottom,0px))] mt-6 bg-board/95 py-3 backdrop-blur lg:bottom-0">
        {!checked ? (
          <Button size="lg" className="w-full sm:w-auto" disabled={!picked} onClick={check}>
            {t('level.check')}
          </Button>
        ) : (
          <Button size="lg" className="w-full sm:w-auto" onClick={advance}>
            {t('level.continue')}
          </Button>
        )}
      </div>
    </Frame>
  );
}

/* ---------------- scenario level ---------------- */

function ScenarioLevel({ l, onBack }: { l: LevelDef; onBack: () => void }) {
  const { t, tr } = useT();
  const complete = useProgress((s) => s.completeLevel);
  const s = getScenario(l.scenario!)!;
  const [playing, setPlaying] = useState(true);
  const [result, setResult] = useState<number | null>(null);
  if (playing) {
    return (
      <ScenarioPlayer
        scenario={s}
        off={l.off!}
        def={l.def!}
        onExit={() => (result === null ? onBack() : setPlaying(false))}
        onFinish={(score) => {
          if (score >= 0.55) complete(l.id, score);
          setResult(score);
          setPlaying(false);
        }}
      />
    );
  }
  const passed = (result ?? 0) >= 0.55;
  return (
    <Frame l={l} onBack={onBack}>
      <h1 className="display mt-2 text-[40px] font-extrabold uppercase">{tr(s.title)}</h1>
      <p className="mt-1 font-mono text-[12px] uppercase tracking-wider text-mute">
        <span className="text-off">{tr(LEVEL_NAMES[l.off!])}</span> / <span className="text-def">{tr(LEVEL_NAMES[l.def!])}</span>
      </p>
      <p className={`display mt-6 text-[48px] font-extrabold uppercase ${passed ? 'text-excellent' : 'text-risky'}`}>{passed ? t('level.passed') : t('level.failed')}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {passed ? <NextButton l={l} /> : <Button onClick={() => setPlaying(true)}>{t('level.retry')}</Button>}
        <Button variant="ghost" onClick={onBack}>
          {t('level.back')}
        </Button>
      </div>
    </Frame>
  );
}
