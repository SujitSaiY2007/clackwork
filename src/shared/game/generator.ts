// src/shared/game/generator.ts — deterministic daily puzzle generator.
import type { CellIndex, Dir, Domino, Puzzle, PuzzleSolution } from '../types';
import {
  BOARD_COLS,
  BOARD_ROWS,
  DIFFICULTY,
  MAX_GENERATOR_ATTEMPTS,
  SOLUTION_COUNT_CAP,
  SOLVER_NODE_CAP,
} from './constants';
import { puzzleNumber, weekdayMon0 } from './date';
import { colOf, dirBetween, rowOf, step } from './grid';
import { Rng } from './rng';
import { applyTaps, runChain } from './simulate';
import { solve } from './solver';

export interface GeneratedPuzzle {
  puzzle: Puzzle;
  solution: PuzzleSolution;
}

const ALL_DIRS: readonly Dir[] = [0, 1, 2, 3];

/** Self-avoiding walk that prefers hugging already-visited cells (creates folds, i.e. real choices). */
function compactWalk(rng: Rng, length: number, cols: number, rows: number): CellIndex[] | null {
  const start = rng.int(cols * rows);
  const walk: CellIndex[] = [start];
  const used = new Set<CellIndex>([start]);
  while (walk.length < length) {
    const cur = walk[walk.length - 1]!;
    const options: CellIndex[] = [];
    const weights: number[] = [];
    for (const d of ALL_DIRS) {
      const nb = step(cur, d, cols, rows);
      if (nb === -1 || used.has(nb)) continue;
      let touching = 0;
      for (const d2 of ALL_DIRS) {
        const nb2 = step(nb, d2, cols, rows);
        if (nb2 !== -1 && nb2 !== cur && used.has(nb2)) touching++;
      }
      options.push(nb);
      weights.push(1 + 4 * touching);
    }
    if (options.length === 0) return null;
    const pick = options[rng.weighted(weights)]!;
    walk.push(pick);
    used.add(pick);
  }
  return walk;
}

export function generatePuzzle(date: string): GeneratedPuzzle {
  const weekday = weekdayMon0(date);
  const cfg = DIFFICULTY[weekday]!;
  const cols = BOARD_COLS;
  const rows = BOARD_ROWS;

  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    const rng = new Rng(`clackwork:${date}:${attempt}`);

    // 1. Lay a hidden solution path of `cfg.dominoes` cells.
    const rawWalk = compactWalk(rng, cfg.dominoes, cols, rows);
    if (!rawWalk) continue;
    const rawUsed = new Set(rawWalk);

    // 2. Place the gong on a free neighbor of the last cell (random among free neighbors).
    const rawLast = rawWalk[rawWalk.length - 1]!;
    const gongOptions = ALL_DIRS.map((d) => step(rawLast, d, cols, rows)).filter((c) => c !== -1 && !rawUsed.has(c));
    if (gongOptions.length === 0) continue;
    const rawGong = gongOptions[rng.int(gongOptions.length)]!;

    // 2b. Translate the whole layout (walk + gong) so its bounding box is centered on the board.
    const all = [...rawWalk, rawGong];
    const rs = all.map((c) => rowOf(c, cols));
    const cs = all.map((c) => colOf(c, cols));
    const minR = Math.min(...rs);
    const minC = Math.min(...cs);
    const dR = Math.floor((rows - (Math.max(...rs) - minR + 1)) / 2) - minR;
    const dC = Math.floor((cols - (Math.max(...cs) - minC + 1)) / 2) - minC;
    const shift = (c: CellIndex): CellIndex => (rowOf(c, cols) + dR) * cols + (colOf(c, cols) + dC);
    const walk = rawWalk.map(shift);
    const gongCell = shift(rawGong);

    // 3. Solution direction of each walk cell.
    const solDirs: Dir[] = walk.map((cell, i) => {
      const next = i + 1 < walk.length ? walk[i + 1]! : gongCell;
      return dirBetween(cell, next, cols) as Dir;
    });

    // 4. Lock `cfg.locked` dominoes (never the start domino) at their solution direction.
    const lockable = rng.shuffle(walk.slice(1).map((_, i) => i + 1));
    const lockedIdx = new Set(lockable.slice(0, cfg.locked));

    // 5. Scramble exactly `cfg.scrambled` unlocked dominoes by +1, +2 or +3 clockwise quarter turns.
    //    Every other domino starts at its solution direction.
    const scramblable = rng.shuffle(walk.map((_, i) => i).filter((i) => !lockedIdx.has(i)));
    const scrambledIdx = new Set(scramblable.slice(0, cfg.scrambled));
    const dominoes: Domino[] = walk.map((cell, i) => {
      let dir = solDirs[i]!;
      if (scrambledIdx.has(i)) dir = ((dir + 1 + rng.int(3)) % 4) as Dir;
      return { cell, dir, locked: lockedIdx.has(i) };
    });

    // 6. Reject if already solved before any tap.
    const startCell = walk[0]!;
    const base = {
      date,
      number: puzzleNumber(date),
      weekday,
      difficultyLabel: cfg.label,
      cols,
      rows,
      startCell,
      gongCell,
      dominoes,
    };
    if (runChain({ ...base, par: 0, solutionCount: 0 }, applyTaps({ ...base, par: 0, solutionCount: 0 }, [])).outcome === 'win') continue;

    // 7. Exact solve: proves solvability and gives par.
    const res = solve({ cols, rows, startCell, gongCell, dominoes, nodeCap: SOLVER_NODE_CAP, solutionCap: SOLUTION_COUNT_CAP });
    if (!res.complete || res.solutionCount === 0) continue;
    if (res.par < cfg.minPar || res.par > cfg.maxPar) continue;

    // 8. Build the solution and verify it by simulation (belt and braces).
    const dirs: Record<string, Dir> = {};
    for (let i = 0; i < res.bestPath.length - 1; i++) {
      dirs[String(res.bestPath[i]!)] = dirBetween(res.bestPath[i]!, res.bestPath[i + 1]!, cols) as Dir;
    }
    // Publish dominoes sorted by cell index so the walk order (a spoiler) is never sent to clients.
    const published = [...dominoes].sort((a, b) => a.cell - b.cell);
    const puzzle: Puzzle = { ...base, dominoes: published, par: res.par, solutionCount: res.solutionCount, attempt };
    const solvedMap = new Map<CellIndex, Dir>(Object.entries(dirs).map(([k, v]) => [Number(k), v]));
    if (runChain(puzzle, solvedMap).outcome !== 'win') continue;

    return { puzzle, solution: { dirs, path: res.bestPath } };
  }
  throw new Error(`generatePuzzle: no valid puzzle for ${date} after ${MAX_GENERATOR_ATTEMPTS} attempts`);
}
