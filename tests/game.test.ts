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
