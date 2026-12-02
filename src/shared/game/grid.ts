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
