// src/server/statsStore.ts
import { redis } from '@devvit/web/server';
import { SCORE_BUCKETS } from '../shared/game/constants';
import { addDays, utcDateString } from '../shared/game/date';
import type { GlobalStats, PlayRecord, UserStats } from '../shared/types';
import { K } from './keys';

const EMPTY_STATS: UserStats = { currentStreak: 0, maxStreak: 0, played: 0, wins: 0, lastWonDate: '', flairOptIn: false };

/** Reads stats and applies streak decay: a streak survives only if the last win was today or yesterday (UTC). */
export async function getUserStats(userId: string): Promise<UserStats> {
  const h = await redis.hGetAll(K.stats(userId));
  if (!h || Object.keys(h).length === 0) return { ...EMPTY_STATS };
  const today = utcDateString();
  const s: UserStats = {
    currentStreak: Number(h.currentStreak ?? 0),
    maxStreak: Number(h.maxStreak ?? 0),
    played: Number(h.played ?? 0),
    wins: Number(h.wins ?? 0),
    lastWonDate: h.lastWonDate ?? '',
    flairOptIn: h.flairOptIn === '1',
  };
  if (s.lastWonDate !== today && s.lastWonDate !== addDays(today, -1)) s.currentStreak = 0;
  return s;
}

export async function saveUserStats(userId: string, s: UserStats): Promise<void> {
  await redis.hSet(K.stats(userId), {
    currentStreak: String(s.currentStreak),
    maxStreak: String(s.maxStreak),
    played: String(s.played),
    wins: String(s.wins),
    lastWonDate: s.lastWonDate,
    flairOptIn: s.flairOptIn ? '1' : '0',
  });
}

/** Called exactly once per user per date, when the play record first becomes won/lost. */
export async function recordFinish(userId: string, play: PlayRecord, par: number): Promise<UserStats> {
  const today = utcDateString();
  const isToday = play.date === today;
  const s = await getUserStats(userId); // already decayed
  s.played += 1;
  if (play.status === 'won') {
    s.wins += 1;
    if (isToday) {
      s.currentStreak = s.lastWonDate === addDays(today, -1) ? s.currentStreak + 1 : s.lastWonDate === today ? s.currentStreak : 1;
      s.lastWonDate = today;
      s.maxStreak = Math.max(s.maxStreak, s.currentStreak);
    }
  } else if (isToday) {
    s.currentStreak = 0;
  }
  await saveUserStats(userId, s);

  // Global aggregates.
  await redis.zAdd(K.scores(play.date), { member: userId, score: play.score });
  await redis.hIncrBy(K.hist(play.date), String(play.score), 1);
  await redis.hIncrBy(K.agg(play.date), 'players', 1);
  if (play.status === 'won') {
    await redis.hIncrBy(K.agg(play.date), 'wins', 1);
    if (play.taps.length === par && (play.hints?.length ?? 0) === 0) await redis.hIncrBy(K.agg(play.date), 'parHits', 1);
  }
  return s;
}

/** Percentile = % of players with a strictly lower score + half of the ties (excluding self), rounded. */
export async function getGlobalStats(date: string, myScore: number | null): Promise<GlobalStats> {
  const [histRaw, agg] = await Promise.all([redis.hGetAll(K.hist(date)), redis.hGetAll(K.agg(date))]);
  const histogram: Record<string, number> = {};
  for (const b of SCORE_BUCKETS) histogram[String(b)] = Number(histRaw?.[String(b)] ?? 0);
  const players = Number(agg?.players ?? 0);
  const wins = Number(agg?.wins ?? 0);
  const parHits = Number(agg?.parHits ?? 0);
  let percentile: number | null = null;
  if (myScore !== null) {
    if (players <= 1) percentile = 100;
    else {
      let lower = 0;
      for (const b of SCORE_BUCKETS) if (b < myScore) lower += histogram[String(b)]!;
      const tiesExcludingMe = Math.max(0, (histogram[String(myScore)] ?? 0) - 1);
      percentile = Math.round(((lower + tiesExcludingMe / 2) / (players - 1)) * 100);
    }
  }
  return { date, players, wins, histogram, parPercent: wins > 0 ? Math.round((parHits / wins) * 100) : 0, percentile };
}
