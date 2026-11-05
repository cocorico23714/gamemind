# GameMind

Basketball intelligence platform — test build. English and French, no login, free.

## Run it

```bash
npm install
npm run dev        # local development
npm test           # engine and content tests (54)
npm run build      # production build in dist/
ARTIFACT=1 npx vite build && node scripts/inline-artifact.mjs   # single-page build
```

## What is in this build

- **3D court** (Three.js, React Three Fiber, Drei): FIBA half court, ten procedurally rigged human players with run, slide, dribble, screen, shoot, pass, closeout, contest, post and box-out animations; five cameras; pause, replay, scrub and slow motion; tap any player for position, responsibility, current action, tendencies, strengths, weaknesses, ratings and scouting tables; overlays for help areas, open shots, mismatches, passing lanes, driving lanes and assignments.
- **Scenario engine** (`src/engine`): scenarios are data (`src/content/scenarios`), validated by Zod (`schema.ts`). Authors write the ideal positions; `resolve.ts` places players for any offense/defense level pair; `timeline.ts` compiles setup and consequence clips. No animation is hand-made per scenario.
- **Six independent difficulty levels** (`difficulty.ts`): help depth, reaction time, contest quality, anticipation, rotations and disguises for defenses; spacing, decision-finding, relocation, screen quality and cutting for offenses; decision windows from Pro upward. Any of the 36 combinations works.
- **Deterministic decision evaluation** (`evaluate.ts`): every option becomes expected points from shot quality, defender distances, passing lanes, help timing, scouted splits and offensive IQ; graded Excellent / Good / Acceptable / Risky / Poor against the best option at that moment. Outcomes are sampled separately (`play.ts`), so a good decision can miss and a bad one can score.
- **16 court reads** (7 offense, 9 defense) including the multi-step "beat your man, then read the low man" and "when the weak hand is the wrong answer".
- **Curriculum**: 8 tiers, 185 bilingual concepts, 1,098 generated levels (learn, recognize, define, apply, review, court reads at 9 difficulty pairs, checkpoints, tier exams). Adding a concept or scenario adds levels.
- **Encyclopedia**: searchable, every concept with definition, application, related terms and linked 3D reads; 24 core concepts with full explanation, purpose, execution, responsibilities and common mistakes.
- **Progression**: XP, levels, streaks, concept mastery, Leitner spaced repetition, badges, achievements, daily and weekly challenges, weakness-based recommendations, personal records.
- **Studio**: clone any scenario, drag players on the 3D court, edit ratings, titles and prompts, watch grades recompute live, edit the JSON, validate, save and play.

## Not in this build (by design for the test phase)

Accounts, server database, shared leaderboards, payments and the AI tutor. Progress is stored in the browser. The data model in `src/engine/types.ts` and `src/state/progress.ts` maps directly to the planned PostgreSQL schema.

## Structure

```
src/engine      types, court geometry, difficulty, resolve, evaluate, timeline, play, schema, tests
src/content     scenarios, taxonomy (8 tiers), encyclopedia, curriculum generator
src/three       court, humanoid, stage, playback
src/features    home, journey (levels, quizzes), lab (scenario player), library, profile, studio
src/state       settings, progress, navigation
src/i18n        English and French strings
```
