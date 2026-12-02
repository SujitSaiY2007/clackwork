// src/shared/game/scorecard.ts — spoiler-free scorecard text (comment body + clipboard).
import type { PlayRecord, PublicPuzzle } from '../types';
import { GAME_NAME, MAX_PUSHES } from './constants';
import { parLabel } from './scoring';

const BAR_LEN = 10;

/** One emoji bar per push: 🟩 for a winning push, 🟫 toppled share, ⬜ standing share, then the gong/miss marker. */
export function pushBar(fallenCount: number, total: number, won: boolean): string {
  if (won) return '🟩'.repeat(BAR_LEN) + ' 🔔';
  const filled = Math.min(BAR_LEN - 1, Math.floor((fallenCount / total) * BAR_LEN));
  return '🟫'.repeat(filled) + '⬜'.repeat(BAR_LEN - filled) + ' 💥';
}

export function buildScorecard(
  puzzle: PublicPuzzle,
  play: PlayRecord,
  percentile: number | null,
  streak: number
): string {
  const total = puzzle.dominoes.length;
  const won = play.status === 'won';
  const header = `**${GAME_NAME} #${puzzle.number}** · ${puzzle.difficultyLabel} · ${total} dominoes`;
  const bars = play.pushes.map((p) => pushBar(p.fallenCount, total, p.outcome === 'win'));
  const taps = play.taps.length;
  const hints = play.hints?.length ?? 0;
  const hintsText = hints === 0 ? '' : ` · 💡 ${hints} hint${hints > 1 ? 's' : ''}`;
  const best = play.pushes.reduce((m, push) => Math.max(m, push.fallenCount), 0);
  const summary = won
    ? `⛳ ${parLabel(taps, puzzle.par)} (${taps} taps, par ${puzzle.par}) · Push ${play.pushes.length}/${MAX_PUSHES}${hintsText} · ${play.score} pts`
    : `🪨 Best push ${best}/${total} toppled${hintsText} · ${play.score} pts`;
  const extras: string[] = [];
  if (percentile !== null) extras.push(`Beat ${percentile}% of players`);
  if (streak >= 2) extras.push(`🔥 ${streak}-day streak`);
  // Reddit markdown: two trailing spaces force line breaks inside one paragraph.
  return [header, ...bars, summary, ...(extras.length ? [extras.join(' · ')] : [])].join('  \n');
}
