// src/shared/game/scoring.ts
import type { GameStatus, PushRecord } from '../types';
import {
  HINT_PENALTY_LOSS,
  HINT_PENALTY_WIN,
  LOSS_GONG_EARLY_BONUS,
  LOSS_PROGRESS_STEPS,
  MAX_PUSHES,
  PENALTY_PER_EXTRA_PUSH,
  PENALTY_PER_EXTRA_TAP,
  SCORE_MAX,
  SCORE_MAX_LOSS,
  SCORE_MIN_LOSS,
  SCORE_MIN_WIN,
} from './constants';

export interface ScoreInput {
  status: GameStatus;
  /** Total taps for the day. */
  taps: number;
  par: number;
  pushes: readonly PushRecord[];
  totalDominoes: number;
  hintsUsed: number;
}

/**
 * Win:  clamp(1000 - 50*max(0, taps - par) - 150*(pushes - 1) - 100*hints, 300, 1000)   (multiples of 50)
 * Loss: clamp(10*round(25*best/total) + (anyGongEarly ? 50 : 0) - 20*hints, 10, 290)  (multiples of 10)
 * Playing: 0.
 */
export function computeScore(i: ScoreInput): number {
  if (i.status === 'won') {
    const raw = SCORE_MAX
      - PENALTY_PER_EXTRA_TAP * Math.max(0, i.taps - i.par)
      - PENALTY_PER_EXTRA_PUSH * (i.pushes.length - 1)
      - HINT_PENALTY_WIN * i.hintsUsed;
    return Math.min(SCORE_MAX, Math.max(SCORE_MIN_WIN, raw));
  }
  if (i.status === 'lost') {
    const best = i.pushes.reduce((m, p) => Math.max(m, p.fallenCount), 0);
    const gong = i.pushes.some((p) => p.outcome === 'gong_early') ? LOSS_GONG_EARLY_BONUS : 0;
    const raw = 10 * Math.round((LOSS_PROGRESS_STEPS * best) / Math.max(1, i.totalDominoes)) + gong - HINT_PENALTY_LOSS * i.hintsUsed;
    return Math.min(SCORE_MAX_LOSS, Math.max(SCORE_MIN_LOSS, raw));
  }
  return 0;
}

export type ScoreBand = 'Tried' | 'Close' | 'Solved' | 'Sharp' | 'Ace' | 'Perfect';
/** Histogram bands. Legacy 0 counts as Tried. */
export function scoreBand(score: number): ScoreBand {
  if (score >= 1000) return 'Perfect';
  if (score >= 900) return 'Ace';
  if (score >= 600) return 'Sharp';
  if (score >= 300) return 'Solved';
  if (score >= 150) return 'Close';
  return 'Tried';
}

export function pushesLeft(pushesUsed: number): number {
  return Math.max(0, MAX_PUSHES - pushesUsed);
}

/** Golf-style label for taps relative to par: "Par", "+1", "+2"… */
export function parLabel(taps: number, par: number): string {
  const diff = taps - par;
  return diff <= 0 ? 'Par' : `+${diff}`;
}
