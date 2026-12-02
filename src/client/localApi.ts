import type { GlobalStats, HintResponse, InitResponse, PublicPuzzle } from "../shared/types";
import { generatePuzzle } from "../shared/game/generator";
import { utcDateString } from "../shared/game/date";
import { MAX_HINTS, SCORE_BUCKETS } from "../shared/game/constants";
import { nextHint } from "../shared/game/hint";

// The local simulator is intentionally stateless (like the logged-out API path).
// Cache only deterministic daily puzzle generation, never player progress.
const generatedByDate = new Map<string, ReturnType<typeof generatePuzzle>>();

function generatedFor(date: string): ReturnType<typeof generatePuzzle> {
  let generated = generatedByDate.get(date);
  if (!generated) {
    generated = generatePuzzle(date);
    generatedByDate.set(date, generated);
  }
  return generated;
}

const sampleBucketCounts = [37, 1, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8, 7, 6, 6, 5, 5, 4, 5, 0];
const histogram = Object.fromEntries(SCORE_BUCKETS.map((bucket, index) => [
  String(bucket),
  sampleBucketCounts[index] ?? 0,
]));

export function createLocalInit(): InitResponse {
  const date = utcDateString();
  const generated = generatedFor(date);
  const { attempt, ...puzzleData } = generated.puzzle;
  void attempt;
  const puzzle: PublicPuzzle = puzzleData;
  return {
    type: "init",
    puzzle,
    username: null,
    loggedIn: false,
    isToday: true,
    play: null,
    stats: null,
    global: null,
    // The solution is exposed only in this opt-in local simulation mode.
    solution: generated.solution,
  };
}

export function createLocalStats(date: string): GlobalStats {
  return {
    date,
    players: 128,
    wins: 91,
    histogram,
    parPercent: 24,
    percentile: null,
  };
}


/** Local-only equivalent of the logged-out /api/hint route. It stores nothing. */
export function createLocalHint(date: string, hintIndex: number, taps: number[]): HintResponse {
  if (!Number.isInteger(hintIndex) || hintIndex < 0 || !Array.isArray(taps) || taps.length > 400) {
    throw new Error("Invalid hint request.");
  }

  const generated = generatedFor(date);
  const tappable = new Set(generated.puzzle.dominoes.filter((domino) => !domino.locked).map((domino) => domino.cell));
  if (taps.some((cell) => !Number.isInteger(cell) || !tappable.has(cell))) {
    throw new Error("Invalid tap log.");
  }

  if (hintIndex >= MAX_HINTS) {
    return {
      type: "hint",
      ok: false,
      hint: null,
      hintsUsed: hintIndex,
      message: "No hints left today.",
      play: null,
    };
  }

  const hint = nextHint(generated.puzzle, generated.solution, taps);
  if (!hint) {
    return {
      type: "hint",
      ok: true,
      hint: null,
      hintsUsed: hintIndex,
      message: "Your layout already wins, push it!",
      play: null,
    };
  }

  return {
    type: "hint",
    ok: true,
    hint: { ...hint, tapsSoFar: taps.length },
    hintsUsed: hintIndex + 1,
    message: "Hint: turn the glowing domino.",
    play: null,
  };
}
