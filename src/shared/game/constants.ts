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
export const SCORE_MIN_WIN = 300;
export const PENALTY_PER_EXTRA_TAP = 50;
export const PENALTY_PER_EXTRA_PUSH = 150;
export const MAX_HINTS = 3;
export const HINT_PENALTY_WIN = 100;
export const HINT_PENALTY_LOSS = 20;
/** Loss score = 10 * round(LOSS_PROGRESS_STEPS * best / total) + gong bonus - hint penalty. */
export const LOSS_PROGRESS_STEPS = 25;
export const LOSS_GONG_EARLY_BONUS = 50;
export const SCORE_MIN_LOSS = 10;
export const SCORE_MAX_LOSS = 290;
/** All possible score values, ascending (0, 10, 20 ... 1000). 0 is kept for legacy records. Used as histogram buckets. */
export const SCORE_BUCKETS: readonly number[] = Array.from({ length: 101 }, (_, i) => i * 10);
