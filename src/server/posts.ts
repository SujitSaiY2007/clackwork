// src/server/posts.ts
import { context, reddit, redis } from '@devvit/web/server';
import { GAME_NAME } from '../shared/game/constants';
import { prettyDate, puzzleNumber, utcDateString } from '../shared/game/date';
import { K } from './keys';
import { getPuzzle } from './puzzleStore';

export interface CreatedPost {
  postId: string;
  url: string;
  created: boolean;
}

/**
 * Idempotently creates the daily post for `date` (default: today UTC).
 * A second call for the same date returns the existing post instead of creating a duplicate.
 */
export async function ensureDailyPost(date: string = utcDateString()): Promise<CreatedPost> {
  const existing = await redis.get(K.postId(date));
  if (existing && existing !== 'pending') {
    const post = await reddit.getPostById(existing as `t3_${string}`);
    return { postId: existing, url: post.url, created: false };
  }
  // Claim the slot for 2 minutes. If another invocation holds it, report without creating.
  // A crashed claim expires on its own, so the next cron/menu call can retry.
  if (existing === 'pending') return { postId: '', url: '', created: false };
  const claimed = await redis.set(K.postId(date), 'pending', { nx: true, expiration: new Date(Date.now() + 120_000) });
  if (!claimed) return { postId: '', url: '', created: false };
  try {
    const { puzzle } = await getPuzzle(date); // generate + cache before anyone opens the post
    const subredditName = context.subredditName;
    if (!subredditName) throw new Error('subredditName missing from context');
    const post = await reddit.submitCustomPost({
      subredditName,
      title: `${GAME_NAME} #${puzzleNumber(date)} · ${prettyDate(date)} · ${puzzle.difficultyLabel}`,
      entry: 'default',
      postData: { date },
      textFallback: { text: `${GAME_NAME} #${puzzleNumber(date)}: open this post in the Reddit app or new Reddit to play.` },
    });
    await redis.set(K.postId(date), post.id);
    await redis.set(K.postDate(post.id), date);
    return { postId: post.id, url: post.url, created: true };
  } catch (err) {
    await redis.del(K.postId(date)); // release the claim so a retry can succeed
    throw err;
  }
}
