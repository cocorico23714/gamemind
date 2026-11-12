import { Shell } from './layout/Shell';
import { useNav } from './state/nav';
import { Home } from './features/home/Home';
import { Journey } from './features/journey/Journey';
import { LevelPlayer } from './features/journey/LevelPlayer';
import { Lab } from './features/lab/Lab';
import { ScenarioPlayer } from './features/lab/ScenarioPlayer';
import { ConceptPage, Library } from './features/library/Library';
import { Profile, ThemeSync } from './features/profile/Profile';
import { Studio } from './features/studio/Studio';
import { Coach } from './features/coach/Coach';
import { useTeam } from './state/team';
import { getScenario, useProgress } from './state/progress';
import { dailyChallenge } from './content/curriculum';
import { useT } from './i18n';
import type { Grade } from './engine/types';
import { FeedbackPanel } from './features/feedback/Feedback';
import { ConsentBanner } from './features/consent/ConsentBanner';
import { SimView } from './features/sim/SimView';

const RANK: Record<Grade, number> = { excellent: 5, good: 4, acceptable: 3, risky: 2, poor: 1 };

function ScenarioView() {
  const view = useNav((s) => s.view);
  const back = useNav((s) => s.back);
  const { t } = useT();
  if (view.kind !== 'scenario') return null;
  const s = getScenario(view.id);
  if (!s) return null;
  return (
    <ScenarioPlayer
      key={`${view.id}:${view.off}:${view.def}`}
      scenario={s}
      off={view.off}
      def={view.def}
      finishLabel={t('play.done')}
      onExit={back}
      onFinish={(_, steps) => {
        if (view.source === 'daily' && steps.length) {
          const d = dailyChallenge();
          const best = steps.map((x) => x.grade).sort((a, b) => RANK[b] - RANK[a])[0];
          useProgress.setState((p) => ({ daily: { ...p.daily, [d.key]: p.daily[d.key] && RANK[p.daily[d.key]] >= RANK[best] ? p.daily[d.key] : best } }));
        }
        back();
      }}
    />
  );
}

export default function App() {
  useTeam((s) => s.active); // hydrate team settings and model overrides at startup
  const tab = useNav((s) => s.tab);
  const view = useNav((s) => s.view);
  let body: JSX.Element;
  if (view.kind === 'level') body = <LevelPlayer key={view.id} id={view.id} />;
  else if (view.kind === 'concept') body = <ConceptPage key={view.id} id={view.id} />;
  else
    body =
      tab === 'today' ? <Home /> : tab === 'journey' ? <Journey /> : tab === 'lab' ? <Lab /> : tab === 'library' ? <Library /> : tab === 'profile' ? <Profile /> : tab === 'coach' ? <Coach /> : <Studio />;
  return (
    <>
      <ThemeSync />
      <Shell>{view.kind === 'scenario' || view.kind === 'sim' ? <Hidden /> : body}</Shell>
      <ScenarioView />
      {view.kind === 'sim' && <SimView onExit={() => useNav.getState().back()} />}
      <FeedbackPanel />
      <ConsentBanner />
    </>
  );
}

/** While a court read is open, the page underneath renders nothing (one 3D canvas at a time). */
function Hidden() {
  return <div className="h-[60vh]" />;
}
