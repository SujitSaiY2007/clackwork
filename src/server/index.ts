// src/server/index.ts — Express app served by Devvit.
import express, { type Request, type Response } from 'express';
import { context, createServer, getServerPort, redis } from '@devvit/web/server';
import type { UiResponse } from '@devvit/web/shared';
import { MAX_PUSHES } from '../shared/game/constants';
import { isValidDateString, utcDateString } from '../shared/game/date';
import { computeScore } from '../shared/game/scoring';
import { buildScorecard } from '../shared/game/scorecard';
import { applyTaps, runChain } from '../shared/game/simulate';
import type {
  ErrorResponse,
  FlairRequest,
  FlairResponse,
  GlobalStats,
  InitResponse,
  PlayRecord,
  Puzzle,
  PushRequest,
  PushResponse,
  ShareCommentRequest,
  ShareCommentResponse,
  SyncRequest,
  SyncResponse,
} from '../shared/types';
import { applyStreakFlair, clearStreakFlair, postScorecardComment } from './community';
import { K } from './keys';
import { ensureDailyPost } from './posts';
import { getPuzzle, toPublic } from './puzzleStore';
import { getGlobalStats, getUserStats, recordFinish, saveUserStats } from './statsStore';

const MAX_TAPS = 400;

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.text());

function fail(res: Response, status: number, message: string): void {
  const body: ErrorResponse = { type: 'error', status, message };
  res.status(status).json(body);
}

/** The puzzle date for the current post: postData.date → post:{id}:date → today (UTC). */
async function resolvePostDate(): Promise<string> {
  const fromData = context.postData?.date;
  if (isValidDateString(fromData)) return fromData;
  if (context.postId) {
    const stored = await redis.get(K.postDate(context.postId));
    if (isValidDateString(stored)) return stored;
  }
  return utcDateString();
}

async function readPlay(userId: string, date: string): Promise<PlayRecord | null> {
  const raw = await redis.get(K.play(userId, date));
  return raw ? (JSON.parse(raw) as PlayRecord) : null;
}

function newPlay(date: string): PlayRecord {
  return { date, taps: [], pushes: [], status: 'playing', score: 0, startedAt: Date.now(), finishedAt: null, commented: false };
}

/** True when `next` equals `prev` followed by zero or more taps, every one on an unlocked domino. */
function isValidExtension(puzzle: Puzzle, prev: readonly number[], next: unknown): next is number[] {
  if (!Array.isArray(next) || next.length < prev.length || next.length > MAX_TAPS) return false;
  for (let i = 0; i < prev.length; i++) if (next[i] !== prev[i]) return false;
  const tappable = new Set(puzzle.dominoes.filter((d) => !d.locked).map((d) => d.cell));
  for (let i = prev.length; i < next.length; i++) if (!tappable.has(next[i] as number)) return false;
  return true;
}

// ---------------- Client API ----------------

app.get('/api/init', async (_req: Request, res: Response) => {
  try {
    const date = await resolvePostDate();
    const { puzzle, solution } = await getPuzzle(date);
    const userId = context.userId;
    const play = userId ? await readPlay(userId, date) : null;
    const finished = play !== null && play.status !== 'playing';
    const body: InitResponse = {
      type: 'init',
      puzzle: toPublic(puzzle),
      username: context.username ?? null,
      loggedIn: Boolean(userId),
      isToday: date === utcDateString(),
      play,
      stats: userId ? await getUserStats(userId) : null,
      global: finished ? await getGlobalStats(date, play.score) : null,
      solution: finished ? solution : null,
    };
    res.json(body);
  } catch (err) {
    console.error('init failed', err);
    fail(res, 500, 'Could not load today’s puzzle.');
  }
});

app.post('/api/sync', async (req: Request, res: Response) => {
  const userId = context.userId;
  if (!userId) return fail(res, 401, 'Log in to save progress.');
  const { date, taps } = req.body as SyncRequest;
  if (!isValidDateString(date)) return fail(res, 400, 'Bad date.');
  const { puzzle } = await getPuzzle(date);
  const play = (await readPlay(userId, date)) ?? newPlay(date);
  if (play.status !== 'playing') return fail(res, 409, 'Game already finished.');
  if (!isValidExtension(puzzle, play.taps, taps)) {
    const body: SyncResponse = { type: 'sync', ok: false, play };
    return res.status(409).json(body);
  }
  play.taps = taps;
  await redis.set(K.play(userId, date), JSON.stringify(play));
  const body: SyncResponse = { type: 'sync', ok: true, play };
  res.json(body);
});

app.post('/api/push', async (req: Request, res: Response) => {
  const userId = context.userId;
  if (!userId) return fail(res, 401, 'Log in to save progress.');
  const { date, taps, pushIndex } = req.body as PushRequest;
  if (!isValidDateString(date) || !Number.isInteger(pushIndex) || pushIndex < 0) return fail(res, 400, 'Bad request.');
  const { puzzle, solution } = await getPuzzle(date);
  const play = (await readPlay(userId, date)) ?? newPlay(date);

  // Idempotent retry: this push was already recorded (e.g. the response was lost). Replay it, change nothing.
  if (pushIndex < play.pushes.length) {
    const recordedTaps = play.taps.slice(0, play.pushes[pushIndex]!.tapsSoFar);
    const finished = play.status !== 'playing';
    const replay: PushResponse = {
      type: 'push',
      chain: runChain(puzzle, applyTaps(puzzle, recordedTaps)),
      play,
      stats: finished ? await getUserStats(userId) : null,
      global: finished ? await getGlobalStats(date, play.score) : null,
      solution: finished ? solution : null,
    };
    return res.json(replay);
  }
  if (pushIndex > play.pushes.length) return fail(res, 409, 'Push out of sync. Reload the post.');
  if (play.status !== 'playing') return fail(res, 409, 'Game already finished.');
  if (!isValidExtension(puzzle, play.taps, taps)) return fail(res, 409, 'Tap log out of sync. Reload the post.');

  play.taps = taps;
  const chain = runChain(puzzle, applyTaps(puzzle, taps));
  play.pushes.push({ tapsSoFar: taps.length, fallenCount: chain.fallen.length, outcome: chain.outcome });
  if (chain.outcome === 'win') play.status = 'won';
  else if (play.pushes.length >= MAX_PUSHES) play.status = 'lost';

  let stats = null;
  let global: GlobalStats | null = null;
  if (play.status !== 'playing') {
    play.finishedAt = Date.now();
    play.score = computeScore(play.status, taps.length, puzzle.par, play.pushes.length);
    await redis.set(K.play(userId, date), JSON.stringify(play));
    stats = await recordFinish(userId, play, puzzle.par);
    global = await getGlobalStats(date, play.score);
    if (stats.flairOptIn && context.username && play.status === 'won' && date === utcDateString()) {
      await applyStreakFlair(context.username, stats);
    }
  } else {
    await redis.set(K.play(userId, date), JSON.stringify(play));
  }
  const body: PushResponse = {
    type: 'push',
    chain,
    play,
    stats,
    global,
    solution: play.status !== 'playing' ? solution : null,
  };
  res.json(body);
});

app.get('/api/stats', async (req: Request, res: Response) => {
  const date = String(req.query.date ?? '');
  if (!isValidDateString(date)) return fail(res, 400, 'Bad date.');
  const userId = context.userId;
  const play = userId ? await readPlay(userId, date) : null;
  const myScore = play && play.status !== 'playing' ? play.score : null;
  res.json(await getGlobalStats(date, myScore));
});

app.post('/api/share', async (req: Request, res: Response) => {
  const userId = context.userId;
  const postId = context.postId;
  if (!userId || !postId) return fail(res, 401, 'Log in to comment.');
  const { date } = req.body as ShareCommentRequest;
  if (!isValidDateString(date)) return fail(res, 400, 'Bad date.');
  const play = await readPlay(userId, date);
  if (!play || play.status === 'playing') return fail(res, 409, 'Finish the puzzle first.');
  if (play.commented) {
    const body: ShareCommentResponse = { type: 'share', ok: false, commentUrl: null, message: 'You already shared today’s scorecard.' };
    return res.json(body);
  }
  const { puzzle } = await getPuzzle(date);
  const [global, stats] = await Promise.all([getGlobalStats(date, play.score), getUserStats(userId)]);
  const text = buildScorecard(toPublic(puzzle), play, global.percentile, stats.currentStreak);
  try {
    const url = await postScorecardComment(postId, text);
    play.commented = true;
    await redis.set(K.play(userId, date), JSON.stringify(play));
    const body: ShareCommentResponse = { type: 'share', ok: true, commentUrl: url, message: 'Scorecard posted!' };
    res.json(body);
  } catch (err) {
    console.error('submitComment failed', err);
    const body: ShareCommentResponse = { type: 'share', ok: false, commentUrl: null, message: 'Could not post the comment. Scorecard copied instead.' };
    res.json(body);
  }
});

app.post('/api/flair', async (req: Request, res: Response) => {
  const userId = context.userId;
  const username = context.username;
  if (!userId || !username) return fail(res, 401, 'Log in to wear a flair.');
  const { optIn } = req.body as FlairRequest;
  const stats = await getUserStats(userId);
  stats.flairOptIn = Boolean(optIn);
  await saveUserStats(userId, stats);
  let flairText: string | null = null;
  if (stats.flairOptIn) flairText = await applyStreakFlair(username, stats);
  else await clearStreakFlair(username);
  const ok = !stats.flairOptIn || flairText !== null;
  const body: FlairResponse = {
    type: 'flair',
    ok,
    flairText,
    message: !ok ? 'Flair could not be set in this community.' : stats.flairOptIn ? 'Streak flair on!' : 'Streak flair removed.',
  };
  res.json(body);
});

// ---------------- Internal (scheduler, triggers, menu) ----------------

app.post('/internal/scheduler/daily-post', async (_req: Request, res: Response) => {
  try {
    const result = await ensureDailyPost();
    console.log('daily-post', result);
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('daily-post failed', err);
    res.status(500).json({ status: 'error' });
  }
});

app.post('/internal/on-app-install', async (_req: Request, res: Response) => {
  try {
    await ensureDailyPost();
  } catch (err) {
    console.error('install post failed', err);
  }
  res.json({});
});

app.post('/internal/menu/post-create', async (_req: Request, res: Response) => {
  try {
    const result = await ensureDailyPost();
    const body: UiResponse = result.url
      ? { navigateTo: result.url, showToast: result.created ? 'Today’s Clackwork posted!' : 'Today’s post already exists.' }
      : { showToast: 'Post is being created, try again in a moment.' };
    res.json(body);
  } catch (err) {
    console.error('menu post-create failed', err);
    const body: UiResponse = { showToast: 'Could not create the post.' };
    res.json(body);
  }
});

const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
