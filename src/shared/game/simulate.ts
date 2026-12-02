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
