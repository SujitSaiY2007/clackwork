// src/shared/game/solver.ts — exact solver. Proves solvability and computes par.
import type { CellIndex, Dir, Domino } from '../types';
import { cwCost, dirBetween, step } from './grid';

export interface SolveInput {
  cols: number;
  rows: number;
  startCell: CellIndex;
  gongCell: CellIndex;
  dominoes: readonly Domino[];
  nodeCap: number;
  solutionCap: number;
}

export interface SolveResult {
  /** False if the node cap or solution cap was hit (par is then unproven and the attempt is rejected). */
  complete: boolean;
  /** Number of winning paths. 0 = unsolvable. */
  solutionCount: number;
  /** Minimum total clockwise taps over all winning paths; -1 if unsolvable. */
  par: number;
  /** One optimal path: domino cells in topple order followed by the gong cell. */
  bestPath: CellIndex[];
  nodes: number;
}

/**
 * Enumerates every Hamiltonian path over the domino cells that starts at startCell,
 * respects locked directions, and ends on a domino orthogonally adjacent to the gong
 * whose final direction points at the gong. Cost of a path = sum of cwCost(start dir, required dir).
 */
export function solve(input: SolveInput): SolveResult {
  const { cols, rows, startCell, gongCell, dominoes, nodeCap, solutionCap } = input;
  const n = dominoes.length;
  const idxOf = new Map<CellIndex, number>();
  dominoes.forEach((d, i) => idxOf.set(d.cell, i));

  // Adjacency between dominoes (by domino index), plus whether each domino touches the gong.
  const neigh: number[][] = dominoes.map(() => []);
  const touchesGong: boolean[] = dominoes.map(() => false);
  dominoes.forEach((d, i) => {
    for (let k = 0 as Dir; k < 4; k = (k + 1) as Dir) {
      const nb = step(d.cell, k, cols, rows);
      if (nb === -1) continue;
      if (nb === gongCell) touchesGong[i] = true;
      const j = idxOf.get(nb);
      if (j !== undefined) neigh[i]!.push(j);
    }
  });

  const visited = new Array<boolean>(n).fill(false);
  const path: number[] = [];
  let nodes = 0;
  let aborted = false;
  let count = 0;
  let best = Infinity;
  let bestPath: CellIndex[] = [];

  // Cost to leave domino i toward cell `to`; Infinity if forbidden by a lock.
  const leaveCost = (i: number, to: CellIndex): number => {
    const d = dominoes[i]!;
    const need = dirBetween(d.cell, to, cols);
    if (need === -1) return Infinity;
    if (d.locked) return d.dir === need ? 0 : Infinity;
    return cwCost(d.dir, need);
  };

  // Prune: unvisited dominoes must be reachable from `cur` through unvisited dominoes,
  // and at most one unvisited domino may be a dead end (it must then be the final domino).
  const feasible = (cur: number, remaining: number): boolean => {
    if (remaining === 0) return true;
    const seen = new Array<boolean>(n).fill(false);
    const stack = [cur];
    seen[cur] = true;
    let reached = 0;
    while (stack.length) {
      const x = stack.pop()!;
      for (const y of neigh[x]!) {
        if (!visited[y] && !seen[y]) {
          seen[y] = true;
          reached++;
          stack.push(y);
        }
      }
    }
    if (reached !== remaining) return false;
    let deadEnds = 0;
    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      let free = 0;
      for (const y of neigh[i]!) if (!visited[y] || y === cur) free++;
      if (free <= 1) {
        if (!touchesGong[i]) return false; // a dead end that cannot ring the gong
        deadEnds++;
        if (deadEnds > 1) return false;
      }
    }
    return true;
  };

  const dfs = (cur: number, cost: number, remaining: number): void => {
    if (aborted) return;
    nodes++;
    if (nodes > nodeCap) {
      aborted = true;
      return;
    }
    if (remaining === 0) {
      if (!touchesGong[cur]) return;
      const c = leaveCost(cur, gongCell);
      if (c === Infinity) return;
      count++;
      const total = cost + c;
      if (total < best) {
        best = total;
        bestPath = [...path.map((i) => dominoes[i]!.cell), gongCell];
      }
      if (count >= solutionCap) aborted = true;
      return;
    }
    for (const nx of neigh[cur]!) {
      if (visited[nx]) continue;
      const c = leaveCost(cur, dominoes[nx]!.cell);
      if (c === Infinity) continue;
      visited[nx] = true;
      path.push(nx);
      if (feasible(nx, remaining - 1)) dfs(nx, cost + c, remaining - 1);
      path.pop();
      visited[nx] = false;
      if (aborted) return;
    }
  };

  const s = idxOf.get(startCell);
  if (s === undefined) return { complete: true, solutionCount: 0, par: -1, bestPath: [], nodes };
  visited[s] = true;
  path.push(s);
  if (feasible(s, n - 1)) dfs(s, 0, n - 1);

  // Hitting either cap makes par unproven, so the generator must reject the attempt.
  return {
    complete: !aborted,
    solutionCount: count,
    par: count > 0 ? best : -1,
    bestPath,
    nodes,
  };
}
