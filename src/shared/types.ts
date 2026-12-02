// src/shared/types.ts — shared by client and server. No runtime imports.

/** 0 = North (up), 1 = East (right), 2 = South (down), 3 = West (left). One tap rotates +1 (clockwise). */
export type Dir = 0 | 1 | 2 | 3;

/** Cell index on the board: index = row * BOARD_COLS + col. */
export type CellIndex = number;

export interface Domino {
  cell: CellIndex;
  /** Direction the domino faces at the start of the day (before any player tap). */
  dir: Dir;
  /** Locked dominoes are pre-set correctly and cannot be rotated. */
  locked: boolean;
}

export interface Puzzle {
  /** UTC date string YYYY-MM-DD. */
  date: string;
  /** 1-based puzzle number. #1 = EPOCH_DATE. */
  number: number;
  /** 0 = Monday ... 6 = Sunday (UTC). */
  weekday: number;
  difficultyLabel: string;
  cols: number;
  rows: number;
  /** Cell of the domino the player pushes (the start domino). */
  startCell: CellIndex;
  gongCell: CellIndex;
  /** All dominoes (including the start domino), sorted ascending by cell index. Never in solution order. */
  dominoes: Domino[];
  /** Minimum possible number of taps to make a winning layout (exact, proven by the solver). */
  par: number;
  /** Number of distinct winning paths (capped at SOLUTION_COUNT_CAP). */
  solutionCount: number;
  /** Generator attempt that produced this puzzle (debug only). */
  attempt: number;
}

/** Puzzle as sent to the client: identical to Puzzle but without solution data. */
export type PublicPuzzle = Omit<Puzzle, 'attempt'>;

/** Server-only: one optimal solution, stored separately, revealed after the game ends. */
export interface PuzzleSolution {
  /** Final direction for every domino, keyed by cell index (as string in JSON). */
  dirs: Record<string, Dir>;
  /** Cells in topple order, ending with the gong cell. */
  path: CellIndex[];
}

export type PushOutcome = 'win' | 'gong_early' | 'chain_broke';

export interface ChainResult {
  /** Cells that fell, in order (start cell first). */
  fallen: CellIndex[];
  /** Cell the last fallen domino struck (gong cell, empty cell, fallen domino, or -1 if off-board). */
  strikeCell: CellIndex;
  gongRang: boolean;
  outcome: PushOutcome;
  /** fallen.length / total dominoes, 0..1. */
  fraction: number;
}

export type GameStatus = 'playing' | 'won' | 'lost';

export interface PushRecord {
  /** Number of taps made before this push (cumulative since start of day). */
  tapsSoFar: number;
  fallenCount: number;
  outcome: PushOutcome;
}

/** One hint the player used: the domino to fix and the direction it should face. */
export interface HintRecord {
  cell: CellIndex;
  dir: Dir;
  /** Tap-log length when the hint was given. */
  tapsSoFar: number;
}

export interface HintRequest {
  date: string;
  /** Number of hints the client believes were already used (0 for the first). Makes retries idempotent. */
  hintIndex: number;
  /** Full tap log since the start of the day; must extend the stored log. */
  taps: CellIndex[];
}

export interface HintResponse {
  type: 'hint';
  ok: boolean;
  /** null when no hint was given (layout already wins, or none left). */
  hint: HintRecord | null;
  hintsUsed: number;
  message: string;
  /** Null when logged out. */
  play: PlayRecord | null;
}

/** Authoritative per-user per-day play record (Redis JSON). */
export interface PlayRecord {
  date: string;
  /** Every tap in order, as cell indices. */
  taps: CellIndex[];
  pushes: PushRecord[];
  /** Hints used today, in order. Older records may lack this field; treat missing as []. */
  hints: HintRecord[];
  status: GameStatus;
  score: number;
  /** Epoch ms of first tap or push. */
  startedAt: number;
  finishedAt: number | null;
  commented: boolean;
}

export interface UserStats {
  currentStreak: number;
  maxStreak: number;
  played: number;
  wins: number;
  /** YYYY-MM-DD of last day won ON its own day, '' if never. */
  lastWonDate: string;
  flairOptIn: boolean;
}

export interface GlobalStats {
  date: string;
  players: number;
  wins: number;
  /** Count of players per score bucket. Keys are score values as strings: '0','100','150',...,'1000'. */
  histogram: Record<string, number>;
  /** Percent of winners who hit par exactly, 0..100 integer. */
  parPercent: number;
  /** This user's percentile 0..100 integer (percent of players with a strictly lower score, plus half of ties). null if not finished. */
  percentile: number | null;
}

// ---------- API contracts ----------

export interface InitResponse {
  type: 'init';
  puzzle: PublicPuzzle;
  /** Null when logged out. */
  username: string | null;
  loggedIn: boolean;
  /** True when this post's puzzle date equals today's UTC date (streak-eligible). */
  isToday: boolean;
  play: PlayRecord | null;
  stats: UserStats | null;
  /** Present only when play.status !== 'playing'. */
  global: GlobalStats | null;
  /** Present only when play.status !== 'playing'. */
  solution: PuzzleSolution | null;
}

/** Debounced save of the tap log (so a reload never loses or refunds taps). */
export interface SyncRequest {
  date: string;
  /** Full tap log since the start of the day; must extend the stored log. */
  taps: CellIndex[];
}
export interface SyncResponse {
  type: 'sync';
  /** false → the server rejected the log; client must adopt `play.taps`. */
  ok: boolean;
  play: PlayRecord;
}

export interface PushRequest {
  date: string;
  /** Number of pushes the client believes were already made (0 for the first push). Makes retries idempotent. */
  pushIndex: number;
  /** Full tap log since the start of the day; server checks it extends its own log. */
  taps: CellIndex[];
}
export interface PushResponse {
  type: 'push';
  chain: ChainResult;
  play: PlayRecord;
  /** Present when the game just ended (won or lost). */
  stats: UserStats | null;
  global: GlobalStats | null;
  solution: PuzzleSolution | null;
}

export interface ShareCommentRequest {
  date: string;
}
export interface ShareCommentResponse {
  type: 'share';
  ok: boolean;
  commentUrl: string | null;
  message: string;
}

export interface FlairRequest {
  optIn: boolean;
}
export interface FlairResponse {
  type: 'flair';
  ok: boolean;
  flairText: string | null;
  message: string;
}

export interface ErrorResponse {
  type: 'error';
  status: number;
  message: string;
}
