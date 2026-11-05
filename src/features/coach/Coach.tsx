import { useMemo, useState } from 'react';
import { useT } from '@/i18n';
import { useNav } from '@/state/nav';
import { useTeam, type ReviewStatus } from '@/state/team';
import { readProgress, tierMastery, useProgress, weaknesses } from '@/state/progress';
import { ALL_SCENARIOS, SCENARIO_BY_ID, familyOf } from '@/content/scenarios';
import { CONCEPT_BY_ID, TIERS } from '@/content/curriculum';
import { DEFAULT_MODEL, MODEL, MODEL_FIELDS, type ModelParams } from '@/engine/model';
import { evaluateDecision } from '@/engine/evaluate';
import { LEVELS, type Level } from '@/engine/types';
import { LEVEL_NAMES } from '@/engine/difficulty';
import { Bar, Button, GradePill, LevelPicker, Segmented } from '@/ui/kit';
import { IPlay } from '@/ui/icons';

type Section = 'team' | 'assign' | 'model' | 'reads';

export function Coach() {
  const { tr } = useT();
  const [sec, setSec] = useState<Section>('team');
  return (
    <div className="mx-auto max-w-6xl py-6 gutter lg:py-10">
      <h1 className="display text-[44px] font-extrabold uppercase sm:text-[56px]">{tr({ en: 'Coach', fr: 'Coach' })}</h1>
      <p className="mt-2 max-w-2xl text-[15px] text-mute">
        {tr({ en: 'Players on this device, assignments, and the expert review of every number and read in GameMind.', fr: 'Les joueurs de cet appareil, les devoirs, et la revue experte de chaque chiffre et de chaque lecture de GameMind.' })}
      </p>
      <div className="mt-6 overflow-x-auto">
        <Segmented<Section>
          value={sec}
          onChange={setSec}
          options={[
            { value: 'team', label: tr({ en: 'Team', fr: 'Équipe' }) },
            { value: 'assign', label: tr({ en: 'Assignments', fr: 'Devoirs' }) },
            { value: 'model', label: tr({ en: 'Model review', fr: 'Revue du modèle' }) },
            { value: 'reads', label: tr({ en: 'Read review', fr: 'Revue des lectures' }) },
          ]}
        />
      </div>
      <div className="mt-8">{sec === 'team' ? <TeamView /> : sec === 'assign' ? <Assignments /> : sec === 'model' ? <ModelReview /> : <ReadReview />}</div>
    </div>
  );
}

/* ---------------- team ---------------- */

function TeamView() {
  const { tr } = useT();
  const team = useTeam();
  const live = useProgress();
  const [name, setName] = useState('');
  const [pos, setPos] = useState('');
  const rows = team.profiles.map((p) => {
    const data = p.id === team.active ? live : readProgress(p.id);
    const reads = data.decisions.length;
    const ex = data.decisions.filter((d) => d.grade === 'excellent' || d.grade === 'good').length;
    const w = weaknesses(data);
    const last = Math.max(0, ...data.decisions.map((d) => d.at), ...Object.values(data.levels).map((l) => l.at));
    return { p, data, reads, rate: reads ? ex / reads : 0, weak: w.concepts.slice(0, 3), last };
  });
  return (
    <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
      <section className="min-w-0">
        <h2 className="eyebrow mb-3">{tr({ en: 'Players on this device', fr: 'Joueurs sur cet appareil' })}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-left font-mono text-[10.5px] uppercase tracking-wider text-mute">
                <th className="py-2 pr-3 font-normal">{tr({ en: 'Player', fr: 'Joueur' })}</th>
                <th className="py-2 pr-3 font-normal">XP</th>
                <th className="py-2 pr-3 font-normal">{tr({ en: 'Reads', fr: 'Lectures' })}</th>
                <th className="py-2 pr-3 font-normal">{tr({ en: 'Good or better', fr: 'Bien ou mieux' })}</th>
                <th className="py-2 pr-3 font-normal">{tr({ en: 'Mastery by tier', fr: 'Maîtrise par niveau' })}</th>
                <th className="py-2 font-normal">{tr({ en: 'Work on', fr: 'À travailler' })}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, data, reads, rate, weak, last }) => (
                <tr key={p.id} className="border-b border-line align-top">
                  <td className="py-3 pr-3">
                    <div className="font-semibold">{p.name || tr({ en: 'Me', fr: 'Moi' })}</div>
                    <div className="font-mono text-[10.5px] text-mute">{p.position || '—'}{last ? ` · ${new Date(last).toLocaleDateString()}` : ''}</div>
                    {team.active === p.id ? (
                      <span className="mt-1 inline-block rounded-sm bg-clock/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-clock">{tr({ en: 'Active', fr: 'Actif' })}</span>
                    ) : (
                      <button onClick={() => team.setActive(p.id)} className="mt-1 text-[12px] font-semibold text-def hover:underline">
                        {tr({ en: 'Switch to this player', fr: 'Passer à ce joueur' })}
                      </button>
                    )}
                  </td>
                  <td className="py-3 pr-3 font-mono num">{data.xp}</td>
                  <td className="py-3 pr-3 font-mono num">{reads}</td>
                  <td className="w-28 py-3 pr-3">
                    <Bar value={rate} tone="excellent" />
                    <span className="font-mono text-[11px] text-mute num">{Math.round(rate * 100)}%</span>
                  </td>
                  <td className="py-3 pr-3">
                    <div className="flex h-8 items-end gap-0.5">
                      {TIERS.map((t) => (
                        <span key={t.n} title={`${t.n}. ${tr(t.name)}`} className="w-2.5 rounded-t-[1px] bg-excellent" style={{ height: `${Math.max(6, tierMastery(data.mastery, t.n) * 100)}%`, opacity: 0.35 + tierMastery(data.mastery, t.n) * 0.65 }} />
                      ))}
                    </div>
                  </td>
                  <td className="py-3 text-[12.5px] text-mute">{weak.length ? weak.map((id) => tr(CONCEPT_BY_ID[id]?.name)).join(', ') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="eyebrow mb-3">{tr({ en: 'Add a player', fr: 'Ajouter un joueur' })}</h2>
        <div className="space-y-2">
          <input id="np-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr({ en: 'Name', fr: 'Nom' })} className="h-10 w-full rounded border border-line bg-panel px-3 text-[14px] outline-none focus:border-ink/50" />
          <input id="np-pos" value={pos} onChange={(e) => setPos(e.target.value)} placeholder={tr({ en: 'Position (PG, SG, SF, PF, C)', fr: 'Poste (MEN, ARR, AIL, AF, PIV)' })} className="h-10 w-full rounded border border-line bg-panel px-3 text-[14px] outline-none focus:border-ink/50" />
          <Button
            disabled={!name.trim()}
            onClick={() => {
              team.addProfile(name.trim(), pos.trim());
              setName('');
              setPos('');
            }}
          >
            {tr({ en: 'Add player', fr: 'Ajouter' })}
          </Button>
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-mute">
          {tr({
            en: 'Each player keeps separate progress on this device. Switch players before handing over the phone or laptop. Accounts and cloud sync come later.',
            fr: 'Chaque joueur garde sa propre progression sur cet appareil. Changez de joueur avant de passer le téléphone ou l’ordinateur. Les comptes et la synchronisation viendront ensuite.',
          })}
        </p>
        {team.profiles.length > 1 && (
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {team.profiles
              .filter((p) => p.id !== 'default')
              .map((p) => (
                <li key={p.id} className="flex items-center justify-between py-2 text-[13.5px]">
                  {p.name}
                  <button onClick={() => team.removeProfile(p.id)} className="text-[12px] text-poor hover:underline">
                    {tr({ en: 'Remove', fr: 'Supprimer' })}
                  </button>
                </li>
              ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ---------------- assignments ---------------- */

function Assignments() {
  const { tr } = useT();
  const team = useTeam();
  const open = useNav((s) => s.open);
  const [title, setTitle] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [players, setPlayers] = useState<string[]>(team.profiles.map((p) => p.id));
  const [off, setOff] = useState<Level>('pro');
  const [def, setDef] = useState<Level>('pro');
  const [q, setQ] = useState('');
  const list = ALL_SCENARIOS.filter((s) => !q || tr(s.title).toLowerCase().includes(q.toLowerCase())).slice(0, 60);
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="min-w-0">
        <h2 className="eyebrow mb-3">{tr({ en: 'New assignment', fr: 'Nouveau devoir' })}</h2>
        <input id="as-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr({ en: 'Title, e.g. Closeouts before Saturday', fr: 'Titre, ex. Closeouts avant samedi' })} className="h-10 w-full rounded border border-line bg-panel px-3 text-[14px] outline-none focus:border-ink/50" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <LevelPicker compact label={tr({ en: 'Offense', fr: 'Attaque' })} value={off} onChange={setOff} tone="off" />
          <LevelPicker compact label={tr({ en: 'Defense', fr: 'Défense' })} value={def} onChange={setDef} tone="def" />
        </div>
        <div className="mt-4 eyebrow">{tr({ en: 'Players', fr: 'Joueurs' })}</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {team.profiles.map((p) => {
            const on = players.includes(p.id);
            return (
              <button key={p.id} onClick={() => setPlayers(on ? players.filter((x) => x !== p.id) : [...players, p.id])} className={`h-8 rounded-sm px-3 text-[13px] ${on ? 'bg-ink text-board' : 'border border-line'}`}>
                {p.name || tr({ en: 'Me', fr: 'Moi' })}
              </button>
            );
          })}
        </div>
        <div className="mt-4 eyebrow">{tr({ en: 'Reads', fr: 'Lectures' })} · {picked.length}</div>
        <input id="as-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr({ en: 'Filter reads', fr: 'Filtrer les lectures' })} className="mt-1.5 h-9 w-full rounded border border-line bg-panel px-3 text-[13.5px] outline-none" />
        <ul className="thin-scroll mt-2 max-h-72 divide-y divide-line overflow-y-auto border-y border-line">
          {list.map((s) => {
            const on = picked.includes(s.id);
            return (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 py-2 text-[13.5px]">
                  <input id={`pick-${s.id}`} type="checkbox" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])} className="h-4 w-4 accent-[rgb(var(--ink))]" />
                  <span className="min-w-0 flex-1 truncate">{tr(s.title)}</span>
                  <span className={`font-mono text-[10px] uppercase ${s.mode === 'offense' ? 'text-off' : 'text-def'}`}>{s.mode === 'offense' ? 'O' : 'D'}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <Button
          className="mt-4"
          disabled={!title.trim() || !picked.length || !players.length}
          onClick={() => {
            team.saveAssignment({ id: `a${Date.now().toString(36)}`, title: title.trim(), reads: picked, off, def, players, createdAt: Date.now() });
            setTitle('');
            setPicked([]);
          }}
        >
          {tr({ en: 'Save assignment', fr: 'Enregistrer le devoir' })}
        </Button>
      </section>
      <section>
        <h2 className="eyebrow mb-3">{tr({ en: 'Current assignments', fr: 'Devoirs en cours' })}</h2>
        {team.assignments.length ? (
          <ul className="space-y-4">
            {team.assignments.map((a) => (
              <li key={a.id} className="rounded-md border border-line bg-panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-semibold">{a.title}</div>
                    <div className="font-mono text-[11px] uppercase text-mute">
                      {tr(LEVEL_NAMES[a.off])} / {tr(LEVEL_NAMES[a.def])} · {a.reads.length} {tr({ en: 'reads', fr: 'lectures' })}
                    </div>
                  </div>
                  <button onClick={() => team.removeAssignment(a.id)} className="text-[12px] text-poor hover:underline">
                    {tr({ en: 'Remove', fr: 'Supprimer' })}
                  </button>
                </div>
                <table className="mt-3 w-full text-[12.5px]">
                  <tbody>
                    {a.players.map((pid) => {
                      const prof = team.profiles.find((p) => p.id === pid);
                      if (!prof) return null;
                      const data = readProgress(pid);
                      const done = a.reads.filter((r) => data.records[`${r}:${a.off}:${a.def}`]).length;
                      return (
                        <tr key={pid} className="border-t border-line">
                          <td className="py-1.5">{prof.name || tr({ en: 'Me', fr: 'Moi' })}</td>
                          <td className="w-32 py-1.5">
                            <Bar value={done / a.reads.length} tone="clock" />
                          </td>
                          <td className="w-12 py-1.5 text-right font-mono num">
                            {done}/{a.reads.length}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {a.reads.slice(0, 6).map((r) => (
                    <button key={r} onClick={() => open({ kind: 'scenario', id: r, off: a.off, def: a.def, source: 'lab' })} className="inline-flex items-center gap-1 rounded-sm border border-line px-2 py-1 text-[12px] hover:border-ink/40">
                      <IPlay size={11} /> {tr(SCENARIO_BY_ID[r]?.title)}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[14px] text-mute">{tr({ en: 'No assignments yet.', fr: 'Aucun devoir pour l’instant.' })}</p>
        )}
      </section>
    </div>
  );
}

/* ---------------- model review ---------------- */

const FIELD_TEXT: Record<keyof ModelParams, { en: string; fr: string }> = {
  contestBase: { en: 'Make-rate multiplier when fully contested', fr: 'Multiplicateur de réussite sous contestation totale' },
  contestSlope: { en: 'Gain per extra metre of space', fr: 'Gain par mètre d’espace en plus' },
  contestMax: { en: 'Ceiling when wide open', fr: 'Plafond quand totalement seul' },
  closeSpeed: { en: 'Closeout speed (m/s)', fr: 'Vitesse de closeout (m/s)' },
  driveSpeed: { en: 'Driving speed (m/s)', fr: 'Vitesse en pénétration (m/s)' },
  helpSpeed: { en: 'Help defender speed (m/s)', fr: 'Vitesse de l’aide (m/s)' },
  helpRadius: { en: 'Distance at which help affects a finish (m)', fr: 'Distance à laquelle l’aide gêne une finition (m)' },
  helpFinishCut: { en: 'How much full help cuts a finish', fr: 'Impact d’une aide complète sur la finition' },
  beatBase: { en: 'Base chance to beat an on-ball defender', fr: 'Chance de base de battre son défenseur' },
  beatSlope: { en: 'Weight of handle versus defense', fr: 'Poids du dribble face à la défense' },
  laneRiskIn: { en: 'Turnover risk, defender in the lane', fr: 'Risque de perte, défenseur dans la ligne' },
  laneRiskNear: { en: 'Turnover risk, defender within 0.5 m', fr: 'Risque de perte, défenseur à moins de 0,5 m' },
  laneRiskClose: { en: 'Turnover risk, defender within 1 m', fr: 'Risque de perte, défenseur à moins d’1 m' },
  reset: { en: 'Value of a reset', fr: 'Valeur d’une relance' },
  gradeExcellent: { en: 'Excellent: within this many points of the best', fr: 'Excellent : à moins de ce nombre de points de la meilleure' },
  gradeGood: { en: 'Good: within', fr: 'Bien : à moins de' },
  gradeAcceptable: { en: 'Acceptable: within', fr: 'Acceptable : à moins de' },
  gradeRisky: { en: 'Risky: within (beyond is Poor)', fr: 'Risqué : à moins de (au-delà : Mauvais)' },
  riskyTurnover: { en: 'Turnover chance that makes a close option Risky', fr: 'Risque de perte qui rend une option proche Risquée' },
};

function ModelReview() {
  const { tr } = useT();
  const team = useTeam();
  const [readId, setReadId] = useState('read-the-low-man');
  const [lvl, setLvl] = useState<Level>('pro');
  const s = SCENARIO_BY_ID[readId];
  const ev = useMemo(() => {
    try {
      return evaluateDecision(s, s.first, lvl, lvl);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, lvl, team.model]);
  const groups: { key: 'shot' | 'move' | 'pass' | 'grade'; en: string; fr: string }[] = [
    { key: 'shot', en: 'Shooting under contest', fr: 'Tir sous contestation' },
    { key: 'move', en: 'Movement and help', fr: 'Déplacements et aide' },
    { key: 'pass', en: 'Passing lanes', fr: 'Lignes de passe' },
    { key: 'grade', en: 'Grade bands', fr: 'Seuils de notation' },
  ];
  const changed = Object.keys(team.model).length;
  return (
    <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
      <section className="min-w-0">
        <p className="mb-5 max-w-xl text-[14px] leading-relaxed text-mute">
          {tr({
            en: 'Every number the decision engine uses. Adjust them as a coach; grades across the app update immediately. Changes stay on this device until you reset them.',
            fr: 'Chaque chiffre utilisé par le moteur de décision. Ajustez-les en coach ; les notes se mettent à jour partout. Les changements restent sur cet appareil jusqu’à leur réinitialisation.',
          })}
        </p>
        <div className="space-y-8">
          {groups.map((g) => (
            <div key={g.key}>
              <h3 className="eyebrow mb-2">{tr(g)}</h3>
              <ul className="divide-y divide-line border-y border-line">
                {MODEL_FIELDS.filter((f) => f.group === g.key).map((f) => {
                  const v = MODEL[f.key] as number;
                  const isDefault = Math.abs(v - (DEFAULT_MODEL[f.key] as number)) < 1e-9;
                  return (
                    <li key={f.key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3">
                      <label htmlFor={`m-${f.key}`} className="text-[13.5px]">
                        {tr(FIELD_TEXT[f.key])}
                      </label>
                      <span className={`font-mono text-[12.5px] num ${isDefault ? 'text-mute' : 'font-semibold text-clock'}`}>{v.toFixed(f.step < 0.01 ? 3 : 2)}</span>
                      <input id={`m-${f.key}`} type="range" min={f.min} max={f.max} step={f.step} value={v} onChange={(e) => team.setModelParam({ [f.key]: parseFloat(e.target.value) } as Partial<ModelParams>)} className="col-span-2 accent-[rgb(var(--ink))]" />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        <Button variant="secondary" className="mt-6" disabled={!changed} onClick={team.resetModel}>
          {tr({ en: 'Reset to defaults', fr: 'Revenir aux valeurs par défaut' })} {changed ? `(${changed})` : ''}
        </Button>
      </section>
      <section className="lg:sticky lg:top-6 lg:self-start">
        <h2 className="eyebrow mb-3">{tr({ en: 'Live check', fr: 'Vérification en direct' })}</h2>
        <select id="mr-read" value={readId} onChange={(e) => setReadId(e.target.value)} className="h-10 w-full rounded border border-line bg-panel px-2 text-[14px]">
          {ALL_SCENARIOS.map((x) => (
            <option key={x.id} value={x.id}>
              {tr(x.title)}
            </option>
          ))}
        </select>
        <div className="mt-3">
          <Segmented<Level> value={lvl} onChange={setLvl} options={LEVELS.map((l) => ({ value: l, label: tr(LEVEL_NAMES[l]).split(' ')[0] }))} />
        </div>
        <p className="mt-4 text-[14px] font-medium">{tr(s.decisions[s.first].prompt)}</p>
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {ev?.options.map((o) => {
            const opt = s.decisions[s.first].options.find((x) => x.id === o.optionId)!;
            return (
              <li key={o.optionId} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 text-[13.5px]">{tr(opt.label)}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-[12px] text-mute num">{o.ev.toFixed(2)}</span>
                  <GradePill grade={o.grade} />
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

/* ---------------- read review ---------------- */

const STATUS: Record<ReviewStatus, { en: string; fr: string; cls: string }> = {
  unreviewed: { en: 'Not reviewed', fr: 'Non revue', cls: 'text-mute' },
  approved: { en: 'Approved', fr: 'Validée', cls: 'text-excellent' },
  changes: { en: 'Needs changes', fr: 'À corriger', cls: 'text-risky' },
};

function ReadReview() {
  const { tr } = useT();
  const team = useTeam();
  const open = useNav((s) => s.open);
  const [filter, setFilter] = useState<ReviewStatus | 'all'>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const statusOf = (id: string) => team.reviews[id]?.status ?? 'unreviewed';
  const list = ALL_SCENARIOS.filter((s) => filter === 'all' || statusOf(s.id) === filter);
  const counts = { approved: 0, changes: 0, unreviewed: 0 } as Record<ReviewStatus, number>;
  for (const s of ALL_SCENARIOS) counts[statusOf(s.id)]++;
  const selS = sel ? SCENARIO_BY_ID[sel] : null;
  const selEval = useMemo(() => (selS ? evaluateDecision(selS, selS.first, 'pro', 'pro') : null), [selS]);
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr]">
      <section className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Segmented<ReviewStatus | 'all'>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `${tr({ en: 'All', fr: 'Toutes' })} ${ALL_SCENARIOS.length}` },
              { value: 'unreviewed', label: `${tr(STATUS.unreviewed)} ${counts.unreviewed}` },
              { value: 'approved', label: `${tr(STATUS.approved)} ${counts.approved}` },
              { value: 'changes', label: `${tr(STATUS.changes)} ${counts.changes}` },
            ]}
          />
        </div>
        <Bar value={counts.approved / ALL_SCENARIOS.length} tone="excellent" />
        <ul className="thin-scroll mt-3 max-h-[60vh] divide-y divide-line overflow-y-auto border-y border-line">
          {list.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => {
                  setSel(s.id);
                  setNote(team.reviews[s.id]?.note ?? '');
                }}
                className={`flex w-full items-center gap-3 py-2.5 text-left text-[13.5px] hover:bg-ink/[0.03] ${sel === s.id ? 'bg-ink/[0.05]' : ''}`}
              >
                <span className="min-w-0 flex-1 truncate">{tr(s.title)}</span>
                <span className="font-mono text-[10px] uppercase text-mute">{familyOf(s)}</span>
                <span className={`w-24 text-right font-mono text-[10.5px] uppercase ${STATUS[statusOf(s.id)].cls}`}>{tr(STATUS[statusOf(s.id)])}</span>
              </button>
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          size="sm"
          className="mt-4"
          onClick={async () => {
            const text = JSON.stringify({ reviews: team.reviews, model: team.model }, null, 2);
            try {
              await navigator.clipboard.writeText(text);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? tr({ en: 'Copied', fr: 'Copié' }) : tr({ en: 'Copy review as JSON', fr: 'Copier la revue en JSON' })}
        </Button>
      </section>
      <section className="min-w-0">
        {selS && selEval ? (
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-mute">
              {familyOf(selS)} · {tr({ en: 'Tier', fr: 'Niveau' })} {selS.tier} · {selS.mode}
            </div>
            <h2 className="mt-1 text-[22px] font-semibold leading-tight">{tr(selS.title)}</h2>
            <p className="mt-2 text-[14px] text-mute">{tr(selS.summary)}</p>
            <Button size="sm" className="mt-3" onClick={() => open({ kind: 'scenario', id: selS.id, off: 'pro', def: 'pro', source: 'lab' })}>
              <IPlay size={13} /> {tr({ en: 'Watch it in 3D', fr: 'Voir en 3D' })}
            </Button>
            <h3 className="eyebrow mb-2 mt-6">{tr({ en: 'Engine grades at Pro / Pro', fr: 'Notes du moteur en Pro / Pro' })}</h3>
            <ul className="divide-y divide-line border-y border-line">
              {selEval.options.map((o) => {
                const opt = selS.decisions[selS.first].options.find((x) => x.id === o.optionId)!;
                return (
                  <li key={o.optionId} className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[13.5px] font-medium">{tr(opt.label)}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-mono text-[12px] text-mute num">{o.ev.toFixed(2)}</span>
                        <GradePill grade={o.grade} />
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-mute">{tr(opt.insight)}</p>
                  </li>
                );
              })}
            </ul>
            <label htmlFor="rv-note" className="eyebrow mt-6 block">
              {tr({ en: 'Coach note', fr: 'Note du coach' })}
            </label>
            <textarea id="rv-note" value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5 h-24 w-full rounded border border-line bg-panel p-3 text-[13.5px] outline-none focus:border-ink/50" />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => team.review(selS.id, { status: 'approved', note })}>
                {tr({ en: 'Approve', fr: 'Valider' })}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => team.review(selS.id, { status: 'changes', note })}>
                {tr({ en: 'Needs changes', fr: 'À corriger' })}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => team.review(selS.id, { status: 'unreviewed', note })}>
                {tr({ en: 'Clear', fr: 'Effacer' })}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-[14px] text-mute">{tr({ en: 'Select a read to review its grades and leave a verdict.', fr: 'Sélectionnez une lecture pour revoir ses notes et donner un verdict.' })}</p>
        )}
      </section>
    </div>
  );
}
