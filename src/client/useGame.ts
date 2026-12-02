import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { MAX_HINTS, MAX_PUSHES } from "../shared/game/constants";
import { cwCost } from "../shared/game/grid";
import { computeScore } from "../shared/game/scoring";
import { applyTaps, runChain } from "../shared/game/simulate";
import type {
  ChainResult, GameStatus, GlobalStats, HintRecord, HintResponse, InitResponse, PlayRecord, PublicPuzzle,
  PuzzleSolution, PushRecord, PushResponse, UserStats,
} from "../shared/types";
import { ApiError, api } from "./api";
import { sfx, unlockAudio } from "./audio";
import { showToast } from "./platform";

type Phase = "loading" | "error" | "tutorial" | "playing" | "animating" | "finished";

interface GameState {
  phase: Phase;
  errorMessage: string | null;
  init: InitResponse | null;
  puzzle: PublicPuzzle | null;
  taps: number[];
  turns: Record<number, number>;
  pushes: PushRecord[];
  hints: HintRecord[];
  hintPending: boolean;
  status: GameStatus;
  score: number;
  lastChain: ChainResult | null;
  fallen: Set<number>;
  stats: UserStats | null;
  global: GlobalStats | null;
  solution: PuzzleSolution | null;
  commented: boolean;
  resultOpen: boolean;
}

type Action =
  | { type: "INIT_OK"; init: InitResponse; tutorialSeen: boolean }
  | { type: "INIT_FAIL"; message: string }
  | { type: "DISMISS_TUTORIAL" }
  | { type: "HINT_REQUEST" }
  | { type: "HINT_OK"; response: HintResponse }
  | { type: "HINT_FAIL" }
  | { type: "TAP"; cell: number }
  | { type: "PUSH_START"; chain: ChainResult }
  | { type: "FALL"; cell: number }
  | { type: "CHAIN_DONE"; chain: ChainResult; response: PushResponse | null }
  | { type: "RESET_STAND" }
  | { type: "OPEN_RESULT" }
  | { type: "CLOSE_RESULT" }
  | { type: "SYNC_RESTORE"; play: PlayRecord }
  | { type: "SHARED"; ok: boolean }
  | { type: "FLAIR"; optIn: boolean }
  | { type: "STATS"; global: GlobalStats }
  | { type: "SET_ERROR"; message: string }
  | { type: "REPLAY_START" }
  | { type: "REPLAY_TURN"; cell: number; turns: number }
  | { type: "REPLAY_DONE" };

const initialState: GameState = {
  phase: "loading",
  errorMessage: null,
  init: null,
  puzzle: null,
  taps: [],
  turns: {},
  pushes: [],
  hints: [],
  hintPending: false,
  status: "playing",
  score: 0,
  lastChain: null,
  fallen: new Set<number>(),
  stats: null,
  global: null,
  solution: null,
  commented: false,
  resultOpen: false,
};

function tutorialWasSeen(): boolean {
  try {
    return window.localStorage.getItem("clackwork:tutorialSeen") === "1";
  } catch {
    return false;
  }
}

function markTutorialSeen(): void {
  try {
    window.localStorage.setItem("clackwork:tutorialSeen", "1");
  } catch {
    // Storage can be unavailable in embedded browsers.
  }
}

function makeTurns(puzzle: PublicPuzzle, taps: readonly number[], solution?: PuzzleSolution | null): Record<number, number> {
  const counts = new Map<number, number>();
  for (const cell of taps) counts.set(cell, (counts.get(cell) ?? 0) + 1);
  const turns: Record<number, number> = {};
  for (const domino of puzzle.dominoes) {
    turns[domino.cell] = solution
      ? (solution.dirs[String(domino.cell)] ?? domino.dir)
      : domino.dir + (counts.get(domino.cell) ?? 0);
  }
  return turns;
}

function allDominoCells(puzzle: PublicPuzzle): Set<number> {
  return new Set(puzzle.dominoes.map((domino) => domino.cell));
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case "INIT_OK": {
      const play = action.init.play;
      const taps = play?.taps ?? [];
      const pushes = play?.pushes ?? [];
      const hints = play?.hints ?? [];
      const status = play?.status ?? "playing";
      const finished = status !== "playing";
      const turns = makeTurns(action.init.puzzle, taps, finished ? action.init.solution : null);
      return {
        ...state,
        phase: finished ? "finished" : !action.tutorialSeen && taps.length === 0 && pushes.length === 0 ? "tutorial" : "playing",
        errorMessage: null,
        init: action.init,
        puzzle: action.init.puzzle,
        taps: [...taps],
        turns,
        pushes: [...pushes],
        hints: [...hints],
        hintPending: false,
        status,
        score: play?.score ?? 0,
        lastChain: null,
        fallen: finished ? allDominoCells(action.init.puzzle) : new Set<number>(),
        stats: action.init.stats,
        global: action.init.global,
        solution: finished ? action.init.solution : null,
        commented: play?.commented ?? false,
        resultOpen: finished,
      };
    }
    case "INIT_FAIL":
      return { ...state, phase: "error", errorMessage: action.message };
    case "DISMISS_TUTORIAL":
      return state.phase === "tutorial" ? { ...state, phase: "playing" } : state;
    case "HINT_REQUEST":
      return state.phase === "playing" && !state.hintPending && state.hints.length < MAX_HINTS
        ? { ...state, hintPending: true }
        : state;
    case "HINT_OK": {
      const responsePlay = action.response.play;
      const hints = responsePlay
        ? [...(responsePlay.hints ?? [])]
        : action.response.hint
          ? [...state.hints, action.response.hint]
          : state.hints;
      return {
        ...state,
        hints,
        hintPending: false,
        init: state.init && responsePlay
          ? { ...state.init, play: responsePlay }
          : state.init,
      };
    }
    case "HINT_FAIL":
      return { ...state, hintPending: false };
    case "TAP": {
      if (state.phase !== "playing" || !state.puzzle) return state;
      const domino = state.puzzle.dominoes.find((d) => d.cell === action.cell);
      if (!domino || domino.locked) return state;
      return {
        ...state,
        taps: [...state.taps, action.cell],
        turns: { ...state.turns, [action.cell]: (state.turns[action.cell] ?? domino.dir) + 1 },
      };
    }
    case "PUSH_START":
      if (state.phase !== "playing") return state;
      return { ...state, phase: "animating", lastChain: action.chain, fallen: new Set<number>(), resultOpen: false };
    case "FALL": {
      if (state.phase !== "animating") return state;
      const fallen = new Set(state.fallen);
      fallen.add(action.cell);
      return { ...state, fallen };
    }
    case "CHAIN_DONE": {
      const serverPlay = action.response?.play;
      const nextPushes = serverPlay ? [...serverPlay.pushes] : [
        ...state.pushes,
        { tapsSoFar: state.taps.length, fallenCount: action.chain.fallen.length, outcome: action.chain.outcome },
      ];
      const status: GameStatus = serverPlay
        ? serverPlay.status
        : action.chain.outcome === "win" ? "won" : nextPushes.length >= MAX_PUSHES ? "lost" : "playing";
      const finished = status !== "playing";
      const nextHints = serverPlay ? [...(serverPlay.hints ?? [])] : state.hints;
      const score = serverPlay
        ? serverPlay.score
        : finished && state.puzzle
          ? computeScore({
              status,
              taps: state.taps.length,
              par: state.puzzle.par,
              pushes: nextPushes,
              totalDominoes: state.puzzle.dominoes.length,
              hintsUsed: nextHints.length,
            })
          : state.score;
      const solution = action.response?.solution ?? state.solution;
      const useSolutionLayout = finished && solution !== null && solution !== undefined && state.puzzle !== null;
      const turns = useSolutionLayout && state.puzzle
        ? makeTurns(state.puzzle, [], solution)
        : state.turns;
      const fallen = useSolutionLayout && state.puzzle
        ? allDominoCells(state.puzzle)
        : new Set(action.chain.fallen);
      const nextInit = state.init && serverPlay ? { ...state.init, play: serverPlay } : state.init;
      return {
        ...state,
        phase: finished ? "finished" : "animating",
        init: nextInit,
        pushes: nextPushes,
        hints: nextHints,
        hintPending: false,
        status,
        score,
        lastChain: action.chain,
        fallen,
        turns,
        stats: action.response?.stats ?? state.stats,
        global: action.response?.global ?? state.global,
        solution,
        commented: serverPlay?.commented ?? state.commented,
        resultOpen: false,
      };
    }
    case "RESET_STAND":
      return state.phase === "animating"
        ? { ...state, phase: "playing", fallen: new Set<number>(), lastChain: null }
        : state;
    case "OPEN_RESULT":
      return state.phase === "finished" ? { ...state, resultOpen: true } : state;
    case "CLOSE_RESULT":
      return { ...state, resultOpen: false };
    case "SYNC_RESTORE": {
      if (!state.puzzle) return state;
      const play = action.play;
      const finished = play.status !== "playing";
      return {
        ...state,
        init: state.init ? { ...state.init, play } : state.init,
        taps: [...play.taps],
        pushes: [...play.pushes],
        hints: [...(play.hints ?? [])],
        hintPending: false,
        status: play.status,
        score: play.score,
        commented: play.commented,
        turns: makeTurns(state.puzzle, play.taps, finished ? state.solution : null),
        phase: finished ? "finished" : state.phase,
        fallen: finished ? allDominoCells(state.puzzle) : new Set<number>(),
        resultOpen: finished,
      };
    }
    case "SHARED":
      return { ...state, commented: action.ok };
    case "FLAIR":
      return state.stats ? { ...state, stats: { ...state.stats, flairOptIn: action.optIn } } : state;
    case "STATS":
      return { ...state, global: action.global };
    case "SET_ERROR":
      return { ...state, phase: "error", errorMessage: action.message };
    case "REPLAY_START":
      if (state.phase !== "finished" || !state.puzzle) return state;
      return {
        ...state,
        phase: "animating",
        resultOpen: false,
        fallen: new Set<number>(),
        lastChain: null,
        turns: makeTurns(state.puzzle, [], null),
      };
    case "REPLAY_TURN":
      return { ...state, turns: { ...state.turns, [action.cell]: action.turns } };
    case "REPLAY_DONE":
      return state.puzzle
        ? { ...state, phase: "finished", fallen: allDominoCells(state.puzzle), resultOpen: true }
        : state;
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function chainStepDelay(index: number): number {
  return reducedMotion() ? 90 : Math.max(70, 160 - 6 * (index - 1));
}

export function useGame() {
  const [state, reactDispatch] = useReducer(reducer, initialState);
  const stateRef = useRef<GameState>(initialState);
  const syncTimer = useRef<number | null>(null);
  const timers = useRef<Set<number>>(new Set());
  const pushing = useRef(false);
  const [screenShake, setScreenShake] = useState(false);
  const [confettiActive, setConfettiActive] = useState(false);
  const [gongRinging, setGongRinging] = useState(false);
  const [hintPulse, setHintPulse] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [strikeCell, setStrikeCell] = useState<number | null>(null);

  const send = useCallback((action: Action) => {
    stateRef.current = reducer(stateRef.current, action);
    reactDispatch(action);
  }, []);

  const schedule = useCallback((callback: () => void, milliseconds: number) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      callback();
    }, milliseconds);
    timers.current.add(timer);
    return timer;
  }, []);

  const pause = useCallback((milliseconds: number) => new Promise<void>((resolve) => {
    schedule(resolve, milliseconds);
  }), [schedule]);

  useEffect(() => {
    let active = true;
    void api.init().then((init) => {
      if (active) send({ type: "INIT_OK", init, tutorialSeen: tutorialWasSeen() });
    }).catch((error: unknown) => {
      if (!active) return;
      const message = error instanceof Error ? error.message : "Could not load today’s puzzle.";
      send({ type: "INIT_FAIL", message });
    });
    return () => { active = false; };
  }, [send]);

  const syncNow = useCallback(async () => {
    const current = stateRef.current;
    if (!current.init?.loggedIn || !current.puzzle || current.status !== "playing") return;
    try {
      const result = await api.sync(current.puzzle.date, [...current.taps]);
      if (!result.ok) send({ type: "SYNC_RESTORE", play: result.play });
    } catch {
      // A later sync or the push request will persist the same full tap log.
    }
  }, [send]);

  const queueSync = useCallback(() => {
    if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      syncTimer.current = null;
      void syncNow();
    }, 400);
  }, [syncNow]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (syncTimer.current !== null) {
          window.clearTimeout(syncTimer.current);
          syncTimer.current = null;
        }
        void syncNow();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [syncNow]);

  useEffect(() => () => {
    if (syncTimer.current !== null) window.clearTimeout(syncTimer.current);
    for (const timer of timers.current) window.clearTimeout(timer);
    timers.current.clear();
  }, []);

  const tapCell = useCallback((cell: number) => {
    const current = stateRef.current;
    if (current.phase !== "playing" || !current.puzzle) return;
    const domino = current.puzzle.dominoes.find((d) => d.cell === cell);
    unlockAudio();
    if (!domino || domino.locked) {
      sfx.denied();
      return;
    }
    if (current.taps.length >= 400) {
      send({ type: "SET_ERROR", message: "Too many taps — reload" });
      return;
    }
    sfx.tap();
    send({ type: "TAP", cell });
    if (current.init?.loggedIn) queueSync();
  }, [queueSync, send]);

  const denyTap = useCallback(() => {
    unlockAudio();
    sfx.denied();
  }, []);

  const runPush = useCallback(() => {
    const current = stateRef.current;
    if (pushing.current || current.phase !== "playing" || !current.puzzle) return;
    pushing.current = true;
    if (syncTimer.current !== null) {
      window.clearTimeout(syncTimer.current);
      syncTimer.current = null;
    }
    unlockAudio();
    sfx.push();
    const puzzle = current.puzzle;
    const taps = [...current.taps];
    const pushIndex = current.pushes.length;
    const localChain = runChain(puzzle, applyTaps(puzzle, taps));
    send({ type: "PUSH_START", chain: localChain });
    const loggedIn = Boolean(current.init?.loggedIn);
    let pushFailure: unknown = null;
    const serverPromise: Promise<PushResponse | null> = loggedIn
      ? (async () => {
          const backoff = [600, 1200, 2400];
          for (let attempt = 0; attempt <= backoff.length; attempt++) {
            try {
              return await api.push(puzzle.date, pushIndex, taps);
            } catch (error) {
              if (error instanceof ApiError || attempt === backoff.length) throw error;
              await pause(backoff[attempt] ?? 2400);
            }
          }
          throw new Error("Connection lost");
        })().catch((error: unknown) => {
          pushFailure = error;
          return null;
        })
      : Promise.resolve(null);

    void (async () => {
      try {
        await pause(120);
        for (let index = 0; index < localChain.fallen.length; index++) {
          if (index > 0) await pause(chainStepDelay(index));
          const cell = localChain.fallen[index];
          if (cell !== undefined) send({ type: "FALL", cell });
          sfx.clack(index);
          if (index % 5 === 4 && !reducedMotion()) {
            setScreenShake(true);
            schedule(() => setScreenShake(false), 120);
          }
        }
        await pause(200);

        if (localChain.outcome === "win") {
          setGongRinging(true);
          if (!reducedMotion()) setConfettiActive(true);
          sfx.gong();
          schedule(() => setGongRinging(false), 700);
          schedule(() => setConfettiActive(false), 1400);
        } else if (localChain.outcome === "gong_early") {
          setGongRinging(true);
          sfx.gongEarly();
          schedule(() => setGongRinging(false), 700);
          setBanner("The gong rang early — " + Math.max(0, puzzle.dominoes.length - localChain.fallen.length) + " still standing");
        } else {
          sfx.chainBroke();
          setStrikeCell(localChain.strikeCell);
          setBanner("Chain broke — " + localChain.fallen.length + " of " + puzzle.dominoes.length + " down");
          schedule(() => setStrikeCell(null), 900);
        }

        let response: PushResponse | null = null;
        try {
          response = await serverPromise;
        } catch {
          send({ type: "SET_ERROR", message: "Connection lost — tap to reload" });
          pushing.current = false;
          return;
        }
        if (loggedIn && response === null) {
          const message = pushFailure instanceof Error ? pushFailure.message : "Connection lost — tap to reload";
          send({ type: "SET_ERROR", message: message.includes("Connection") ? message : "Connection lost — tap to reload" });
          pushing.current = false;
          return;
        }

        const authoritativeChain = response?.chain ?? localChain;
        send({ type: "CHAIN_DONE", chain: authoritativeChain, response });
        const finished = response ? response.play.status !== "playing" :
          localChain.outcome === "win" || pushIndex + 1 >= MAX_PUSHES;

        if (finished) {
          if (!response && localChain.outcome !== "win") sfx.gameOver();
          if (response && response.play.status === "lost") sfx.gameOver();
          await pause(900);
          send({ type: "OPEN_RESULT" });
          if (!response) {
            void api.stats(puzzle.date).then((global) => send({ type: "STATS", global })).catch(() => undefined);
          }
        } else {
          await pause(1100);
          setBanner(null);
          setStrikeCell(null);
          send({ type: "RESET_STAND" });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "The chain could not finish.";
        send({ type: "SET_ERROR", message });
      } finally {
        pushing.current = false;
      }
    })();
  }, [pause, schedule, send]);

  const requestHint = useCallback(() => {
    const current = stateRef.current;
    if (
      current.phase !== "playing" ||
      current.status !== "playing" ||
      current.hintPending ||
      current.hints.length >= MAX_HINTS ||
      !current.puzzle
    ) return;

    const date = current.puzzle.date;
    const hintIndex = current.hints.length;
    const taps = [...current.taps];
    send({ type: "HINT_REQUEST" });

    void (async () => {
      const backoff = [600, 1200, 2400];
      for (let attempt = 0; attempt <= backoff.length; attempt++) {
        try {
          const response = await api.hint(date, hintIndex, taps);
          if (response.hint) sfx.ui();
          showToast({ text: response.message });
          send({ type: "HINT_OK", response });
          return;
        } catch (error) {
          if ((error instanceof ApiError && error.status < 500 && error.status !== 429) || attempt === backoff.length) {
            send({ type: "HINT_FAIL" });
            showToast({ text: "Couldn't get a hint. Try again." });
            return;
          }
          await pause(backoff[attempt] ?? 2400);
        }
      }
    })();
  }, [pause, send]);

  const dismissTutorial = useCallback(() => {
    markTutorialSeen();
    send({ type: "DISMISS_TUTORIAL" });
  }, [send]);

  const closeResult = useCallback(() => send({ type: "CLOSE_RESULT" }), [send]);
  const markCommented = useCallback(() => send({ type: "SHARED", ok: true }), [send]);
  const updateFlair = useCallback((optIn: boolean) => send({ type: "FLAIR", optIn }), [send]);
  const updateStats = useCallback((global: GlobalStats) => send({ type: "STATS", global }), [send]);

  const replaySolution = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "finished" || !current.puzzle || !current.solution) return;
    const puzzle = current.puzzle;
    const solution = current.solution;
    send({ type: "REPLAY_START" });
    unlockAudio();
    void (async () => {
      try {
        let maxTurns = 0;
        for (const domino of puzzle.dominoes) {
          const target = solution.dirs[String(domino.cell)] ?? domino.dir;
          maxTurns = Math.max(maxTurns, cwCost(domino.dir, target));
        }
        for (let turn = 1; turn <= maxTurns; turn++) {
          await pause(120);
          for (const domino of puzzle.dominoes) {
            const target = solution.dirs[String(domino.cell)] ?? domino.dir;
            if (cwCost(domino.dir, target) >= turn) {
              send({ type: "REPLAY_TURN", cell: domino.cell, turns: domino.dir + turn });
            }
          }
        }
        const dirs = new Map(puzzle.dominoes.map((domino) => [
          domino.cell,
          solution.dirs[String(domino.cell)] ?? domino.dir,
        ]));
        const chain = runChain(puzzle, dirs);
        sfx.push();
        await pause(120);
        for (let index = 0; index < chain.fallen.length; index++) {
          if (index > 0) await pause(Math.max(70, 160 - 6 * (index - 1)));
          const cell = chain.fallen[index];
          if (cell !== undefined) send({ type: "FALL", cell });
          sfx.clack(index);
          if (index % 5 === 4) {
            setScreenShake(true);
            schedule(() => setScreenShake(false), 120);
          }
        }
        await pause(200);
        setGongRinging(true);
        if (!reducedMotion()) setConfettiActive(true);
        sfx.gong();
        schedule(() => setGongRinging(false), 700);
        schedule(() => setConfettiActive(false), 1400);
        await pause(900);
        send({ type: "REPLAY_DONE" });
      } catch {
        send({ type: "REPLAY_DONE" });
      }
    })();
  }, [pause, schedule, send]);

  useEffect(() => {
    if (state.phase !== "playing" || state.taps.length > 0 || state.pushes.length > 0) {
      setHintPulse(false);
      return;
    }
    let pulseTimer: number | undefined;
    let repeatTimer: number | undefined;
    const pulse = () => {
      setHintPulse(true);
      pulseTimer = window.setTimeout(() => setHintPulse(false), 1200);
      repeatTimer = window.setTimeout(pulse, 10_000);
    };
    const first = window.setTimeout(pulse, 6000);
    return () => {
      window.clearTimeout(first);
      if (pulseTimer !== undefined) window.clearTimeout(pulseTimer);
      if (repeatTimer !== undefined) window.clearTimeout(repeatTimer);
    };
  }, [state.phase, state.taps.length, state.pushes.length]);

  const activeHint = state.phase === "playing" && state.status === "playing" && state.puzzle
    ? [...state.hints].reverse().find((hint) => {
        const currentDir = ((state.turns[hint.cell] ?? 0) % 4 + 4) % 4;
        return currentDir !== hint.dir;
      }) ?? null
    : null;

  return {
    state,
    activeHint,
    requestHint,
    tapCell,
    denyTap,
    runPush,
    dismissTutorial,
    closeResult,
    markCommented,
    updateFlair,
    updateStats,
    replaySolution,
    screenShake,
    confettiActive,
    gongRinging,
    hintPulse,
    banner,
    strikeCell,
  };
}
