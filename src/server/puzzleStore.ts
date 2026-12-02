// src/server/puzzleStore.ts
import { redis } from '@devvit/web/server';
import { generatePuzzle } from '../shared/game/generator';
import type { Puzzle, PublicPuzzle, PuzzleSolution } from '../shared/types';
import { K } from './keys';

/** Returns the cached puzzle for `date`, generating and caching it on first use. Deterministic for a date. */
export async function getPuzzle(date: string): Promise<{ puzzle: Puzzle; solution: PuzzleSolution }> {
  const [p, s] = await redis.mGet([K.puzzle(date), K.solution(date)]);
  if (p && s) return { puzzle: JSON.parse(p) as Puzzle, solution: JSON.parse(s) as PuzzleSolution };
  const gen = generatePuzzle(date);
  await redis.mSet({ [K.puzzle(date)]: JSON.stringify(gen.puzzle), [K.solution(date)]: JSON.stringify(gen.solution) });
  return gen;
}

export function toPublic(p: Puzzle): PublicPuzzle {
  const { attempt: _attempt, ...pub } = p;
  return pub;
}
