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
