// src/client/api.ts — the only place the client talks to the server.
import type {
  FlairResponse,
  GlobalStats,
  HintResponse,
  InitResponse,
  PushResponse,
  ShareCommentResponse,
  SyncResponse,
} from '../shared/types';
import { isLocalSimulation } from "./localMode";
import { createLocalHint, createLocalInit, createLocalStats } from "./localApi";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as { type?: string; message?: string } | null;
  if (!res.ok) {
    // /api/sync returns 409 with a SyncResponse body: hand it back to the caller.
    if (json?.type === 'sync') return json as T;
    throw new ApiError(res.status, json?.message ?? `HTTP ${res.status}`);
  }
  return json as T;
}

export const api = {
  init: () => isLocalSimulation ? Promise.resolve(createLocalInit()) : call<InitResponse>('GET', '/api/init'),
  sync: (date: string, taps: number[]) => call<SyncResponse>('POST', '/api/sync', { date, taps }),
  push: (date: string, pushIndex: number, taps: number[]) => call<PushResponse>('POST', '/api/push', { date, pushIndex, taps }),
  hint: (date: string, hintIndex: number, taps: number[]) => isLocalSimulation
    ? Promise.resolve(createLocalHint(date, hintIndex, taps))
    : call<HintResponse>('POST', '/api/hint', { date, hintIndex, taps }),
  stats: (date: string) => isLocalSimulation ? Promise.resolve(createLocalStats(date)) : call<GlobalStats>('GET', `/api/stats?date=${encodeURIComponent(date)}`),
  share: (date: string) => call<ShareCommentResponse>('POST', '/api/share', { date }),
  flair: (optIn: boolean) => call<FlairResponse>('POST', '/api/flair', { optIn }),
};
