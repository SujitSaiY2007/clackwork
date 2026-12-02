import type { GlobalStats, InitResponse, PublicPuzzle } from "../shared/types";
import { generatePuzzle } from "../shared/game/generator";
import { utcDateString } from "../shared/game/date";
import { SCORE_BUCKETS } from "../shared/game/constants";

const sampleBucketCounts = [37, 1, 1, 2, 3, 4, 5, 6, 7, 8, 8, 8, 7, 6, 6, 5, 5, 4, 5, 0];
const histogram = Object.fromEntries(SCORE_BUCKETS.map((bucket, index) => [
  String(bucket),
  sampleBucketCounts[index] ?? 0,
]));

export function createLocalInit(): InitResponse {
  const date = utcDateString();
  const generated = generatePuzzle(date);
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
