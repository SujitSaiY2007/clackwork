// src/server/community.ts — comments and flair.
import { context, reddit } from '@devvit/web/server';
import { GAME_NAME } from '../shared/game/constants';
import type { UserStats } from '../shared/types';

export function flairTextFor(stats: UserStats): string {
  return stats.currentStreak >= 1 ? `🔔 ${GAME_NAME} · ${stats.currentStreak}-day streak` : `🔔 ${GAME_NAME}`;
}

/** Sets the user's subreddit flair. Never throws; returns the text set or null on failure. */
export async function applyStreakFlair(username: string, stats: UserStats): Promise<string | null> {
  const subredditName = context.subredditName;
  if (!subredditName) return null;
  const text = flairTextFor(stats);
  try {
    await reddit.setUserFlair({ subredditName, username, text, backgroundColor: '#7a4a21', textColor: 'light' });
    return text;
  } catch (err) {
    console.error('setUserFlair failed', err);
    return null;
  }
}

export async function clearStreakFlair(username: string): Promise<void> {
  const subredditName = context.subredditName;
  if (!subredditName) return;
  try {
    await reddit.removeUserFlair(subredditName, username);
  } catch (err) {
    console.error('removeUserFlair failed', err);
  }
}

/** Posts the scorecard as the user (requires the client to have called canRunAsUser first). */
export async function postScorecardComment(postId: `t3_${string}`, text: string): Promise<string> {
  const comment = await reddit.submitComment({ id: postId, text, runAs: 'USER' });
  return comment.url;
}
