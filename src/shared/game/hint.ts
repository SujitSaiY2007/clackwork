// src/shared/game/hint.ts — pure, deterministic. Production calls it server-side; local simulation reuses it in its opt-in mock.
import type { CellIndex, Dir, PublicPuzzle, Puzzle, PuzzleSolution } from '../types';
import { applyTaps } from './simulate';

/** First unlocked domino along the par path whose current direction differs from the solution; null if the layout already matches. */
export function nextHint(
  puzzle: Puzzle | PublicPuzzle,
  solution: PuzzleSolution,
  taps: readonly CellIndex[]
): { cell: CellIndex; dir: Dir } | null {
  const dirs = applyTaps(puzzle, taps);
  const locked = new Set(puzzle.dominoes.filter((d) => d.locked).map((d) => d.cell));
  for (const cell of solution.path) {
    if (cell === puzzle.gongCell || locked.has(cell)) continue;
    const target = solution.dirs[String(cell)];
    if (target === undefined) continue;
    if (dirs.get(cell) !== target) return { cell, dir: target };
  }
  return null;
}
