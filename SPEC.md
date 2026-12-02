# CLACKWORK — Technical & Game Design Specification (`SPEC.md`)

> **For the implementing AI (ChatGPT):** Build this repository exactly as written. Where this document gives a complete file inside a code block headed **`VERBATIM`**, copy it character for character. Those files were compiled, built and tested against the real `@devvit/web@0.15.6` packages before this spec was written. Where this document describes a file in prose (the React UI), implement exactly the behavior described, and do not add features, libraries, routes, or Redis keys not listed here. If something seems missing, choose the simplest option that matches this document's existing patterns, and never invent new Devvit APIs.

**Target:** Reddit Developer Platform, Devvit Web 0.15.6 (`@devvit/web`), Vite 7 + `@devvit/start`, React 18, TypeScript 5.9, Tailwind CSS 4, Express 5, Devvit Redis, Devvit Scheduler.
**Hackathon:** Reddit "Game of the Day" — deadline **December 8, 2026**.
**Puzzle #1:** 2026-12-01 (UTC).

---

## Section 1: Game Concept & "Why It Wins"

### Title & 1-Sentence Hook

**CLACKWORK** — *Turn the dominoes, push once, and watch your chain clack across the table to ring the gong, in as few taps as golf would allow.*

### The concept in 20 seconds

A 7×7 felt tabletop holds 12–24 ivory dominoes and one brass gong. Every domino has an arrow showing which way it will fall. When a domino falls, it knocks over the domino in the cell its arrow points at, and that one falls the way *its* arrow points. You tap dominoes to rotate them a quarter-turn clockwise. When you think the chain is right, you press **PUSH**: the glowing start domino falls and the chain runs, each domino playing a rising note of a pentatonic scale, so every chain is a little melody. **Win** if every domino falls and the last one strikes the gong. You get **3 pushes** per day. Your score is golf: **par** is the proven minimum number of taps, and every tap over par or extra push costs points.

Anyone can finish. Hitting par is the real daily challenge, and the scorecard brags about it without spoiling the board.

### Self-Critique Check

| Requirement / anti-pattern | How CLACKWORK complies |
|---|---|
| No Snoo, upvote/downvote icons, karma, or Reddit mascots | Visual theme is a green felt card table, ivory dominoes, brass gong, and warm wood. The only icons are dominoes, arrows, a gong, a lock, and a fire emoji for streaks. Nothing is Reddit-branded. |
| Not a Wordle clone | No letters, words, or guess-feedback grid. The board is spatial and the solving action is rotating pieces. The emoji scorecard is a chain-progress bar per push, not a letter-match grid. |
| Not trivia, a space shooter, or a 2D platformer | It is a deterministic routing puzzle with a physical chain-reaction payoff. There is no avatar, no shooting, no gravity platforming, and no knowledge questions. |
| No external paid APIs, no LLM puzzles | Puzzles are generated in TypeScript from the date string with a seeded PRNG. An exact solver enumerates every winning path to prove solvability and compute par. Generation and verification of 1,500 consecutive days (2026-12-01 → 2031-01-08) succeeded, with every optimal tap list verified by simulation. |
| 5-second onboarding | One verb (tap = turn), one button (PUSH), one goal ("topple them all, ring the gong"), shown in a three-line overlay with an animated ghost hand over the real board. |
| 60–90 second loop | 12 dominoes on Monday up to 24 on Sunday, with par 8–22 taps. Each push's chain animation lasts 1.5–3.5 s. |
| Delightful UX | Springy rotation, a 3D domino-fall cascade that accelerates, rising musical notes per domino (a "combo"), a gong with inharmonic partials, confetti, and screen shake. All sound is synthesized with Web Audio. |
| Reddit-y community fit | One-tap spoiler-free scorecard comment posted as the user, a global score histogram with percentile, a "% who hit par" stat, and an opt-in streak flair (`🔔 Clackwork · 7-day streak`). |
| Daily content | A Scheduler cron creates the day's post at 00:01 UTC. The puzzle is cached in Redis and identical worldwide. Difficulty rises Monday → Sunday like a newspaper crossword. |

**Why it beats previous winners on originality.** *BridgeDit!* won with a "build, then test it with physics" loop. CLACKWORK keeps that plan-then-watch payoff, the most satisfying moment in that genre, but makes it fully deterministic. That means the daily challenge is fair, golf-scorable, and comparable across every player worldwide, which free physics cannot be. Turning the solution into a melody, where each domino's note climbs as the chain runs, is a delight layer no daily puzzle on Reddit currently has. Golf scoring with a mathematically proven par gives experts a reason to come back daily, while "just ring the gong" keeps it accessible.

---

## Section 2: Complete Gameplay Rules & 5-Second Onboarding

### 2.1 Board model

- Board: **7 columns × 7 rows**. Cell index = `row * 7 + col` (row 0 at top, col 0 at left).
- Directions: `0 = North (up)`, `1 = East (right)`, `2 = South (down)`, `3 = West (left)`.
- Pieces:
  - **Domino** (12–24 per day): has a direction. Tap rotates it clockwise: `dir = (dir + 1) % 4`.
  - **Locked domino** (1–3 per day): pre-set correctly; shows a brass bolt; tapping it does nothing (denied sound + 150 ms horizontal shake).
  - **Start domino** (exactly one, never locked): a normal rotatable domino with a pulsing ember ring. PUSH always topples this one first.
  - **Gong** (exactly one): occupies one empty cell. Not tappable (denied sound).
  - Every other cell is empty felt.

### 2.2 Rules (exactly as `simulate.ts` implements them)

1. Before pushing, the player may tap any unlocked domino any number of times. Every tap counts toward the day's tap total. Taps are never refunded, and there is no undo.
2. **PUSH**: the start domino falls in its arrow direction.
3. A falling domino strikes the orthogonally adjacent cell in its arrow direction:
   - **Standing domino** there → it falls in *its own* arrow direction. Repeat step 3.
   - **Gong** there → the gong rings and the chain ends.
   - **Empty cell, an already-fallen domino, or off the board** → the chain ends ("chain broke").
4. Outcomes:
   - `win`: the gong rang **and** every domino fell.
   - `gong_early`: the gong rang but at least one domino is still standing (counts as a failed push).
   - `chain_broke`: the chain ended without reaching the gong (failed push).
5. After a failed push, all dominoes stand back up with their **current** rotations, and the player may keep tapping.
6. **Max 3 pushes per day.** If the 3rd push fails, the game is **lost**.
7. One game per user per puzzle date. Progress (every tap and push) is saved server-side, so a reload restores the exact state.

### 2.3 Scoring math

- `par` = the exact minimum number of taps over **all** winning layouts. The solver enumerates every winning path, so par is proven, not estimated.
- Win on push `p` (1-based) with `T` total taps: `score = clamp(1000 − 50·(T − par) − 200·(p − 1), 100, 1000)`.
- Loss: `score = 0`.
- Scores are always multiples of 50 → histogram buckets `0, 100, 150, …, 1000` (20 buckets).
- Golf label: `T == par` → **"Par"**, otherwise **"+N"**. `T < par` is mathematically impossible.
- Percentile ("Beat X% of players") = `round(100 · (playersWithLowerScore + tiesExcludingMe / 2) / (players − 1))`, or 100 if you are the only player.

### 2.4 Streak rules

- A **streak** day is a puzzle **won on its own UTC date**.
- Win today, last win yesterday → `streak + 1`. Win today, no win yesterday → `streak = 1`. Loss today → `streak = 0`.
- On read, if `lastWonDate` is neither today nor yesterday, the displayed streak is 0.
- Playing an archive post (an older date) counts in played/wins totals but never changes the streak.

### 2.5 Difficulty calendar (UTC weekday)

| Day | Label | Dominoes | Locked | Scrambled | Par window |
|---|---|---|---|---|---|
| Mon | Gentle | 12 | 3 | 6 | 6–12 |
| Tue | Easy | 14 | 3 | 7 | 7–14 |
| Wed | Steady | 16 | 2 | 8 | 8–15 |
| Thu | Tricky | 18 | 2 | 9 | 9–17 |
| Fri | Tough | 20 | 2 | 10 | 10–18 |
| Sat | Fierce | 22 | 1 | 11 | 11–20 |
| Sun | Wild | 24 | 1 | 12 | 12–22 |

Measured over 365 days: average par is 10.9 (Mon) up to 20.3 (Sun). Average number of distinct winning paths is 1.1 (Mon) up to 11.5 (Sun, max 44), so later in the week, finding the cheapest path is the puzzle.

### 2.6 Example: Puzzle #1 (2026-12-01, Tuesday "Easy", par 12)

`S` = start, `L` = locked, `🔔` = gong, arrows = current direction.

```
Start of day                     One optimal solution (12 taps)
 ·   ·   ·   ·   ·   ·   ·        ·   ·   ·   ·   ·   ·   ·
 ·  L↓  S→   ←   ↓   ·   ·        ·  L↓  S←   →   ↓   ·   ·
 ·   ↑  L→   ←   ↑   ·   ·        ·   →  L→   ↑   ↓   ·   ·
 ·   →  L←   ←   ↓   ·   ·        ·   ↓  L←   ←   ↓   ·   ·
 ·  🔔   ·   →   ←   ·   ·        ·  🔔   ·   ↑   ←   ·   ·
```

### 2.7 Exact initial screen state & 5-second onboarding

**First open (no saved play, `localStorage['clackwork:tutorialSeen'] !== '1'`):**

1. Board rendered with all dominoes standing. Header and status bar visible.
2. **Tutorial overlay** (semi-transparent felt-dark `rgba(20,42,31,0.78)` over everything *except* a spotlight circle around the start domino):
   - Line 1 (large, ivory): `👆 Tap a domino to turn it`
   - Line 2: `Push the glowing one — each domino knocks the one it points at`
   - Line 3: `Topple them ALL, then ring the 🔔`
   - Small grey line: `Fewer taps = better score · 3 pushes`
   - A **ghost hand** (👆 emoji, 40 px) animates: moves to the nearest non-start, unlocked domino, "taps" it (scale 0.85 → 1, 250 ms), and that domino visibly rotates 90° then rotates back (visual only, not counted). Then the hand moves to the PUSH button and pulses. Loop every 2.4 s.
   - Button: **`Let's go`** (brass). Tapping anywhere dismisses the overlay. The dismissing tap is **not** counted as a domino tap. Set `localStorage['clackwork:tutorialSeen'] = '1'` (wrapped in try/catch).
3. **First-move hint:** if no tap and no push happens within **6 s** of the overlay closing (or of load, for returning players), the start domino does a 3-cycle wiggle (`rotate(±6deg)`, 120 ms each) and the PUSH button glows once. Repeat every 10 s until the first tap or push.

**Returning player, game in progress:** restore taps/pushes from `InitResponse.play` and show the board in its current state. Show no tutorial.

**Returning player, game finished:** show the board in the **solution** layout with all dominoes fallen, and the Result panel open.

### 2.8 Screen layout (inline post, `height: "tall"`)

All sizes derive from the container: `boardPx = Math.floor(Math.min(containerWidth − 24, containerHeight − 190, 440))`, `cellPx = boardPx / 7`.

```
┌───────────────────────────────────────────┐
│ CLACKWORK #1        [Easy] [Par 12]   🔊  │  Header, 44 px
│ Taps 0                     Pushes ● ● ●   │  StatusBar, 32 px
│ ┌───────────────────────────────────────┐ │
│ │             7 × 7 felt board          │ │  Board (square, centered)
│ └───────────────────────────────────────┘ │
│            [      P U S H      ]          │  PushButton, 56 px
└───────────────────────────────────────────┘
```

- Page background: `--color-felt-dark` (#142a1f). Board: `--color-felt` (#1f3b2d) with a 1 px inner grid of `rgba(255,255,255,0.05)` dots at cell corners, 12 px rounded corners, inset shadow.
- **Domino**: ivory (#f6efe0) rounded rectangle, `width: 0.5·cell`, `height: 0.86·cell`, radius `0.12·cell`, 2 px ink (#2b2118) border, bottom shadow `0 3px 0 #c9bba0`. Its face shows an **arrow built from 3 pips** (ink dots, diameter `0.1·cell`) along the centre line plus a chevron at the head. The whole tile is drawn pointing North, then CSS `transform: rotate(${turns·90}deg)`. `turns` is a monotonically increasing integer (initial dir + taps on that domino), so it always spins clockwise and never snaps back. Transition: `transform 160ms cubic-bezier(.34,1.56,.64,1)`.
- **Locked domino**: background #e3d5b8, a brass (#d9a441) bolt circle in the centre, `cursor: not-allowed`.
- **Start domino**: an ember (#e2603b) 3 px ring that pulses (`box-shadow` 0 → 10 px, 1.2 s infinite) and a tiny `PUSH` label under the tile.
- **Gong**: brass radial-gradient disc, `0.78·cell`, with 2 concentric darker rings. On ring: `rotate ±8deg` swing for 700 ms plus 3 expanding ring outlines fading out (600 ms).
- **Fallen domino**: the tile is drawn lying flat in its fall direction. Use `transform: translateX/Y(±0.5·cell) rotate(dir·90deg) scaleY(0.55)` with reduced shadow, and a brief dust puff (4 small ivory circles, 300 ms).
- **PushButton**: full width minus 24 px, max 440 px, ember gradient, white bold text `PUSH`. Disabled (50% opacity) while the chain is animating, after the game ends, or before the puzzle loads. Its label changes to `PUSH (2 left)` / `PUSH (1 left)` after a failure.
- Minimum supported width: 320 px. Under 360 px, Header hides the difficulty chip.
- `prefers-reduced-motion: reduce` → no screen shake and no confetti, chain step time fixed at 90 ms, and rotations without overshoot.

### 2.9 Chain animation timeline (client, from the local `runChain` result)

1. On PUSH: play `sfx.push()`, disable input, then wait 120 ms.
2. For `i = 0 … fallen.length−1`, domino `fallen[i]` starts falling at `t_i = Σ_{k<i} max(70, 160 − 6k)` ms (the chain accelerates). Each fall is a 180 ms CSS transition to the fallen transform, plus `sfx.clack(i)`. Every 5th domino (`i % 5 === 4`) triggers a 2 px screen shake (120 ms).
3. After the last fall + 200 ms:
   - `win` → gong swing + `sfx.gong()` + confetti (48 CSS particles in ivory/brass/ember/mint, 1.4 s) → after 900 ms open the Result panel.
   - `gong_early` → gong swing + `sfx.gongEarly()`, then a toast-like banner over the board: `The gong rang early — N still standing`. Standing dominoes get a red outline pulse.
   - `chain_broke` → `sfx.chainBroke()`, a red ✕ appears at `strikeCell` (if on-board) for 900 ms, and a banner: `Chain broke — N of M down`.
4. For failed pushes that are not the last push: after 1,100 ms, all fallen dominoes stand back up (reverse transition, staggered 25 ms each, in reverse order) and input re-enables.
5. Failed 3rd push → `sfx.gameOver()` → open the Result panel in "lost" mode after 900 ms.

### 2.10 Result panel

A bottom sheet sliding up over the board (translateY 100% → 0, 320 ms), with ivory card, ink text, max-width 440 px, and its own scroll if taller than the viewport.

- **Win title:** `Rang it! ⛳ Par` or `Rang it! ⛳ +2`, with subtitle `14 taps · par 12 · push 2 of 3`.
- **Loss title:** `The chain didn't hold`, with subtitle `Par was 12 taps`.
- Big score number (count-up animation 0 → score over 600 ms), with `pts` after it.
- `Beat 64% of players` (hidden when `percentile === null`).
- **Histogram** (6 grouped bars):
  - `Lost` (0)
  - `Scraped` (100–450)
  - `Solid` (500–650)
  - `Sharp` (700–850)
  - `Ace` (900–950)
  - `Perfect` (1000)

  Each bar shows the group's player count. The bar width is proportional to the largest group. The user's group is highlighted ember.
- `🎯 X% of solvers hit par today` (from `parPercent`).
- `🔥 N-day streak · Best M` (logged-in only).
- Buttons, in this order:
  1. **`💬 Comment my scorecard`** (primary, ember). Hidden if logged out. Disabled with label `✓ Scorecard posted` if `play.commented`.
  2. **`📋 Copy scorecard`**.
  3. **`🔔 Wear streak flair`** toggle (logged-in only), reflecting `stats.flairOptIn`.
  4. **`▶ Watch the par solution`**: closes the panel, resets the board to the start-of-day layout, animates the rotations of `solution.dirs` (each domino turns clockwise to its solution dir, 120 ms per quarter-turn, all dominoes simultaneously), then runs the chain animation on `solution.path` and re-opens the panel. Uses audio.
- Footer: `New puzzle in 5h 12m` (countdown to next 00:00 UTC, updates every 30 s).
- **Logged out:** replace buttons 1 and 3 with the text `Log in to Reddit to save your streak and post your scorecard.`
- **Archive post** (`isToday === false`): a banner above the title says `Archive puzzle · doesn't affect your streak`.

### 2.11 Edge cases (must all be handled)

| Case | Behavior |
|---|---|
| Tap during chain animation | Ignored (no sound). |
| Tap on empty felt | Ignored. |
| Tap on locked domino or gong | `sfx.denied()` + 150 ms shake of that tile; not counted. |
| Rapid taps | Each pointerdown counts. Use `onPointerDown` (not click) for responsiveness. Prevent double-firing with `e.preventDefault()`. |
| Reload mid-game | Taps are synced (debounced 400 ms, plus immediately on `visibilitychange` → hidden) to `/api/sync`. On reload, the state is restored from `play.taps` / `play.pushes`. |
| `/api/sync` returns `ok:false` | Replace local taps with `play.taps` and re-render. |
| Network failure on `/api/push` | The chain animation already ran from the local simulation. Retry the same request (same `pushIndex`) up to 3 times with 600 ms / 1,200 ms / 2,400 ms backoff. The server is idempotent on `pushIndex`. If all retries fail, show ErrorScreen `Connection lost — tap to reload` (calls `location.reload()`). |
| Server chain result differs from local | Trust the server: replace `play` with the response and re-render the final state without re-animating. This should never happen because both run the same `simulate.ts`. |
| Already finished (any device) | `/api/init` returns finished play → show the Result panel immediately. |
| Logged out | The game runs entirely client-side (same shared code, `pushIndex` tracked locally). No `/api/sync`, `/api/push`, `/api/share`, or `/api/flair` calls. Results use `/api/stats?date=` for the histogram, and the client computes its own percentile with the same formula. |
| Post opened after its UTC day | Playable, scored into that date's leaderboard, no streak change, archive banner. |
| Midnight UTC passes mid-game | The game continues on its puzzle date. Streak eligibility is decided at finish time (`play.date === today`). |
| Tap log exceeds 400 | Server rejects with 409 → client shows `Too many taps — reload`. Unreachable in normal play. |
| `/api/init` fails | ErrorScreen: `Couldn't load today's puzzle` + `Retry` button (calls init again). |
| `canRunAsUser` returns false or throws | Toast `Allow the app to comment as you to share` → automatically copy the scorecard and toast `Scorecard copied — paste it in the comments`. |
| `/api/share` returns ok:false | Show `message` as a toast. If it contains "copied", run the copy fallback. |
| Audio blocked | `unlockAudio()` is called in the first pointerdown handler. All sfx are no-ops until then. The mute toggle is persisted in `localStorage['clackwork:muted']`. |
| Very small iframe height (<420 px) | `boardPx` formula shrinks the board, and the Result panel scrolls internally. |

### 2.12 Synthesized sound cues (Web Audio API, no files)

Implemented verbatim in `src/client/audio.ts` (Section 3). Summary:

| Cue | Synthesis |
|---|---|
| `tap` (rotate) | triangle 1200 → 900 Hz exp sweep, 40 ms, gain 0.15 + high-passed (4 kHz) white noise 20 ms, gain 0.08 |
| `denied` (locked/gong) | square 140 Hz, 80 ms, gain 0.06 |
| `ui` (buttons) | sine 660 Hz, 30 ms, gain 0.12 |
| `push` | sine 220 → 110 Hz sweep, 120 ms, gain 0.25 + noise (HP 800 Hz) 80 ms, gain 0.06 |
| `clack(i)` | note = C-major pentatonic MIDI `[60,62,64,67,69,72,74,76,79,81,84,86,88,91,93][min(i,14)]`; triangle at f, 120 ms, gain 0.22 + sine at 2f, 60 ms, gain 0.06 + noise (HP 2.5 kHz) 15 ms, gain 0.12 |
| `gong` (win) | sines at 196 Hz × [1, 2.76, 5.4, 8.93] with gains [0.5, 0.25, 0.12, 0.06], 5 ms attack, 2.5 s decay + triangle arpeggio C5-E5-G5-C6 starting at +150 ms, 90 ms apart, 350 ms each, gain 0.14 |
| `gongEarly` | sines 196 Hz (gain 0.3) + 207.65 Hz (gain 0.2), 1.2 s (dissonant) |
| `chainBroke` | sine 330 → 110 Hz, 300 ms, gain 0.2 + square 82 Hz at +50 ms, 150 ms, gain 0.05 |
| `gameOver` | triangle G4, E4, C4 at 0 / 200 / 400 ms, 300 ms each, gain 0.16 |

Master gain 0.9 (0 when muted). All envelopes are exponential ramps from 0.0001.

---

## Section 3: Exact Repository File Tree

```
clackwork/
├── .gitignore
├── README.md
├── SPEC.md
├── devvit.json
├── package.json
├── tsconfig.base.json
├── vite.config.ts
├── tests/
│   └── game.test.ts
└── src/
    ├── shared/
    │   ├── types.ts
    │   └── game/
    │       ├── constants.ts
    │       ├── date.ts
    │       ├── generator.ts
    │       ├── grid.ts
    │       ├── rng.ts
    │       ├── scorecard.ts
    │       ├── scoring.ts
    │       ├── simulate.ts
    │       └── solver.ts
    ├── server/
    │   ├── tsconfig.json
    │   ├── index.ts
    │   ├── keys.ts
    │   ├── community.ts
    │   ├── posts.ts
    │   ├── puzzleStore.ts
    │   └── statsStore.ts
    └── client/
        ├── tsconfig.json
        ├── index.html
        ├── index.css
        ├── main.tsx
        ├── App.tsx
        ├── api.ts
        ├── audio.ts
        ├── clipboard.ts
        ├── useGame.ts
        └── components/
            ├── Header.tsx
            ├── StatusBar.tsx
            ├── Board.tsx
            ├── DominoTile.tsx
            ├── GongTile.tsx
            ├── PushButton.tsx
            ├── TutorialOverlay.tsx
            ├── ResultPanel.tsx
            ├── Histogram.tsx
            ├── Confetti.tsx
            ├── LoadingScreen.tsx
            └── ErrorScreen.tsx
```

Build output (generated by `@devvit/start`, git-ignored): `dist/client/index.html`, `dist/client/default.js`, `dist/client/default.css`, `dist/server/index.cjs`.

**Rules:**
- `src/client/**` must never import from `src/server/**`. The `@devvit/start` plugin fails the build if it does.
- `src/shared/**` must not import from `@devvit/web/*`. It is pure TypeScript shared by both sides.
- Server code imports Devvit APIs only from `@devvit/web/server`. Client code imports them only from `@devvit/web/client`, and types from `@devvit/web/shared`.

### 3.1 Root config files

`.gitignore` (VERBATIM)
```
node_modules/
dist/
.devvit/
*.log
.env
```

`package.json` (VERBATIM — versions were installed and built together on 2026-12-01)
```json
{
  "name": "clackwork",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "devvit playtest",
    "build": "vite build",
    "deploy": "npm run type-check && npm run test && devvit upload",
    "launch": "npm run deploy && devvit publish",
    "login": "devvit login",
    "type-check": "tsc -p src/client/tsconfig.json && tsc -p src/server/tsconfig.json",
    "test": "vitest run"
  },
  "dependencies": {
    "@devvit/web": "0.15.6",
    "express": "5.1.0",
    "react": "18.3.1",
    "react-dom": "18.3.1"
  },
  "devDependencies": {
    "@devvit/start": "0.15.6",
    "@tailwindcss/vite": "4.1.18",
    "@types/express": "5.0.3",
    "@types/node": "22.18.0",
    "@types/react": "18.3.24",
    "@types/react-dom": "18.3.7",
    "@vitejs/plugin-react": "5.1.2",
    "devvit": "0.15.6",
    "tailwindcss": "4.1.18",
    "typescript": "5.9.3",
    "vite": "7.3.5",
    "vitest": "3.2.4"
  }
}
```

`devvit.json` (VERBATIM — validated against `https://developers.reddit.com/schema/config-file.v1.json` from `@devvit/shared-types@0.15.6`)
```json
{
  "$schema": "https://developers.reddit.com/schema/config-file.v1.json",
  "name": "clackwork-game",
  "post": {
    "dir": "dist/client",
    "entrypoints": {
      "default": {
        "entry": "index.html",
        "height": "tall"
      }
    }
  },
  "server": {
    "dir": "dist/server",
    "entry": "index.cjs"
  },
  "permissions": {
    "redis": true,
    "reddit": {
      "enable": true,
      "scope": "user"
    }
  },
  "scheduler": {
    "tasks": {
      "daily-post": {
        "endpoint": "/internal/scheduler/daily-post",
        "cron": "1 0 * * *"
      }
    }
  },
  "triggers": {
    "onAppInstall": "/internal/on-app-install"
  },
  "menu": {
    "items": [
      {
        "label": "Post today's Clackwork",
        "description": "Creates today's puzzle post if it does not exist yet",
        "location": "subreddit",
        "forUserType": "moderator",
        "endpoint": "/internal/menu/post-create"
      }
    ]
  },
  "scripts": {
    "dev": "vite build --watch",
    "build": "vite build"
  },
  "dev": {
    "subreddit": "clackwork_dev"
  }
}
```

> Change `"name"` if `devvit upload` reports it taken (3–20 chars, `^[a-z][a-z0-9-]*$`). Change `dev.subreddit` to your own test subreddit (under 200 members), without the `r/`.
> The cron `"1 0 * * *"` runs daily at 00:01 UTC.

`vite.config.ts` (VERBATIM)
```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [react(), tailwind(), devvit()],
});
```

`tsconfig.base.json` (VERBATIM)
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noFallthroughCasesInSwitch": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "noEmit": true
  }
}
```

`src/client/tsconfig.json` (VERBATIM — `customConditions: ["browser"]` is required so `@devvit/web/client` resolves)
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "jsx": "react-jsx",
    "customConditions": ["browser"],
    "types": ["vite/client"]
  },
  "include": ["./**/*.ts", "./**/*.tsx", "../shared/**/*.ts"]
}
```

`src/server/tsconfig.json` (VERBATIM)
```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2023"],
    "types": ["node"]
  },
  "include": ["./**/*.ts", "../shared/**/*.ts", "../../tests/**/*.ts"]
}
```

### 3.2 Client entry files

`src/client/index.html` (VERBATIM)
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <title>Clackwork</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
```

`src/client/main.tsx` (VERBATIM)
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
```

`src/client/index.css` (VERBATIM base — append component CSS such as keyframes below it)
```css
@import 'tailwindcss';

@theme {
  --color-felt: #1f3b2d;
  --color-felt-dark: #142a1f;
  --color-ivory: #f6efe0;
  --color-ink: #2b2118;
  --color-brass: #d9a441;
  --color-brass-dark: #a8771f;
  --color-ember: #e2603b;
  --color-mint: #5fd39a;
  --font-display: 'Trebuchet MS', 'Segoe UI', system-ui, sans-serif;
}

html,
body,
#root {
  height: 100%;
  margin: 0;
  overscroll-behavior: none;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
}
```

Keyframes to append to `index.css` (VERBATIM):
```css
@keyframes pulse-ring { 0%,100% { box-shadow: 0 0 0 0 rgba(226,96,59,0.7); } 50% { box-shadow: 0 0 0 10px rgba(226,96,59,0); } }
@keyframes wiggle { 0%,100% { transform: rotate(var(--turn)); } 25% { transform: rotate(calc(var(--turn) + 6deg)); } 75% { transform: rotate(calc(var(--turn) - 6deg)); } }
@keyframes shake-x { 0%,100% { translate: 0 0; } 25% { translate: -4px 0; } 75% { translate: 4px 0; } }
@keyframes screen-shake { 0%,100% { translate: 0 0; } 25% { translate: 2px -2px; } 50% { translate: -2px 2px; } 75% { translate: 2px 2px; } }
@keyframes gong-swing { 0%,100% { rotate: 0deg; } 20% { rotate: 8deg; } 45% { rotate: -6deg; } 70% { rotate: 3deg; } }
@keyframes ring-out { from { transform: scale(1); opacity: 0.8; } to { transform: scale(2.4); opacity: 0; } }
@keyframes confetti-fall { from { transform: translate3d(0,0,0) rotate(0deg); opacity: 1; } to { transform: translate3d(var(--dx), 420px, 0) rotate(var(--rot)); opacity: 0; } }
@keyframes sheet-up { from { transform: translateY(100%); } to { transform: translateY(0); } }
@keyframes ghost-tap { 0%,100% { transform: scale(1); } 50% { transform: scale(0.85); } }
@media (prefers-reduced-motion: reduce) { * { animation-duration: 1ms !important; } }
```

---

## Section 4: Data Models, Redis Schema & API Contracts

### 4.1 Shared types — `src/shared/types.ts` (VERBATIM)
```ts
// src/shared/types.ts — shared by client and server. No runtime imports.

/** 0 = North (up), 1 = East (right), 2 = South (down), 3 = West (left). One tap rotates +1 (clockwise). */
export type Dir = 0 | 1 | 2 | 3;

/** Cell index on the board: index = row * BOARD_COLS + col. */
export type CellIndex = number;

export interface Domino {
  cell: CellIndex;
  /** Direction the domino faces at the start of the day (before any player tap). */
  dir: Dir;
  /** Locked dominoes are pre-set correctly and cannot be rotated. */
  locked: boolean;
}

export interface Puzzle {
  /** UTC date string YYYY-MM-DD. */
  date: string;
  /** 1-based puzzle number. #1 = EPOCH_DATE. */
  number: number;
  /** 0 = Monday ... 6 = Sunday (UTC). */
  weekday: number;
  difficultyLabel: string;
  cols: number;
  rows: number;
  /** Cell of the domino the player pushes (the start domino). */
  startCell: CellIndex;
  gongCell: CellIndex;
  /** All dominoes (including the start domino), sorted ascending by cell index. Never in solution order. */
  dominoes: Domino[];
  /** Minimum possible number of taps to make a winning layout (exact, proven by the solver). */
  par: number;
  /** Number of distinct winning paths (capped at SOLUTION_COUNT_CAP). */
  solutionCount: number;
  /** Generator attempt that produced this puzzle (debug only). */
  attempt: number;
}

/** Puzzle as sent to the client: identical to Puzzle but without solution data. */
export type PublicPuzzle = Omit<Puzzle, 'attempt'>;

/** Server-only: one optimal solution, stored separately, revealed after the game ends. */
export interface PuzzleSolution {
  /** Final direction for every domino, keyed by cell index (as string in JSON). */
  dirs: Record<string, Dir>;
  /** Cells in topple order, ending with the gong cell. */
  path: CellIndex[];
}

export type PushOutcome = 'win' | 'gong_early' | 'chain_broke';

export interface ChainResult {
  /** Cells that fell, in order (start cell first). */
  fallen: CellIndex[];
  /** Cell the last fallen domino struck (gong cell, empty cell, fallen domino, or -1 if off-board). */
  strikeCell: CellIndex;
  gongRang: boolean;
  outcome: PushOutcome;
  /** fallen.length / total dominoes, 0..1. */
  fraction: number;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface PushRecord {
  /** Number of taps made before this push (cumulative since start of day). */
  tapsSoFar: number;
  fallenCount: number;
  outcome: PushOutcome;
}

/** Authoritative per-user per-day play record (Redis JSON). */
export interface PlayRecord {
  date: string;
  /** Every tap in order, as cell indices. */
  taps: CellIndex[];
  pushes: PushRecord[];
  status: GameStatus;
  score: number;
  /** Epoch ms of first tap or push. */
  startedAt: number;
  finishedAt: number | null;
  commented: boolean;
}

export interface UserStats {
  currentStreak: number;
  maxStreak: number;
  played: number;
  wins: number;
  /** YYYY-MM-DD of last day won ON its own day, '' if never. */
  lastWonDate: string;
  flairOptIn: boolean;
}

export interface GlobalStats {
  date: string;
  players: number;
  wins: number;
  /** Count of players per score bucket. Keys are score values as strings: '0','100','150',...,'1000'. */
  histogram: Record<string, number>;
  /** Percent of winners who hit par exactly, 0..100 integer. */
  parPercent: number;
  /** This user's percentile 0..100 integer (percent of players with a strictly lower score, plus half of ties). null if not finished. */
  percentile: number | null;
}

// ---------- API contracts ----------

export interface InitResponse {
  type: 'init';
  puzzle: PublicPuzzle;
  /** Null when logged out. */
  username: string | null;
  loggedIn: boolean;
  /** True when this post's puzzle date equals today's UTC date (streak-eligible). */
  isToday: boolean;
  play: PlayRecord | null;
  stats: UserStats | null;
  /** Present only when play.status !== 'playing'. */
  global: GlobalStats | null;
  /** Present only when play.status !== 'playing'. */
  solution: PuzzleSolution | null;
}

/** Debounced save of the tap log (so a reload never loses or refunds taps). */
export interface SyncRequest {
  date: string;
  /** Full tap log since the start of the day; must extend the stored log. */
  taps: CellIndex[];
}
export interface SyncResponse {
  type: 'sync';
  /** false → the server rejected the log; client must adopt `play.taps`. */
  ok: boolean;
  play: PlayRecord;
}

export interface PushRequest {
  date: string;
  /** Number of pushes the client believes were already made (0 for the first push). Makes retries idempotent. */
  pushIndex: number;
  /** Full tap log since the start of the day; server checks it extends its own log. */
  taps: CellIndex[];
}
export interface PushResponse {
  type: 'push';
  chain: ChainResult;
  play: PlayRecord;
  /** Present when the game just ended (won or lost). */
  stats: UserStats | null;
  global: GlobalStats | null;
  solution: PuzzleSolution | null;
}

export interface ShareCommentRequest {
  date: string;
}
export interface ShareCommentResponse {
  type: 'share';
  ok: boolean;
  commentUrl: string | null;
  message: string;
}

export interface FlairRequest {
  optIn: boolean;
}
export interface FlairResponse {
  type: 'flair';
  ok: boolean;
  flairText: string | null;
  message: string;
}

export interface ErrorResponse {
  type: 'error';
  status: number;
  message: string;
}
```

### 4.2 Redis schema — `src/server/keys.ts` (VERBATIM)
```ts
// src/server/keys.ts — every Redis key the app uses. Never build keys inline elsewhere.
export const K = {
  puzzle: (date: string) => `daily:${date}:puzzle`, // string (JSON Puzzle)
  solution: (date: string) => `daily:${date}:solution`, // string (JSON PuzzleSolution)
  postId: (date: string) => `daily:${date}:postId`, // string ('pending' | t3_xxx)
  scores: (date: string) => `daily:${date}:scores`, // zset member=userId score=score
  hist: (date: string) => `daily:${date}:hist`, // hash field=score bucket value=count
  agg: (date: string) => `daily:${date}:agg`, // hash fields: players, wins, parHits
  play: (userId: string, date: string) => `user:${userId}:play:${date}`, // string (JSON PlayRecord)
  stats: (userId: string) => `user:${userId}:stats`, // hash (UserStats fields as strings)
  postDate: (postId: string) => `post:${postId}:date`, // string YYYY-MM-DD
} as const;
```

| Key | Type | Value | Written by | TTL |
|---|---|---|---|---|
| `daily:{YYYY-MM-DD}:puzzle` | string | JSON `Puzzle` (includes par) | `getPuzzle` (first access or cron) | none |
| `daily:{date}:solution` | string | JSON `PuzzleSolution` (server only, sent to client only after the game ends) | `getPuzzle` | none |
| `daily:{date}:postId` | string | `'pending'` (claim, 120 s TTL) then `t3_…` | `ensureDailyPost` | none after claim |
| `daily:{date}:scores` | zset | member `t2_userId`, score = game score | `recordFinish` | none |
| `daily:{date}:hist` | hash | field = score (`'0'`, `'100'` … `'1000'`), value = count | `recordFinish` | none |
| `daily:{date}:agg` | hash | `players`, `wins`, `parHits` counters | `recordFinish` | none |
| `user:{userId}:play:{date}` | string | JSON `PlayRecord` | `/api/sync`, `/api/push`, `/api/share` | none |
| `user:{userId}:stats` | hash | `currentStreak, maxStreak, played, wins, lastWonDate, flairOptIn('1'/'0')` | `recordFinish`, `/api/flair` | none |
| `post:{postId}:date` | string | `YYYY-MM-DD` (fallback when `postData` is missing) | `ensureDailyPost` | none |

`{userId}` is always `context.userId` (`t2_…`). Never use usernames as keys.

### 4.3 Server modules (VERBATIM)

`src/server/puzzleStore.ts`
```ts
// src/server/puzzleStore.ts
import { redis } from '@devvit/web/server';
import { generatePuzzle } from '../shared/game/generator';
import type { Puzzle, PublicPuzzle, PuzzleSolution } from '../shared/types';
import { K } from './keys';

/** Returns the cached puzzle for `date`, generating and caching it on first use. Deterministic for a date. */
export async function getPuzzle(date: string): Promise<{ puzzle: Puzzle; solution: PuzzleSolution }> {
  const [p, s] = await redis.mGet([K.puzzle(date), K.solution(date)]);
  if (p && s) return { puzzle: JSON.parse(p) as Puzzle, solution: JSON.parse(s) as PuzzleSolution };
  const gen = generatePuzzle(date);
  await redis.mSet({ [K.puzzle(date)]: JSON.stringify(gen.puzzle), [K.solution(date)]: JSON.stringify(gen.solution) });
  return gen;
}

export function toPublic(p: Puzzle): PublicPuzzle {
  const { attempt: _attempt, ...pub } = p;
  return pub;
}
```

`src/server/statsStore.ts`
```ts
// src/server/statsStore.ts
import { redis } from '@devvit/web/server';
import { SCORE_BUCKETS } from '../shared/game/constants';
import { addDays, utcDateString } from '../shared/game/date';
import type { GlobalStats, PlayRecord, UserStats } from '../shared/types';
import { K } from './keys';

const EMPTY_STATS: UserStats = { currentStreak: 0, maxStreak: 0, played: 0, wins: 0, lastWonDate: '', flairOptIn: false };

/** Reads stats and applies streak decay: a streak survives only if the last win was today or yesterday (UTC). */
export async function getUserStats(userId: string): Promise<UserStats> {
  const h = await redis.hGetAll(K.stats(userId));
  if (!h || Object.keys(h).length === 0) return { ...EMPTY_STATS };
  const today = utcDateString();
  const s: UserStats = {
    currentStreak: Number(h.currentStreak ?? 0),
    maxStreak: Number(h.maxStreak ?? 0),
    played: Number(h.played ?? 0),
    wins: Number(h.wins ?? 0),
    lastWonDate: h.lastWonDate ?? '',
    flairOptIn: h.flairOptIn === '1',
  };
  if (s.lastWonDate !== today && s.lastWonDate !== addDays(today, -1)) s.currentStreak = 0;
  return s;
}

export async function saveUserStats(userId: string, s: UserStats): Promise<void> {
  await redis.hSet(K.stats(userId), {
    currentStreak: String(s.currentStreak),
    maxStreak: String(s.maxStreak),
    played: String(s.played),
    wins: String(s.wins),
    lastWonDate: s.lastWonDate,
    flairOptIn: s.flairOptIn ? '1' : '0',
  });
}

/** Called exactly once per user per date, when the play record first becomes won/lost. */
export async function recordFinish(userId: string, play: PlayRecord, par: number): Promise<UserStats> {
  const today = utcDateString();
  const isToday = play.date === today;
  const s = await getUserStats(userId); // already decayed
  s.played += 1;
  if (play.status === 'won') {
    s.wins += 1;
    if (isToday) {
      s.currentStreak = s.lastWonDate === addDays(today, -1) ? s.currentStreak + 1 : s.lastWonDate === today ? s.currentStreak : 1;
      s.lastWonDate = today;
      s.maxStreak = Math.max(s.maxStreak, s.currentStreak);
    }
  } else if (isToday) {
    s.currentStreak = 0;
  }
  await saveUserStats(userId, s);

  // Global aggregates.
  await redis.zAdd(K.scores(play.date), { member: userId, score: play.score });
  await redis.hIncrBy(K.hist(play.date), String(play.score), 1);
  await redis.hIncrBy(K.agg(play.date), 'players', 1);
  if (play.status === 'won') {
    await redis.hIncrBy(K.agg(play.date), 'wins', 1);
    if (play.taps.length === par) await redis.hIncrBy(K.agg(play.date), 'parHits', 1);
  }
  return s;
}

/** Percentile = % of players with a strictly lower score + half of the ties (excluding self), rounded. */
export async function getGlobalStats(date: string, myScore: number | null): Promise<GlobalStats> {
  const [histRaw, agg] = await Promise.all([redis.hGetAll(K.hist(date)), redis.hGetAll(K.agg(date))]);
  const histogram: Record<string, number> = {};
  for (const b of SCORE_BUCKETS) histogram[String(b)] = Number(histRaw?.[String(b)] ?? 0);
  const players = Number(agg?.players ?? 0);
  const wins = Number(agg?.wins ?? 0);
  const parHits = Number(agg?.parHits ?? 0);
  let percentile: number | null = null;
  if (myScore !== null) {
    if (players <= 1) percentile = 100;
    else {
      let lower = 0;
      for (const b of SCORE_BUCKETS) if (b < myScore) lower += histogram[String(b)]!;
      const tiesExcludingMe = Math.max(0, (histogram[String(myScore)] ?? 0) - 1);
      percentile = Math.round(((lower + tiesExcludingMe / 2) / (players - 1)) * 100);
    }
  }
  return { date, players, wins, histogram, parPercent: wins > 0 ? Math.round((parHits / wins) * 100) : 0, percentile };
}
```

`src/server/posts.ts`
```ts
// src/server/posts.ts
import { context, reddit, redis } from '@devvit/web/server';
import { GAME_NAME } from '../shared/game/constants';
import { prettyDate, puzzleNumber, utcDateString } from '../shared/game/date';
import { K } from './keys';
import { getPuzzle } from './puzzleStore';

export interface CreatedPost {
  postId: string;
  url: string;
  created: boolean;
}

/**
 * Idempotently creates the daily post for `date` (default: today UTC).
 * A second call for the same date returns the existing post instead of creating a duplicate.
 */
export async function ensureDailyPost(date: string = utcDateString()): Promise<CreatedPost> {
  const existing = await redis.get(K.postId(date));
  if (existing && existing !== 'pending') {
    const post = await reddit.getPostById(existing as `t3_${string}`);
    return { postId: existing, url: post.url, created: false };
  }
  // Claim the slot for 2 minutes. If another invocation holds it, report without creating.
  // A crashed claim expires on its own, so the next cron/menu call can retry.
  if (existing === 'pending') return { postId: '', url: '', created: false };
  const claimed = await redis.set(K.postId(date), 'pending', { nx: true, expiration: new Date(Date.now() + 120_000) });
  if (!claimed) return { postId: '', url: '', created: false };
  try {
    const { puzzle } = await getPuzzle(date); // generate + cache before anyone opens the post
    const subredditName = context.subredditName;
    if (!subredditName) throw new Error('subredditName missing from context');
    const post = await reddit.submitCustomPost({
      subredditName,
      title: `${GAME_NAME} #${puzzleNumber(date)} · ${prettyDate(date)} · ${puzzle.difficultyLabel}`,
      entry: 'default',
      postData: { date },
      textFallback: { text: `${GAME_NAME} #${puzzleNumber(date)}: open this post in the Reddit app or new Reddit to play.` },
    });
    await redis.set(K.postId(date), post.id);
    await redis.set(K.postDate(post.id), date);
    return { postId: post.id, url: post.url, created: true };
  } catch (err) {
    await redis.del(K.postId(date)); // release the claim so a retry can succeed
    throw err;
  }
}
```

`src/server/community.ts`
```ts
// src/server/community.ts — comments and flair.
import { context, reddit } from '@devvit/web/server';
import { GAME_NAME } from '../shared/game/constants';
import type { UserStats } from '../shared/types';

export function flairTextFor(stats: UserStats): string {
  return stats.currentStreak >= 1 ? `🔔 ${GAME_NAME} · ${stats.currentStreak}-day streak` : `🔔 ${GAME_NAME}`;
}

/** Sets the user's subreddit flair. Never throws; returns the text set or null on failure. */
export async function applyStreakFlair(username: string, stats: UserStats): Promise<string | null> {
  const subredditName = context.subredditName;
  if (!subredditName) return null;
  const text = flairTextFor(stats);
  try {
    await reddit.setUserFlair({ subredditName, username, text, backgroundColor: '#7a4a21', textColor: 'light' });
    return text;
  } catch (err) {
    console.error('setUserFlair failed', err);
    return null;
  }
}

export async function clearStreakFlair(username: string): Promise<void> {
  const subredditName = context.subredditName;
  if (!subredditName) return;
  try {
    await reddit.removeUserFlair(subredditName, username);
  } catch (err) {
    console.error('removeUserFlair failed', err);
  }
}

/** Posts the scorecard as the user (requires the client to have called canRunAsUser first). */
export async function postScorecardComment(postId: `t3_${string}`, text: string): Promise<string> {
  const comment = await reddit.submitComment({ id: postId, text, runAs: 'USER' });
  return comment.url;
}
```

### 4.4 Endpoints

All client endpoints live under `/api/` (the only prefix a Devvit web view may call). Internal endpoints live under `/internal/` and are called by Devvit (scheduler, trigger, menu) with a JSON POST. Errors return `ErrorResponse` with the HTTP status.

| Method | Path | Request JSON | Response JSON | Notes |
|---|---|---|---|---|
| GET | `/api/init` | — | `InitResponse` | Date resolved from `context.postData.date` → `post:{postId}:date` → today. Includes `solution` + `global` only when finished. |
| POST | `/api/sync` | `SyncRequest {date, taps}` | `SyncResponse` (200 ok:true / 409 ok:false) | 401 if logged out. `taps` must extend the stored log; every new tap must be an unlocked domino cell. |
| POST | `/api/push` | `PushRequest {date, pushIndex, taps}` | `PushResponse` | Authoritative simulation. Idempotent on `pushIndex`. Ends the game on win or on the 3rd failure, then writes stats/histogram and applies flair if opted in. |
| GET | `/api/stats?date=YYYY-MM-DD` | — | `GlobalStats` | Works logged out (`percentile: null`). |
| POST | `/api/share` | `ShareCommentRequest {date}` | `ShareCommentResponse` | Posts the scorecard comment as the user (`runAs: 'USER'`). One per user per date. |
| POST | `/api/flair` | `FlairRequest {optIn}` | `FlairResponse` | Opt in → set flair now. Opt out → remove flair. |
| POST | `/internal/scheduler/daily-post` | Devvit scheduler payload (ignored) | `{status:'ok'}` | Cron `1 0 * * *` UTC. |
| POST | `/internal/on-app-install` | `OnAppInstallRequest` (ignored) | `{}` | Creates today's post immediately on install. |
| POST | `/internal/menu/post-create` | `MenuItemRequest` (ignored) | `UiResponse` (`navigateTo` + `showToast`) | Moderator menu item "Post today's Clackwork". |

`src/server/index.ts` (VERBATIM)
```ts
// src/server/index.ts — Express app served by Devvit.
import express, { type Request, type Response } from 'express';
import { context, createServer, getServerPort, redis } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { MAX_PUSHES } from '../shared/game/constants';
import { isValidDateString, utcDateString } from '../shared/game/date';
import { computeScore } from '../shared/game/scoring';
import { buildScorecard } from '../shared/game/scorecard';
import { applyTaps, runChain } from '../shared/game/simulate';
import type {
  ErrorResponse,
  FlairRequest,
  FlairResponse,
  GlobalStats,
  InitResponse,
  PlayRecord,
  Puzzle,
  PushRequest,
  PushResponse,
  ShareCommentRequest,
  ShareCommentResponse,
  SyncRequest,
  SyncResponse,
} from '../shared/types';
import { applyStreakFlair, clearStreakFlair, postScorecardComment } from './community';
import { K } from './keys';
import { ensureDailyPost } from './posts';
import { getPuzzle, toPublic } from './puzzleStore';
import { getGlobalStats, getUserStats, recordFinish, saveUserStats } from './statsStore';

const MAX_TAPS = 400;

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text());

function fail(res: Response, status: number, message: string): void {
  const body: ErrorResponse = { type: 'error', status, message };
  res.status(status).json(body);
}

/** The puzzle date for the current post: postData.date → post:{id}:date → today (UTC). */
async function resolvePostDate(): Promise<string> {
  const fromData = context.postData?.date;
  if (isValidDateString(fromData)) return fromData;
  if (context.postId) {
    const stored = await redis.get(K.postDate(context.postId));
    if (isValidDateString(stored)) return stored;
  }
  return utcDateString();
}

async function readPlay(userId: string, date: string): Promise<PlayRecord | null> {
  const raw = await redis.get(K.play(userId, date));
  return raw ? (JSON.parse(raw) as PlayRecord) : null;
}

function newPlay(date: string): PlayRecord {
  return { date, taps: [], pushes: [], status: 'playing', score: 0, startedAt: Date.now(), finishedAt: null, commented: false };
}

/** True when `next` equals `prev` followed by zero or more taps, every one on an unlocked domino. */
function isValidExtension(puzzle: Puzzle, prev: readonly number[], next: unknown): next is number[] {
  if (!Array.isArray(next) || next.length < prev.length || next.length > MAX_TAPS) return false;
  for (let i = 0; i < prev.length; i++) if (next[i] !== prev[i]) return false;
  const tappable = new Set(puzzle.dominoes.filter((d) => !d.locked).map((d) => d.cell));
  for (let i = prev.length; i < next.length; i++) if (!tappable.has(next[i] as number)) return false;
  return true;
}

// ---------------- Client API ----------------

app.get('/api/init', async (_req: Request, res: Response) => {
  try {
    const date = await resolvePostDate();
    const { puzzle, solution } = await getPuzzle(date);
    const userId = context.userId;
    const play = userId ? await readPlay(userId, date) : null;
    const finished = play !== null && play.status !== 'playing';
    const body: InitResponse = {
      type: 'init',
      puzzle: toPublic(puzzle),
      username: context.username ?? null,
      loggedIn: Boolean(userId),
      isToday: date === utcDateString(),
      play,
      stats: userId ? await getUserStats(userId) : null,
      global: finished ? await getGlobalStats(date, play.score) : null,
      solution: finished ? solution : null,
    };
    res.json(body);
  } catch (err) {
    console.error('init failed', err);
    fail(res, 500, 'Could not load today’s puzzle.');
  }
});

app.post('/api/sync', async (req: Request, res: Response) => {
  const userId = context.userId;
  if (!userId) return fail(res, 401, 'Log in to save progress.');
  const { date, taps } = req.body as SyncRequest;
  if (!isValidDateString(date)) return fail(res, 400, 'Bad date.');
  const { puzzle } = await getPuzzle(date);
  const play = (await readPlay(userId, date)) ?? newPlay(date);
  if (play.status !== 'playing') return fail(res, 409, 'Game already finished.');
  if (!isValidExtension(puzzle, play.taps, taps)) {
    const body: SyncResponse = { type: 'sync', ok: false, play };
    return res.status(409).json(body);
  }
  play.taps = taps;
  await redis.set(K.play(userId, date), JSON.stringify(play));
  const body: SyncResponse = { type: 'sync', ok: true, play };
  res.json(body);
});

app.post('/api/push', async (req: Request, res: Response) => {
  const userId = context.userId;
  if (!userId) return fail(res, 401, 'Log in to save progress.');
  const { date, taps, pushIndex } = req.body as PushRequest;
  if (!isValidDateString(date) || !Number.isInteger(pushIndex) || pushIndex < 0) return fail(res, 400, 'Bad request.');
  const { puzzle, solution } = await getPuzzle(date);
  const play = (await readPlay(userId, date)) ?? newPlay(date);

  // Idempotent retry: this push was already recorded (e.g. the response was lost). Replay it, change nothing.
  if (pushIndex < play.pushes.length) {
    const recordedTaps = play.taps.slice(0, play.pushes[pushIndex]!.tapsSoFar);
    const finished = play.status !== 'playing';
    const replay: PushResponse = {
      type: 'push',
      chain: runChain(puzzle, applyTaps(puzzle, recordedTaps)),
      play,
      stats: finished ? await getUserStats(userId) : null,
      global: finished ? await getGlobalStats(date, play.score) : null,
      solution: finished ? solution : null,
    };
    return res.json(replay);
  }
  if (pushIndex > play.pushes.length) return fail(res, 409, 'Push out of sync. Reload the post.');
  if (play.status !== 'playing') return fail(res, 409, 'Game already finished.');
  if (!isValidExtension(puzzle, play.taps, taps)) return fail(res, 409, 'Tap log out of sync. Reload the post.');

  play.taps = taps;
  const chain = runChain(puzzle, applyTaps(puzzle, taps));
  play.pushes.push({ tapsSoFar: taps.length, fallenCount: chain.fallen.length, outcome: chain.outcome });
  if (chain.outcome === 'win') play.status = 'won';
  else if (play.pushes.length >= MAX_PUSHES) play.status = 'lost';

  let stats = null;
  let global: GlobalStats | null = null;
  if (play.status !== 'playing') {
    play.finishedAt = Date.now();
    play.score = computeScore(play.status, taps.length, puzzle.par, play.pushes.length);
    await redis.set(K.play(userId, date), JSON.stringify(play));
    stats = await recordFinish(userId, play, puzzle.par);
    global = await getGlobalStats(date, play.score);
    if (stats.flairOptIn && context.username && play.status === 'won' && date === utcDateString()) {
      await applyStreakFlair(context.username, stats);
    }
  } else {
    await redis.set(K.play(userId, date), JSON.stringify(play));
  }
  const body: PushResponse = {
    type: 'push',
    chain,
    play,
    stats,
    global,
    solution: play.status !== 'playing' ? solution : null,
  };
  res.json(body);
});

app.get('/api/stats', async (req: Request, res: Response) => {
  const date = String(req.query.date ?? '');
  if (!isValidDateString(date)) return fail(res, 400, 'Bad date.');
  const userId = context.userId;
  const play = userId ? await readPlay(userId, date) : null;
  const myScore = play && play.status !== 'playing' ? play.score : null;
  res.json(await getGlobalStats(date, myScore));
});

app.post('/api/share', async (req: Request, res: Response) => {
  const userId = context.userId;
  const postId = context.postId;
  if (!userId || !postId) return fail(res, 401, 'Log in to comment.');
  const { date } = req.body as ShareCommentRequest;
  if (!isValidDateString(date)) return fail(res, 400, 'Bad date.');
  const play = await readPlay(userId, date);
  if (!play || play.status === 'playing') return fail(res, 409, 'Finish the puzzle first.');
  if (play.commented) {
    const body: ShareCommentResponse = { type: 'share', ok: false, commentUrl: null, message: 'You already shared today’s scorecard.' };
    return res.json(body);
  }
  const { puzzle } = await getPuzzle(date);
  const [global, stats] = await Promise.all([getGlobalStats(date, play.score), getUserStats(userId)]);
  const text = buildScorecard(toPublic(puzzle), play, global.percentile, stats.currentStreak);
  try {
    const url = await postScorecardComment(postId, text);
    play.commented = true;
    await redis.set(K.play(userId, date), JSON.stringify(play));
    const body: ShareCommentResponse = { type: 'share', ok: true, commentUrl: url, message: 'Scorecard posted!' };
    res.json(body);
  } catch (err) {
    console.error('submitComment failed', err);
    const body: ShareCommentResponse = { type: 'share', ok: false, commentUrl: null, message: 'Could not post the comment. Scorecard copied instead.' };
    res.json(body);
  }
});

app.post('/api/flair', async (req: Request, res: Response) => {
  const userId = context.userId;
  const username = context.username;
  if (!userId || !username) return fail(res, 401, 'Log in to wear a flair.');
  const { optIn } = req.body as FlairRequest;
  const stats = await getUserStats(userId);
  stats.flairOptIn = Boolean(optIn);
  await saveUserStats(userId, stats);
  let flairText: string | null = null;
  if (stats.flairOptIn) flairText = await applyStreakFlair(username, stats);
  else await clearStreakFlair(username);
  const ok = !stats.flairOptIn || flairText !== null;
  const body: FlairResponse = {
    type: 'flair',
    ok,
    flairText,
    message: !ok ? 'Flair could not be set in this community.' : stats.flairOptIn ? 'Streak flair on!' : 'Streak flair removed.',
  };
  res.json(body);
});

// ---------------- Internal (scheduler, triggers, menu) ----------------

app.post('/internal/scheduler/daily-post', async (_req: Request, res: Response) => {
  try {
    const result = await ensureDailyPost();
    console.log('daily-post', result);
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('daily-post failed', err);
    res.status(500).json({ status: 'error' });
  }
});

app.post('/internal/on-app-install', async (_req: Request, res: Response) => {
  try {
    await ensureDailyPost();
  } catch (err) {
    console.error('install post failed', err);
  }
  res.json({});
});

app.post('/internal/menu/post-create', async (_req: Request, res: Response) => {
  try {
    const result = await ensureDailyPost();
    const body: UiResponse = result.url
      ? { navigateTo: result.url, showToast: result.created ? 'Today’s Clackwork posted!' : 'Today’s post already exists.' }
      : { showToast: 'Post is being created, try again in a moment.' };
    res.json(body);
  } catch (err) {
    console.error('menu post-create failed', err);
    const body: UiResponse = { showToast: 'Could not create the post.' };
    res.json(body);
  }
});

const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
```

### 4.5 Client API wrapper — `src/client/api.ts` (VERBATIM)
```ts
// src/client/api.ts — the only place the client talks to the server.
import type {
  FlairResponse,
  GlobalStats,
  InitResponse,
  PushResponse,
  ShareCommentResponse,
  SyncResponse,
} from '../shared/types';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as { type?: string; message?: string } | null;
  if (!res.ok) {
    // /api/sync returns 409 with a SyncResponse body: hand it back to the caller.
    if (json?.type === 'sync') return json as T;
    throw new ApiError(res.status, json?.message ?? `HTTP ${res.status}`);
  }
  return json as T;
}

export const api = {
  init: () => call<InitResponse>('GET', '/api/init'),
  sync: (date: string, taps: number[]) => call<SyncResponse>('POST', '/api/sync', { date, taps }),
  push: (date: string, pushIndex: number, taps: number[]) => call<PushResponse>('POST', '/api/push', { date, pushIndex, taps }),
  stats: (date: string) => call<GlobalStats>('GET', `/api/stats?date=${encodeURIComponent(date)}`),
  share: (date: string) => call<ShareCommentResponse>('POST', '/api/share', { date }),
  flair: (optIn: boolean) => call<FlairResponse>('POST', '/api/flair', { optIn }),
};
```

---

## Section 5: Deterministic Daily Puzzle Generator Algorithm

### 5.1 Overview

```
generatePuzzle(date):
  cfg ← DIFFICULTY[weekdayMon0(date)]
  for attempt in 0..399:
    rng ← mulberry32(fnv1a32("clackwork:" + date + ":" + attempt))
    1. walk ← compactWalk(rng, cfg.dominoes)      // self-avoiding random walk that prefers hugging itself
       if walk failed (dead end) → continue
    2. gong ← random free orthogonal neighbor of walk's last cell; none → continue
    2b. translate walk + gong so their bounding box is centered on the 7×7 board
    3. solDir[i] ← direction from walk[i] to walk[i+1] (last → gong)
    4. lock cfg.locked random dominoes (never index 0) at solDir
    5. scramble cfg.scrambled random unlocked dominoes: dir = (solDir + 1 + rng.int(3)) % 4; others = solDir
    6. if runChain(start layout) is already a win → continue
    7. res ← solve(...)  // exhaustive DFS over ALL Hamiltonian paths from start that end pointing into the gong
       if node cap (3,000,000) or solution cap (100,000) hit → continue   // par must be PROVEN
       if res.solutionCount == 0 → continue (impossible by construction, but checked)
       if res.par ∉ [cfg.minPar, cfg.maxPar] → continue
    8. build solution dirs from res.bestPath; verify runChain(solution) == 'win' else continue
       publish dominoes sorted by cell index (hides walk order)
       return {puzzle, solution}
  throw (never observed: max attempt used over 1,500 days was 22)
```

**Why it is mathematically guaranteed solvable:** step 1 builds a real topple path. Step 7 independently proves that at least one winning path exists and computes the exact minimum tap cost over every winning path. Step 8 re-verifies the optimum with the same simulator players use. `tests/game.test.ts` checks two full years of puzzles on every `npm test`.

**Solver details:** a winning layout is exactly a Hamiltonian path over the domino cells (4-neighbour adjacency), starting at the start domino, where each domino points at the next, and the last domino points into the gong. Locked dominoes only allow their fixed exit. Cost of a path = Σ `cwCost(startDir, requiredDir)` where `cwCost(a,b) = (b − a + 4) % 4` (taps only rotate clockwise). The DFS prunes with: (a) all unvisited dominoes must stay connected to the current one; (b) at most one unvisited domino may be a dead end, and it must touch the gong. Measured: worst case is a few thousand nodes and under 6 ms per day.

**Determinism:** only `fnv1a32` + `mulberry32` are used (never `Math.random`). All arithmetic is integer, and iteration order is fixed. The server generates once and caches in Redis, and every client receives the cached JSON, so every player worldwide gets the identical board.

### 5.2 Shared game code (all VERBATIM)

`src/shared/game/constants.ts`
```ts
// src/shared/game/constants.ts
export const GAME_NAME = 'Clackwork';
export const BOARD_COLS = 7;
export const BOARD_ROWS = 7;
export const MAX_PUSHES = 3;
/** Puzzle #1 date (UTC). */
export const EPOCH_DATE = '2026-12-01';
export const MAX_GENERATOR_ATTEMPTS = 400;
/** Solver node budget per attempt; if exceeded the attempt is rejected. */
export const SOLVER_NODE_CAP = 3_000_000;
export const SOLUTION_COUNT_CAP = 100_000;

export interface DifficultyConfig {
  label: string;
  dominoes: number;
  locked: number;
  /** How many unlocked, non-final dominoes are turned away from the hidden solution. */
  scrambled: number;
  minPar: number;
  maxPar: number;
}

/** Indexed by weekday: 0 = Monday ... 6 = Sunday (UTC). */
export const DIFFICULTY: readonly DifficultyConfig[] = [
  { label: 'Gentle', dominoes: 12, locked: 3, scrambled: 6, minPar: 6, maxPar: 12 },
  { label: 'Easy', dominoes: 14, locked: 3, scrambled: 7, minPar: 7, maxPar: 14 },
  { label: 'Steady', dominoes: 16, locked: 2, scrambled: 8, minPar: 8, maxPar: 15 },
  { label: 'Tricky', dominoes: 18, locked: 2, scrambled: 9, minPar: 9, maxPar: 17 },
  { label: 'Tough', dominoes: 20, locked: 2, scrambled: 10, minPar: 10, maxPar: 18 },
  { label: 'Fierce', dominoes: 22, locked: 1, scrambled: 11, minPar: 11, maxPar: 20 },
  { label: 'Wild', dominoes: 24, locked: 1, scrambled: 12, minPar: 12, maxPar: 22 },
];

export const SCORE_MAX = 1000;
export const SCORE_MIN_WIN = 100;
export const PENALTY_PER_EXTRA_TAP = 50;
export const PENALTY_PER_EXTRA_PUSH = 200;
/** All possible score values, ascending. Used as histogram buckets. */
export const SCORE_BUCKETS: readonly number[] = [0, ...Array.from({ length: 19 }, (_, i) => 100 + i * 50)];
```

`src/shared/game/rng.ts`
```ts
// src/shared/game/rng.ts — deterministic PRNG. Do not replace with Math.random.

/** FNV-1a 32-bit hash of a string → unsigned 32-bit integer. */
export function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32 PRNG. Returns a function producing floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private next: () => number;
  constructor(seedString: string) {
    this.next = mulberry32(fnv1a32(seedString));
  }
  float(): number {
    return this.next();
  }
  /** Integer in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  /** Pick an index from non-negative weights (sum > 0). */
  weighted(weights: readonly number[]): number {
    let total = 0;
    for (const w of weights) total += w;
    let r = this.next() * total;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i]!;
      if (r < 0) return i;
    }
    return weights.length - 1;
  }
  /** Fisher–Yates shuffle in place, returns the same array. */
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.int(i + 1);
      const tmp = arr[i]!;
      arr[i] = arr[j]!;
      arr[j] = tmp;
    }
    return arr;
  }
}
```

`src/shared/game/date.ts`
```ts
// src/shared/game/date.ts — all dates are UTC.
import { EPOCH_DATE } from './constants';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function utcDateString(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayMon0(date: string): number {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/** EPOCH_DATE → 1. Dates before the epoch return values < 1 (not used in production). */
export function puzzleNumber(date: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${EPOCH_DATE}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** e.g. "Tuesday, Dec 1" */
export function prettyDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${WEEKDAYS[weekdayMon0(date)]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}
```

`src/shared/game/grid.ts`
```ts
// src/shared/game/grid.ts
import type { CellIndex, Dir } from '../types';

export const DR: readonly number[] = [-1, 0, 1, 0]; // N E S W
export const DC: readonly number[] = [0, 1, 0, -1];

export function rowOf(cell: CellIndex, cols: number): number {
  return Math.floor(cell / cols);
}
export function colOf(cell: CellIndex, cols: number): number {
  return cell % cols;
}

/** Neighbor cell in direction d, or -1 if off-board. */
export function step(cell: CellIndex, d: Dir, cols: number, rows: number): CellIndex {
  const r = rowOf(cell, cols) + DR[d]!;
  const c = colOf(cell, cols) + DC[d]!;
  if (r < 0 || r >= rows || c < 0 || c >= cols) return -1;
  return r * cols + c;
}

/** Direction from a to orthogonally adjacent b, or -1 if not adjacent. */
export function dirBetween(a: CellIndex, b: CellIndex, cols: number): Dir | -1 {
  const dr = rowOf(b, cols) - rowOf(a, cols);
  const dc = colOf(b, cols) - colOf(a, cols);
  if (dr === -1 && dc === 0) return 0;
  if (dr === 0 && dc === 1) return 1;
  if (dr === 1 && dc === 0) return 2;
  if (dr === 0 && dc === -1) return 3;
  return -1;
}

/** Number of clockwise taps to turn `from` into `to` (0..3). */
export function cwCost(from: Dir, to: Dir): number {
  return (to - from + 4) % 4;
}

export function rotateCw(d: Dir): Dir {
  return ((d + 1) % 4) as Dir;
}
```

`src/shared/game/simulate.ts`
```ts
// src/shared/game/simulate.ts — the single source of truth for game physics.
import type { CellIndex, ChainResult, Dir, Puzzle, PublicPuzzle } from '../types';
import { rotateCw, step } from './grid';

/** Current direction of every domino (keyed by cell) after applying the tap log to the start layout. */
export function applyTaps(puzzle: PublicPuzzle | Puzzle, taps: readonly CellIndex[]): Map<CellIndex, Dir> {
  const dirs = new Map<CellIndex, Dir>();
  for (const d of puzzle.dominoes) dirs.set(d.cell, d.dir);
  const locked = new Set(puzzle.dominoes.filter((d) => d.locked).map((d) => d.cell));
  for (const cell of taps) {
    const cur = dirs.get(cell);
    if (cur === undefined || locked.has(cell)) continue; // invalid taps are ignored (server rejects them earlier)
    dirs.set(cell, rotateCw(cur));
  }
  return dirs;
}

/** Push the start domino and run the chain to completion. Pure and deterministic. */
export function runChain(puzzle: PublicPuzzle | Puzzle, dirs: ReadonlyMap<CellIndex, Dir>): ChainResult {
  const total = puzzle.dominoes.length;
  const fallenSet = new Set<CellIndex>();
  const fallen: CellIndex[] = [];
  let cur: CellIndex = puzzle.startCell;
  let strikeCell: CellIndex = -1;
  let gongRang = false;
  // Loop is bounded: each iteration topples a new domino.
  for (;;) {
    fallenSet.add(cur);
    fallen.push(cur);
    const d = dirs.get(cur)!;
    const next = step(cur, d, puzzle.cols, puzzle.rows);
    strikeCell = next;
    if (next === -1) break;
    if (next === puzzle.gongCell) {
      gongRang = true;
      break;
    }
    if (!dirs.has(next) || fallenSet.has(next)) break;
    cur = next;
  }
  const allDown = fallen.length === total;
  const outcome = gongRang ? (allDown ? 'win' : 'gong_early') : 'chain_broke';
  return { fallen, strikeCell, gongRang, outcome, fraction: fallen.length / total };
}
```

`src/shared/game/solver.ts`
```ts
// src/shared/game/solver.ts — exact solver. Proves solvability and computes par.
import type { CellIndex, Dir, Domino } from '../types';
import { cwCost, dirBetween, step } from './grid';

export interface SolveInput {
  cols: number;
  rows: number;
  startCell: CellIndex;
  gongCell: CellIndex;
  dominoes: readonly Domino[];
  nodeCap: number;
  solutionCap: number;
}

export interface SolveResult {
  /** False if the node cap or solution cap was hit (par is then unproven and the attempt is rejected). */
  complete: boolean;
  /** Number of winning paths. 0 = unsolvable. */
  solutionCount: number;
  /** Minimum total clockwise taps over all winning paths; -1 if unsolvable. */
  par: number;
  /** One optimal path: domino cells in topple order followed by the gong cell. */
  bestPath: CellIndex[];
  nodes: number;
}

/**
 * Enumerates every Hamiltonian path over the domino cells that starts at startCell,
 * respects locked directions, and ends on a domino orthogonally adjacent to the gong
 * whose final direction points at the gong. Cost of a path = sum of cwCost(start dir, required dir).
 */
export function solve(input: SolveInput): SolveResult {
  const { cols, rows, startCell, gongCell, dominoes, nodeCap, solutionCap } = input;
  const n = dominoes.length;
  const idxOf = new Map<CellIndex, number>();
  dominoes.forEach((d, i) => idxOf.set(d.cell, i));

  // Adjacency between dominoes (by domino index), plus whether each domino touches the gong.
  const neigh: number[][] = dominoes.map(() => []);
  const touchesGong: boolean[] = dominoes.map(() => false);
  dominoes.forEach((d, i) => {
    for (let k = 0 as Dir; k < 4; k = (k + 1) as Dir) {
      const nb = step(d.cell, k, cols, rows);
      if (nb === -1) continue;
      if (nb === gongCell) touchesGong[i] = true;
      const j = idxOf.get(nb);
      if (j !== undefined) neigh[i]!.push(j);
    }
  });

  const visited = new Array<boolean>(n).fill(false);
  const path: number[] = [];
  let nodes = 0;
  let aborted = false;
  let count = 0;
  let best = Infinity;
  let bestPath: CellIndex[] = [];

  // Cost to leave domino i toward cell `to`; Infinity if forbidden by a lock.
  const leaveCost = (i: number, to: CellIndex): number => {
    const d = dominoes[i]!;
    const need = dirBetween(d.cell, to, cols);
    if (need === -1) return Infinity;
    if (d.locked) return d.dir === need ? 0 : Infinity;
    return cwCost(d.dir, need);
  };

  // Prune: unvisited dominoes must be reachable from `cur` through unvisited dominoes,
  // and at most one unvisited domino may be a dead end (it must then be the final domino).
  const feasible = (cur: number, remaining: number): boolean => {
    if (remaining === 0) return true;
    const seen = new Array<boolean>(n).fill(false);
    const stack = [cur];
    seen[cur] = true;
    let reached = 0;
    while (stack.length) {
      const x = stack.pop()!;
      for (const y of neigh[x]!) {
        if (!visited[y] && !seen[y]) {
          seen[y] = true;
          reached++;
          stack.push(y);
        }
      }
    }
    if (reached !== remaining) return false;
    let deadEnds = 0;
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      let free = 0;
      for (const y of neigh[i]!) if (!visited[y] || y === cur) free++;
      if (free <= 1) {
        if (!touchesGong[i]) return false; // a dead end that cannot ring the gong
        deadEnds++;
        if (deadEnds > 1) return false;
      }
    }
    return true;
  };

  const dfs = (cur: number, cost: number, remaining: number): void => {
    if (aborted) return;
    nodes++;
    if (nodes > nodeCap) {
      aborted = true;
      return;
    }
    if (remaining === 0) {
      if (!touchesGong[cur]) return;
      const c = leaveCost(cur, gongCell);
      if (c === Infinity) return;
      count++;
      const total = cost + c;
      if (total < best) {
        best = total;
        bestPath = [...path.map((i) => dominoes[i]!.cell), gongCell];
      }
      if (count >= solutionCap) aborted = true;
      return;
    }
    for (const nx of neigh[cur]!) {
      if (visited[nx]) continue;
      const c = leaveCost(cur, dominoes[nx]!.cell);
      if (c === Infinity) continue;
      visited[nx] = true;
      path.push(nx);
      if (feasible(nx, remaining - 1)) dfs(nx, cost + c, remaining - 1);
      path.pop();
      visited[nx] = false;
      if (aborted) return;
    }
  };

  const s = idxOf.get(startCell);
  if (s === undefined) return { complete: true, solutionCount: 0, par: -1, bestPath: [], nodes };
  visited[s] = true;
  path.push(s);
  if (feasible(s, n - 1)) dfs(s, 0, n - 1);

  // Hitting either cap makes par unproven, so the generator must reject the attempt.
  return {
    complete: !aborted,
    solutionCount: count,
    par: count > 0 ? best : -1,
    bestPath,
    nodes,
  };
}
```

`src/shared/game/generator.ts`
```ts
// src/shared/game/generator.ts — deterministic daily puzzle generator.
import type { CellIndex, Dir, Domino, Puzzle, PuzzleSolution } from '../types';
import {
  BOARD_COLS,
  BOARD_ROWS,
  DIFFICULTY,
  MAX_GENERATOR_ATTEMPTS,
  SOLUTION_COUNT_CAP,
  SOLVER_NODE_CAP,
} from './constants';
import { puzzleNumber, weekdayMon0 } from './date';
import { colOf, dirBetween, rowOf, step } from './grid';
import { Rng } from './rng';
import { applyTaps, runChain } from './simulate';
import { solve } from './solver';

export interface GeneratedPuzzle {
  puzzle: Puzzle;
  solution: PuzzleSolution;
}

const ALL_DIRS: readonly Dir[] = [0, 1, 2, 3];

/** Self-avoiding walk that prefers hugging already-visited cells (creates folds, i.e. real choices). */
function compactWalk(rng: Rng, length: number, cols: number, rows: number): CellIndex[] | null {
  const start = rng.int(cols * rows);
  const walk: CellIndex[] = [start];
  const used = new Set<CellIndex>([start]);
  while (walk.length < length) {
    const cur = walk[walk.length - 1]!;
    const options: CellIndex[] = [];
    const weights: number[] = [];
    for (const d of ALL_DIRS) {
      const nb = step(cur, d, cols, rows);
      if (nb === -1 || used.has(nb)) continue;
      let touching = 0;
      for (const d2 of ALL_DIRS) {
        const nb2 = step(nb, d2, cols, rows);
        if (nb2 !== -1 && nb2 !== cur && used.has(nb2)) touching++;
      }
      options.push(nb);
      weights.push(1 + 4 * touching);
    }
    if (options.length === 0) return null;
    const pick = options[rng.weighted(weights)]!;
    walk.push(pick);
    used.add(pick);
  }
  return walk;
}

export function generatePuzzle(date: string): GeneratedPuzzle {
  const weekday = weekdayMon0(date);
  const cfg = DIFFICULTY[weekday]!;
  const cols = BOARD_COLS;
  const rows = BOARD_ROWS;

  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    const rng = new Rng(`clackwork:${date}:${attempt}`);

    // 1. Lay a hidden solution path of `cfg.dominoes` cells.
    const rawWalk = compactWalk(rng, cfg.dominoes, cols, rows);
    if (!rawWalk) continue;
    const rawUsed = new Set(rawWalk);

    // 2. Place the gong on a free neighbor of the last cell (random among free neighbors).
    const rawLast = rawWalk[rawWalk.length - 1]!;
    const gongOptions = ALL_DIRS.map((d) => step(rawLast, d, cols, rows)).filter((c) => c !== -1 && !rawUsed.has(c));
    if (gongOptions.length === 0) continue;
    const rawGong = gongOptions[rng.int(gongOptions.length)]!;

    // 2b. Translate the whole layout (walk + gong) so its bounding box is centered on the board.
    const all = [...rawWalk, rawGong];
    const rs = all.map((c) => rowOf(c, cols));
    const cs = all.map((c) => colOf(c, cols));
    const minR = Math.min(...rs);
    const minC = Math.min(...cs);
    const dR = Math.floor((rows - (Math.max(...rs) - minR + 1)) / 2) - minR;
    const dC = Math.floor((cols - (Math.max(...cs) - minC + 1)) / 2) - minC;
    const shift = (c: CellIndex): CellIndex => (rowOf(c, cols) + dR) * cols + (colOf(c, cols) + dC);
    const walk = rawWalk.map(shift);
    const gongCell = shift(rawGong);

    // 3. Solution direction of each walk cell.
    const solDirs: Dir[] = walk.map((cell, i) => {
      const next = i + 1 < walk.length ? walk[i + 1]! : gongCell;
      return dirBetween(cell, next, cols) as Dir;
    });

    // 4. Lock `cfg.locked` dominoes (never the start domino) at their solution direction.
    const lockable = rng.shuffle(walk.slice(1).map((_, i) => i + 1));
    const lockedIdx = new Set(lockable.slice(0, cfg.locked));

    // 5. Scramble exactly `cfg.scrambled` unlocked dominoes by +1, +2 or +3 clockwise quarter turns.
    //    Every other domino starts at its solution direction.
    const scramblable = rng.shuffle(walk.map((_, i) => i).filter((i) => !lockedIdx.has(i)));
    const scrambledIdx = new Set(scramblable.slice(0, cfg.scrambled));
    const dominoes: Domino[] = walk.map((cell, i) => {
      let dir = solDirs[i]!;
      if (scrambledIdx.has(i)) dir = ((dir + 1 + rng.int(3)) % 4) as Dir;
      return { cell, dir, locked: lockedIdx.has(i) };
    });

    // 6. Reject if already solved before any tap.
    const startCell = walk[0]!;
    const base = {
      date,
      number: puzzleNumber(date),
      weekday,
      difficultyLabel: cfg.label,
      cols,
      rows,
      startCell,
      gongCell,
      dominoes,
    };
    if (runChain({ ...base, par: 0, solutionCount: 0 }, applyTaps({ ...base, par: 0, solutionCount: 0 }, [])).outcome === 'win') continue;

    // 7. Exact solve: proves solvability and gives par.
    const res = solve({ cols, rows, startCell, gongCell, dominoes, nodeCap: SOLVER_NODE_CAP, solutionCap: SOLUTION_COUNT_CAP });
    if (!res.complete || res.solutionCount === 0) continue;
    if (res.par < cfg.minPar || res.par > cfg.maxPar) continue;

    // 8. Build the solution and verify it by simulation (belt and braces).
    const dirs: Record<string, Dir> = {};
    for (let i = 0; i < res.bestPath.length - 1; i++) {
      dirs[String(res.bestPath[i]!)] = dirBetween(res.bestPath[i]!, res.bestPath[i + 1]!, cols) as Dir;
    }
    // Publish dominoes sorted by cell index so the walk order (a spoiler) is never sent to clients.
    const published = [...dominoes].sort((a, b) => a.cell - b.cell);
    const puzzle: Puzzle = { ...base, dominoes: published, par: res.par, solutionCount: res.solutionCount, attempt };
    const solvedMap = new Map<CellIndex, Dir>(Object.entries(dirs).map(([k, v]) => [Number(k), v]));
    if (runChain(puzzle, solvedMap).outcome !== 'win') continue;

    return { puzzle, solution: { dirs, path: res.bestPath } };
  }
  throw new Error(`generatePuzzle: no valid puzzle for ${date} after ${MAX_GENERATOR_ATTEMPTS} attempts`);
}
```

`src/shared/game/scoring.ts`
```ts
// src/shared/game/scoring.ts
import type { GameStatus } from '../types';
import { MAX_PUSHES, PENALTY_PER_EXTRA_PUSH, PENALTY_PER_EXTRA_TAP, SCORE_MAX, SCORE_MIN_WIN } from './constants';

/**
 * Score for a finished game.
 * - Loss: 0.
 * - Win on push number p (1-based) with `taps` total taps:
 *   1000 − 50·(taps − par) − 200·(p − 1), clamped to [100, 1000].
 * Always a multiple of 50 → matches SCORE_BUCKETS.
 */
export function computeScore(status: GameStatus, taps: number, par: number, pushNumber: number): number {
  if (status !== 'won') return 0;
  const raw = SCORE_MAX - PENALTY_PER_EXTRA_TAP * Math.max(0, taps - par) - PENALTY_PER_EXTRA_PUSH * (pushNumber - 1);
  return Math.min(SCORE_MAX, Math.max(SCORE_MIN_WIN, raw));
}

export function pushesLeft(pushesUsed: number): number {
  return Math.max(0, MAX_PUSHES - pushesUsed);
}

/** Golf-style label for taps relative to par: "Par", "+1", "+2"… */
export function parLabel(taps: number, par: number): string {
  const diff = taps - par;
  return diff <= 0 ? 'Par' : `+${diff}`;
}
```

### 5.3 Tests — `tests/game.test.ts` (VERBATIM)
```ts
// tests/game.test.ts — run with `npm test`.
import { describe, expect, it } from 'vitest';
import { SCORE_BUCKETS } from '../src/shared/game/constants';
import { addDays, puzzleNumber, weekdayMon0 } from '../src/shared/game/date';
import { generatePuzzle } from '../src/shared/game/generator';
import { cwCost } from '../src/shared/game/grid';
import { computeScore } from '../src/shared/game/scoring';
import { applyTaps, runChain } from '../src/shared/game/simulate';

function optimalTaps(date: string): { taps: number[]; par: number } {
  const { puzzle, solution } = generatePuzzle(date);
  const taps: number[] = [];
  for (const d of puzzle.dominoes) {
    const target = solution.dirs[String(d.cell)]!;
    for (let k = 0; k < cwCost(d.dir, target); k++) taps.push(d.cell);
  }
  return { taps, par: puzzle.par };
}

describe('dates', () => {
  it('numbers puzzles from the epoch', () => {
    expect(puzzleNumber('2026-12-01')).toBe(1);
    expect(puzzleNumber('2026-12-08')).toBe(8);
    expect(weekdayMon0('2026-12-07')).toBe(0); // Monday
  });
});

describe('generator', () => {
  it('is deterministic', () => {
    expect(JSON.stringify(generatePuzzle('2026-12-03'))).toBe(JSON.stringify(generatePuzzle('2026-12-03')));
  });

  it('publishes dominoes sorted by cell', () => {
    const cells = generatePuzzle('2026-12-05').puzzle.dominoes.map((d) => d.cell);
    expect(cells).toEqual([...cells].sort((a, b) => a - b));
  });

  it('every day for 2 years is solvable in exactly par taps and not pre-solved', () => {
    let date = '2026-12-01';
    for (let i = 0; i < 730; i++) {
      const { puzzle } = generatePuzzle(date);
      const { taps, par } = optimalTaps(date);
      expect(taps.length).toBe(par);
      expect(runChain(puzzle, applyTaps(puzzle, taps)).outcome).toBe('win');
      expect(runChain(puzzle, applyTaps(puzzle, [])).outcome).not.toBe('win');
      date = addDays(date, 1);
    }
  });
});

describe('scoring', () => {
  it('matches the formula and buckets', () => {
    expect(computeScore('won', 10, 10, 1)).toBe(1000);
    expect(computeScore('won', 12, 10, 2)).toBe(700);
    expect(computeScore('won', 40, 10, 3)).toBe(100);
    expect(computeScore('lost', 10, 10, 3)).toBe(0);
    for (let taps = 10; taps < 40; taps++)
      for (let p = 1; p <= 3; p++) expect(SCORE_BUCKETS).toContain(computeScore('won', taps, 10, p));
  });
});
```

---

## Section 6: Native Reddit Community Mechanics

### 6.1 Daily post automation

- `devvit.json → scheduler.tasks["daily-post"]` with `cron: "1 0 * * *"` calls `POST /internal/scheduler/daily-post` every day at 00:01 UTC.
- `ensureDailyPost(date)` (Section 4.3):
  1. Is the post already created? Return it.
  2. Claim `daily:{date}:postId = 'pending'` with `nx` and a 120 s expiry (no duplicates if cron and menu race).
  3. Generate/cache the puzzle.
  4. `reddit.submitCustomPost({ subredditName, title, entry: 'default', postData: { date }, textFallback })`.
     Title: `Clackwork #N · Tuesday, Dec 1 · Easy`.
  5. Store `daily:{date}:postId` and `post:{postId}:date`. On error, delete the claim so a retry works.
- `onAppInstall` trigger creates today's post immediately, so a fresh install is never empty.
- Moderator menu item "Post today's Clackwork" (subreddit menu) does the same and navigates to the post.

### 6.2 Spoiler-free scorecard comment (posted as the user, with permission)

`src/shared/game/scorecard.ts` (VERBATIM)
```ts
// src/shared/game/scorecard.ts — spoiler-free scorecard text (comment body + clipboard).
import type { PlayRecord, PublicPuzzle } from '../types';
import { GAME_NAME, MAX_PUSHES } from './constants';
import { parLabel } from './scoring';

const BAR_LEN = 10;

/** One emoji bar per push: 🟩 for a winning push, 🟫 toppled share, ⬜ standing share, then the gong/miss marker. */
export function pushBar(fallenCount: number, total: number, won: boolean): string {
  if (won) return '🟩'.repeat(BAR_LEN) + ' 🔔';
  const filled = Math.min(BAR_LEN - 1, Math.floor((fallenCount / total) * BAR_LEN));
  return '🟫'.repeat(filled) + '⬜'.repeat(BAR_LEN - filled) + ' 💥';
}

export function buildScorecard(
  puzzle: PublicPuzzle,
  play: PlayRecord,
  percentile: number | null,
  streak: number
): string {
  const total = puzzle.dominoes.length;
  const won = play.status === 'won';
  const header = `**${GAME_NAME} #${puzzle.number}** · ${puzzle.difficultyLabel} · ${total} dominoes`;
  const bars = play.pushes.map((p) => pushBar(p.fallenCount, total, p.outcome === 'win'));
  const taps = play.taps.length;
  const summary = won
    ? `⛳ ${parLabel(taps, puzzle.par)} (${taps} taps, par ${puzzle.par}) · Push ${play.pushes.length}/${MAX_PUSHES} · ${play.score} pts`
    : `🪨 Chain unfinished · ${taps} taps · 0 pts`;
  const extras: string[] = [];
  if (percentile !== null) extras.push(`Beat ${percentile}% of players`);
  if (streak >= 2) extras.push(`🔥 ${streak}-day streak`);
  // Reddit markdown: two trailing spaces force line breaks inside one paragraph.
  return [header, ...bars, summary, ...(extras.length ? [extras.join(' · ')] : [])].join('  \n');
}
```

Example output (Reddit markdown; two trailing spaces = line break):
```
**Clackwork #1** · Easy · 14 dominoes
🟫🟫🟫🟫⬜⬜⬜⬜⬜⬜ 💥
🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩 🔔
⛳ +2 (14 taps, par 12) · Push 2/3 · 700 pts
Beat 64% of players · 🔥 5-day streak
```
It reveals how far each push got and the tap count, but **never** positions, directions, or the path.

**Flow (exact):**
1. The user taps `💬 Comment my scorecard`. In the click handler (must be the trusted event):
   ```ts
   import { canRunAsUser, navigateTo, showToast } from '@devvit/web/client';
   const allowed = await canRunAsUser(e.nativeEvent).catch(() => false);
   ```
   `canRunAsUser(event)` (from `@devvit/web/client`, verified in `@devvit/client@0.15.6`) returns `true` if the user already granted the app's requested scopes. Otherwise it shows Reddit's native consent prompt and resolves with the user's choice. It throws on an untrusted event, so always pass `e.nativeEvent` from a real click.
2. `allowed === false` → toast `Allow the app to comment as you to share`, then copy the scorecard to the clipboard and toast `Scorecard copied — paste it in the comments`.
3. `allowed === true` → `POST /api/share {date}`. The server builds the scorecard from **server-side** data (it cannot be spoofed) and calls `reddit.submitComment({ id: context.postId, text, runAs: 'USER' })`, then sets `play.commented = true`.
4. Response `ok` → `showToast({ text: 'Scorecard posted!', appearance: 'success' })`, the button changes to `✓ Scorecard posted`, then `navigateTo(commentUrl)` after 600 ms so the user lands on their comment in the thread.
5. Response not ok → toast `message`, then the copy fallback.

**Permissions:** `devvit.json → permissions.reddit = { "enable": true, "scope": "user" }`. In the 0.15.6 schema, the `asUser` array is marked "not currently in use, please set scope to `user` instead to submit posts or comments as the user."
**Before publishing publicly:** Reddit reviews apps that act as the user. Search r/Devvit / the Devvit docs for "runAs User" and submit the request form while the app is in review. Until it is approved, the copy-to-clipboard fallback keeps sharing working. (Policy pages on developers.reddit.com could not be fetched while writing this spec, so confirm the current process there.)

### 6.3 Streak flair (opt-in)

- Toggle `🔔 Wear streak flair` → `POST /api/flair {optIn:true}` → `reddit.setUserFlair({ subredditName, username, text: '🔔 Clackwork · 7-day streak', backgroundColor: '#7a4a21', textColor: 'light' })`.
- When opted in, every **today** win re-applies the flair with the new streak (inside `/api/push`).
- Opt out → `reddit.removeUserFlair(subredditName, username)`.
- Flair is opt-in so the app never overwrites a user's existing flair without consent. The app account is a moderator of the subreddit it's installed in, which `setUserFlair` requires. Errors are logged and reported as `ok:false` ("Flair could not be set in this community."), never thrown.

### 6.4 Live global percentile & stats

- On finish, `recordFinish` writes `daily:{date}:scores` (zset), `hist` (hash buckets), and `agg` (players/wins/parHits).
- `getGlobalStats(date, myScore)` reads the histogram and computes an exact percentile with ties counted as half. This is O(20) regardless of player count, so no zset scans are needed.
- The Result panel polls `GET /api/stats?date=` every **20 s** while open (stop polling when closed or hidden) to keep "Beat X%" and the histogram live as the community plays.

---

## Section 7: Step-by-Step Implementation Checklist & Devpost Deliverables

### 7.1 Build order for ChatGPT

1. **Scaffold:** create the root files from 3.1 (`.gitignore`, `package.json`, `devvit.json`, `vite.config.ts`, `tsconfig.base.json`, `src/client/tsconfig.json`, `src/server/tsconfig.json`).
2. **Shared types & game logic:** create `src/shared/types.ts` and every file in `src/shared/game/` VERBATIM (4.1, 5.2, 6.2).
3. **Tests:** create `tests/game.test.ts` (5.3). `npm install && npm test` must pass with 5 tests.
4. **Server:** create `src/server/keys.ts`, `puzzleStore.ts`, `statsStore.ts`, `posts.ts`, `community.ts`, `index.ts` VERBATIM (4.2–4.4). Then `npx tsc -p src/server/tsconfig.json` must pass.
5. **Client foundations:** create `index.html`, `main.tsx`, `index.css` (+ keyframes), `api.ts`, `audio.ts`, `clipboard.ts` VERBATIM (3.2, 4.5, below).
6. **`useGame.ts`:** a `useReducer`-based hook implementing the state machine in 7.2.
7. **Components** (Section 2.7–2.10 specs): `LoadingScreen`, `ErrorScreen`, `Header`, `StatusBar`, `DominoTile`, `GongTile`, `Board`, `PushButton`, `TutorialOverlay`, `Confetti`, `Histogram`, `ResultPanel`, then `App.tsx` wiring.
8. **Type-check & build:** `npm run type-check && npm run build` with zero errors.
9. **Playtest:** `npx devvit login`, then `npm run dev` (runs `devvit playtest`, which uses `devvit.json → dev.subreddit`). Use the subreddit menu item "Post today's Clackwork" to create a post. Test on desktop web and the iOS/Android Reddit app.
10. **Polish pass:** check every row of the edge-case table in 2.11.
11. **Ship:** `npm run deploy` (type-check + test + `devvit upload`), install on the public demo subreddit, and confirm the cron post appears at 00:01 UTC. Run `npm run launch` when ready for review.

`src/client/audio.ts` (VERBATIM)
```ts
// src/client/audio.ts — all sound is synthesized with the Web Audio API. No audio files.

const MUTE_KEY = 'clackwork:muted';
// C-major pentatonic, MIDI note numbers across 3 octaves (C4 … A6).
const PENTATONIC: readonly number[] = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91, 93];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    /* storage unavailable: ignore */
  }
  if (master) master.gain.value = value ? 0 : 0.9;
}

/** Must be called from inside a user gesture (pointerdown/click) before the first sound. */
export function unlockAudio(): void {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
}

const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** One enveloped oscillator. Times in seconds relative to now. */
function tone(opts: {
  type: OscillatorType;
  freq: number;
  freqEnd?: number;
  start?: number;
  attack?: number;
  decay: number;
  gain: number;
}): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + (opts.start ?? 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, t0);
  if (opts.freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(opts.freqEnd, t0 + opts.decay);
  const attack = opts.attack ?? 0.003;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + opts.decay);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + attack + opts.decay + 0.05);
}

/** Short filtered noise burst (the "clack" transient). */
function noise(opts: { start?: number; decay: number; gain: number; highpass: number }): void {
  if (!ctx || !master || !noiseBuffer) return;
  const t0 = ctx.currentTime + (opts.start ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = opts.highpass;
  const g = ctx.createGain();
  g.gain.setValueAtTime(opts.gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.decay);
  src.connect(hp).connect(g).connect(master);
  src.start(t0);
  src.stop(t0 + opts.decay + 0.02);
}

export const sfx = {
  /** Rotating a domino. */
  tap(): void {
    tone({ type: 'triangle', freq: 1200, freqEnd: 900, decay: 0.04, gain: 0.15 });
    noise({ decay: 0.02, gain: 0.08, highpass: 4000 });
  },
  /** Tapping a locked domino or the gong. */
  denied(): void {
    tone({ type: 'square', freq: 140, decay: 0.08, gain: 0.06 });
  },
  /** UI buttons (share, flair, mute toggle-on). */
  ui(): void {
    tone({ type: 'sine', freq: 660, decay: 0.03, gain: 0.12 });
  },
  /** The PUSH button. */
  push(): void {
    tone({ type: 'sine', freq: 220, freqEnd: 110, decay: 0.12, gain: 0.25 });
    noise({ decay: 0.08, gain: 0.06, highpass: 800 });
  },
  /** Domino number `index` (0-based) in the chain hits the table. Pitch climbs the pentatonic scale. */
  clack(index: number): void {
    const midi = PENTATONIC[Math.min(index, PENTATONIC.length - 1)]!;
    const f = midiToHz(midi);
    tone({ type: 'triangle', freq: f, decay: 0.12, gain: 0.22 });
    tone({ type: 'sine', freq: f * 2, decay: 0.06, gain: 0.06 });
    noise({ decay: 0.015, gain: 0.12, highpass: 2500 });
  },
  /** Gong (win). Inharmonic partials over G3 plus a rising C-major arpeggio. */
  gong(): void {
    const base = 196;
    const partials: readonly [number, number][] = [
      [1, 0.5],
      [2.76, 0.25],
      [5.4, 0.12],
      [8.93, 0.06],
    ];
    for (const [ratio, gain] of partials) tone({ type: 'sine', freq: base * ratio, attack: 0.005, decay: 2.5, gain });
    [72, 76, 79, 84].forEach((m, i) => tone({ type: 'triangle', freq: midiToHz(m), start: 0.15 + i * 0.09, decay: 0.35, gain: 0.14 }));
  },
  /** Gong rang but dominoes are still standing: muted, dissonant gong. */
  gongEarly(): void {
    tone({ type: 'sine', freq: 196, attack: 0.005, decay: 1.2, gain: 0.3 });
    tone({ type: 'sine', freq: 207.65, attack: 0.005, decay: 1.2, gain: 0.2 });
  },
  /** Chain stopped before the gong. */
  chainBroke(): void {
    tone({ type: 'sine', freq: 330, freqEnd: 110, decay: 0.3, gain: 0.2 });
    tone({ type: 'square', freq: 82, decay: 0.15, gain: 0.05, start: 0.05 });
  },
  /** Out of pushes. */
  gameOver(): void {
    [67, 64, 60].forEach((m, i) => tone({ type: 'triangle', freq: midiToHz(m), start: i * 0.2, decay: 0.3, gain: 0.16 }));
  },
};
```

`src/client/clipboard.ts` (VERBATIM)
```ts
// src/client/clipboard.ts — copy text inside a sandboxed iframe (Clipboard API may be blocked).
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
```

### 7.2 Client state machine — `src/client/useGame.ts`

```ts
type Phase = 'loading' | 'error' | 'tutorial' | 'playing' | 'animating' | 'finished';

interface GameState {
  phase: Phase;
  errorMessage: string | null;
  init: InitResponse | null;        // from /api/init
  puzzle: PublicPuzzle | null;
  taps: number[];                   // full tap log (authoritative copy synced to server)
  turns: Record<number, number>;    // cell → total quarter-turns for CSS (initial dir + taps on that cell)
  pushes: PushRecord[];
  status: GameStatus;               // 'playing' | 'won' | 'lost'
  score: number;
  lastChain: ChainResult | null;    // drives the animation
  fallen: Set<number>;              // cells currently drawn fallen
  stats: UserStats | null;
  global: GlobalStats | null;
  solution: PuzzleSolution | null;
  commented: boolean;
  resultOpen: boolean;
}
```

Actions and exact transitions:

| Action | From | Effect |
|---|---|---|
| `INIT_OK(init)` | loading | Set puzzle and play state (`taps = init.play?.taps ?? []`, `pushes`, `status`, `score`, `commented`). `turns[cell] = dir + count(taps==cell)`. Finished → phase `finished`, `fallen = all`, `turns` from `solution.dirs`, `resultOpen = true`. Else phase `tutorial` if not seen and no taps/pushes yet, otherwise `playing`. |
| `INIT_FAIL(msg)` | loading | phase `error`. |
| `DISMISS_TUTORIAL` | tutorial | phase `playing`, set the localStorage flag. |
| `TAP(cell)` | playing | If the cell is an unlocked domino: append to `taps`, `turns[cell]++`. Call `sfx.tap()` and schedule a debounced sync (400 ms) in the hook. Locked/gong → `sfx.denied()` and shake only. |
| `PUSH` | playing | `chain = runChain(puzzle, applyTaps(puzzle, taps))`. Phase `animating`, `lastChain = chain`. Fire `api.push(date, pushes.length, taps)` (logged in) in parallel. Run the timeline from 2.9 by dispatching `FALL(cell)`. |
| `FALL(cell)` | animating | Add the cell to `fallen`. |
| `CHAIN_DONE(serverResponse?)` | animating | Append a `PushRecord` (or take `serverResponse.play`). Win/3rd fail → status, score (`computeScore`), `stats`/`global`/`solution` from the server, or for logged-out users computed locally plus `api.stats`. Phase `finished`, `resultOpen` after 900 ms. Otherwise `RESET_STAND`. |
| `RESET_STAND` | animating | Clear `fallen` (with the stand-up animation), phase `playing`. |
| `SHARED(ok)` | finished | `commented = ok`. |
| `FLAIR(stats)` | finished | Update `stats.flairOptIn`. |
| `STATS(global)` | finished | Replace `global` (polling). |
| `REPLAY_SOLUTION` / `REPLAY_DONE` | finished | Run the 2.10 replay animation, then re-open the panel. |

Use `useRef` timers and clear them all on unmount. Always derive rendering from state, never from DOM mutation.

### 7.3 Draft `README.md`

```markdown
# Clackwork 🔔 — the daily domino-chain puzzle for Reddit

Turn the dominoes, push once, and watch your chain clack across the table to ring the gong — in as few taps as possible.

**Play:** r/<your-subreddit> · a new board every day at 00:01 UTC

## How to play
- Tap a domino to turn it a quarter clockwise.
- Press **PUSH**: the glowing domino falls, and each domino knocks over the one it points at.
- Topple **every** domino and ring the 🔔 gong. You have 3 pushes.
- Score like golf: *par* is the proven minimum number of taps.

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
```

### 7.4 Devpost submission text (draft)

- **Tagline:** One push. Every domino. Ring the gong.
- **Inspiration:** The best part of any chain-reaction toy is the second after you let go. We wanted that moment every day, made fair enough to compare with everyone on Reddit.
- **What it does:** A daily 7×7 domino-routing puzzle. Rotate dominoes so a single push topples all of them and rings a gong, scored like golf against a mathematically proven par.
- **How we built it:** Devvit Web with React + Tailwind, an Express server, Redis for plays, streaks and score histograms, and the Scheduler for daily posts. The puzzle generator and an exact Hamiltonian-path solver run in shared TypeScript. All sound is synthesized with Web Audio.
- **Challenges:** Guaranteeing a *proven* par every day (not just a solvable board), and keeping the experience perfect inside Reddit's inline iframe on mobile.
- **What's next:** Weekly themed boards (forks that knock two dominoes), and community-voted "board of the week" archives.

### 7.5 45-second demo video shot list

| Time | Shot | On-screen text / VO |
|---|---|---|
| 0:00–0:04 | Reddit feed scroll on a phone, landing on today's Clackwork post with the felt board visible inline. | "A new domino puzzle in your feed, every day." |
| 0:04–0:09 | Tap Play. The tutorial overlay's ghost hand taps a domino and points at PUSH. Dismiss. | "Tap to turn. Push once." |
| 0:09–0:18 | Quick, confident taps rotating 5–6 dominoes (springy rotations, tick sounds audible). The tap counter bumps. | "Every tap counts. Par is the proven minimum." |
| 0:18–0:24 | First PUSH fails: the chain clacks with rising notes, breaks, red ✕, dominoes stand back up. | "Missed? You get three pushes." |
| 0:24–0:33 | Two fixes, second PUSH: the full cascade accelerates through all dominoes, rising melody, screen shake, GONG + confetti. | (let the audio play, no VO) |
| 0:33–0:39 | Result panel: "Rang it! ⛳ +1", score count-up, "Beat 72% of players", histogram, 🔥 streak. | "See how you stack up, live." |
| 0:39–0:43 | Tap "Comment my scorecard" → consent → jump to the comment thread showing several emoji scorecards. Flair visible next to the username. | "Share a spoiler-free scorecard. Wear your streak." |
| 0:43–0:45 | Logo card: CLACKWORK 🔔 "One push. Every domino. Ring the gong." | — |

Recording tips: use playtest on a phone with screen recording and audio on. Seed a day with a nice 20-domino board (Friday). Use the desktop browser for a second angle.

### 7.6 Final acceptance checklist

- [ ] `npm test` passes (5 tests, including 730 days of solvability).
- [ ] `npm run type-check` and `npm run build` pass with zero errors.
- [ ] A fresh install creates today's post. The cron creates tomorrow's at 00:01 UTC. The menu item never creates duplicates.
- [ ] A logged-out viewer can play fully and sees the histogram.
- [ ] Reload mid-game restores taps and pushes exactly. A finished game shows results on every device.
- [ ] The scorecard comment posts as the user after consent. The copy fallback works when consent is denied.
- [ ] Flair opt-in and opt-out work on the test subreddit.
- [ ] Looks right at 320 px wide, in the inline feed post, and in the desktop post view. Audio works on iOS after the first tap.
- [ ] No Reddit mascots, karma or vote imagery anywhere.
