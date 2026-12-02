// tests/game.test.ts — run with `npm test`.
import { describe, expect, it } from 'vitest';
import { MAX_HINTS, SCORE_BUCKETS } from '../src/shared/game/constants';
import { addDays, puzzleNumber, weekdayMon0 } from '../src/shared/game/date';
import { generatePuzzle } from '../src/shared/game/generator';
import { cwCost } from '../src/shared/game/grid';
import { computeScore, scoreBand } from '../src/shared/game/scoring';
import { nextHint } from '../src/shared/game/hint';
import { createLocalHint, createLocalInit } from '../src/client/localApi';
import type { PushRecord } from '../src/shared/types';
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

const P = (fallenCount: number, outcome: PushRecord['outcome']): PushRecord => ({ tapsSoFar: 0, fallenCount, outcome });
const W = P(16, 'win');
const B = (n: number) => P(n, 'chain_broke');

describe('scoring', () => {
  it('win formula', () => {
    const base = { status: 'won' as const, par: 15, totalDominoes: 16 };
    expect(computeScore({ ...base, taps: 15, pushes: [W], hintsUsed: 0 })).toBe(1000);
    expect(computeScore({ ...base, taps: 18, pushes: [W], hintsUsed: 0 })).toBe(850);
    expect(computeScore({ ...base, taps: 20, pushes: [B(4), W], hintsUsed: 1 })).toBe(500);
    expect(computeScore({ ...base, taps: 30, pushes: [B(4), B(5), W], hintsUsed: 3 })).toBe(300);
  });
  it('loss formula gives partial credit', () => {
    const base = { status: 'lost' as const, par: 15, totalDominoes: 16, taps: 20 };
    expect(computeScore({ ...base, pushes: [B(3), B(12), B(9)], hintsUsed: 0 })).toBe(190);
    expect(computeScore({ ...base, pushes: [B(3), P(15, 'gong_early'), B(2)], hintsUsed: 1 })).toBe(260);
    expect(computeScore({ ...base, pushes: [B(3), B(1), B(2)], hintsUsed: 0 })).toBe(50);
    expect(computeScore({ ...base, pushes: [B(1), B(1), B(1)], hintsUsed: 3 })).toBe(10);
  });
  it('every score is a bucket, every win beats every loss, never 0 when finished', () => {
    for (let total = 12; total <= 24; total++)
      for (let best = 1; best < total; best++)
        for (let h = 0; h <= MAX_HINTS; h++) {
          const lost = computeScore({ status: 'lost', taps: 30, par: 10, totalDominoes: total, pushes: [B(1), B(1), P(best, 'gong_early')], hintsUsed: h });
          expect(SCORE_BUCKETS).toContain(lost);
          expect(lost).toBeGreaterThanOrEqual(10);
          expect(lost).toBeLessThanOrEqual(290);
        }
    for (let taps = 10; taps < 60; taps++)
      for (let p = 1; p <= 3; p++)
        for (let h = 0; h <= MAX_HINTS; h++) {
          const pushes = [...Array.from({ length: p - 1 }, () => B(2)), W];
          const won = computeScore({ status: 'won', taps, par: 10, totalDominoes: 16, pushes, hintsUsed: h });
          expect(SCORE_BUCKETS).toContain(won);
          expect(won).toBeGreaterThanOrEqual(300);
        }
    expect(scoreBand(1000)).toBe('Perfect');
    expect(scoreBand(290)).toBe('Close');
    expect(scoreBand(0)).toBe('Tried');
  });
});

describe('hints', () => {
  it('following hints from the start always reaches a winning layout, never pointing at a locked domino', () => {
    let date = '2026-12-01';
    for (let i = 0; i < 60; i++) {
      const { puzzle, solution } = generatePuzzle(date);
      const locked = new Set(puzzle.dominoes.filter((d) => d.locked).map((d) => d.cell));
      const taps: number[] = [];
      for (let guard = 0; guard <= puzzle.dominoes.length; guard++) {
        const h = nextHint(puzzle, solution, taps);
        if (!h) break;
        expect(locked.has(h.cell)).toBe(false);
        const cur = applyTaps(puzzle, taps).get(h.cell)!;
        for (let k = 0; k < cwCost(cur, h.dir); k++) taps.push(h.cell);
      }
      expect(nextHint(puzzle, solution, taps)).toBeNull();
      expect(runChain(puzzle, applyTaps(puzzle, taps)).outcome).toBe('win');
      date = addDays(date, 1);
    }
  });
  it('gives no hint once the optimal taps are applied', () => {
    const { puzzle, solution } = generatePuzzle('2026-12-04');
    expect(nextHint(puzzle, solution, optimalTaps('2026-12-04').taps)).toBeNull();
  });
});


describe('local hint simulation', () => {
  it('serves the same one-cell hint contract without a Reddit backend', () => {
    const init = createLocalInit();
    const response = createLocalHint(init.puzzle.date, 0, []);
    expect(response.type).toBe('hint');
    expect(response.ok).toBe(true);
    expect(response.hint).not.toBeNull();
    expect(response.hint?.tapsSoFar).toBe(0);
    expect(response.hintsUsed).toBe(1);
    expect(response.play).toBeNull();
  });

  it('enforces the three-hint limit without persisting local progress', () => {
    const init = createLocalInit();
    const response = createLocalHint(init.puzzle.date, MAX_HINTS, []);
    expect(response.ok).toBe(false);
    expect(response.hint).toBeNull();
    expect(response.hintsUsed).toBe(MAX_HINTS);
    expect(response.play).toBeNull();
  });
});
