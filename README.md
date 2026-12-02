# Clackwork 🔔 — the daily domino-chain puzzle for Reddit

Turn the dominoes, push once, and watch your chain clack across the table to ring the gong — in as few taps as possible.

**Play:** r/<your-subreddit> · a new board every day at 00:01 UTC

## How to play
- Tap a domino to turn it a quarter clockwise.
- Press **PUSH**: the glowing domino falls, and each domino knocks over the one it points at.
- Topple **every** domino and ring the 🔔 gong. You have 3 pushes.
- Score with partial credit: wins earn 300–1,000 points, losses earn up to 290 based on your best push, and hints reduce your score.

## Why it's fun
- Every chain plays a melody: each domino rings a rising note of a pentatonic scale.
- Monday is gentle, Sunday is wild: 12 → 24 dominoes.
- Post a spoiler-free scorecard to the thread with one tap, see your global percentile, and wear your streak as flair.

## Tech
- Devvit Web 0.15.6 · React 18 · TypeScript · Tailwind 4 · Express 5 · Redis · Scheduler
- Deterministic generator (FNV-1a + mulberry32 seeded by date) plus an exact solver that enumerates every winning path. Par is proven, and solvability is checked for 2 years of puzzles in CI.
- All audio is synthesized live with the Web Audio API. No assets.

## Develop
    npm install
    npx devvit login
    npm run dev        # devvit playtest on dev.subreddit
    npm test           # generator + scoring tests
    npm run deploy     # type-check, test, upload


## Local browser simulation (no Reddit login required)

This branch includes an isolated local simulation mode. It uses the real shared puzzle generator and chain physics, while mocking Reddit-backed initialization/statistics and disabling Reddit-only actions.

```bash
npm install
npm run local
```

Open **http://127.0.0.1:5173/?local=1** in your browser. The visible LOCAL SIMULATION banner confirms that mock mode is active.

To build a static local simulation bundle:

```bash
npm run build:local
```

The local bundle is written to `dist-local/`. The normal `npm run build`, `npm run deploy`, and Devvit production configuration remain unchanged.

The local mode supports the three-hint interaction and local win/loss scoring. Because it emulates logged-out play, hint usage is not persisted after a browser reload. It does not test Reddit authentication, Redis persistence, subreddit posting, scheduler execution, flair changes, or Reddit comment permissions. Those require a restored Reddit account and a real Devvit playtest.
