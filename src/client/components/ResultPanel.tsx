import { useCallback, useEffect, useMemo, useState, type MouseEvent } from "react";
import { canRunAsUser, navigateTo, showToast } from "../platform";
import type { GameStatus, GlobalStats, HintRecord, PlayRecord, PublicPuzzle, PushRecord, UserStats } from "../../shared/types";
import { parLabel } from "../../shared/game/scoring";
import { buildScorecard } from "../../shared/game/scorecard";
import { api } from "../api";
import { copyText } from "../clipboard";
import { Histogram } from "./Histogram";

interface ResultPanelProps {
  open: boolean;
  puzzle: PublicPuzzle | null;
  loggedIn: boolean;
  isToday: boolean;
  taps: number[];
  pushes: PushRecord[];
  hints: HintRecord[];
  status: GameStatus;
  score: number;
  commented: boolean;
  hasSolution: boolean;
  stats: UserStats | null;
  global: GlobalStats | null;
  onClose: () => void;
  onCommented: () => void;
  onFlair: (optIn: boolean) => void;
  onStats: (stats: GlobalStats) => void;
  onReplay: () => void;
}

function countdownLabel(): string {
  const now = new Date();
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const remaining = Math.max(0, nextMidnight - now.getTime());
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return "New puzzle in " + hours + "h " + minutes + "m";
}

export function ResultPanel({
  open, puzzle, loggedIn, isToday, taps, pushes, hints, status, score, commented, hasSolution,
  stats, global, onClose, onCommented, onFlair, onStats, onReplay,
}: ResultPanelProps) {
  const [shownScore, setShownScore] = useState(0);
  const [countdown, setCountdown] = useState(countdownLabel);
  const [sharing, setSharing] = useState(false);
  const [flairBusy, setFlairBusy] = useState(false);
  const won = status === "won";
  const label = puzzle ? parLabel(taps.length, puzzle.par) : "Par";
  const hintCount = hints.length;
  const hintsText = hintCount > 0 ? " · 💡 " + hintCount + " " + (hintCount === 1 ? "hint" : "hints") : "";
  const bestPush = pushes.reduce((best, push) => Math.max(best, push.fallenCount), 0);
  const playForCard = useMemo<PlayRecord | null>(() => {
    if (!puzzle) return null;
    return {
      date: puzzle.date,
      taps,
      pushes,
      hints,
      status,
      score,
      startedAt: 0,
      finishedAt: null,
      commented,
    };
  }, [puzzle, taps, pushes, hints, status, score, commented]);

  useEffect(() => {
    if (!open) return;
    const started = performance.now();
    const duration = 600;
    let frame = 0;
    const animate = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      setShownScore(Math.round(score * progress));
      if (progress < 1) frame = window.requestAnimationFrame(animate);
    };
    setShownScore(0);
    frame = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frame);
  }, [open, score]);

  useEffect(() => {
    if (!open) return;
    setCountdown(countdownLabel());
    const timer = window.setInterval(() => setCountdown(countdownLabel()), 30_000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !puzzle) return;
    let timer: number | undefined;
    const schedule = () => {
      if (document.visibilityState !== "visible") return;
      timer = window.setTimeout(() => {
        void api.stats(puzzle.date).then(onStats).catch(() => undefined);
        schedule();
      }, 20_000);
    };
    const onVisibility = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = undefined;
      if (document.visibilityState === "visible") schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [open, puzzle, onStats]);

  const copyCard = useCallback(async () => {
    if (!puzzle || !playForCard) return;
    const text = buildScorecard(
      puzzle,
      playForCard,
      global?.percentile ?? null,
      stats?.currentStreak ?? 0
    );
    const copied = await copyText(text);
    showToast({ text: copied ? "Scorecard copied — paste it in the comments" : "Could not copy the scorecard." });
  }, [puzzle, playForCard, global, stats]);

  const handleShare = async (e: MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (!puzzle || sharing || commented) return;
    setSharing(true);
    try {
      const allowed = await canRunAsUser(e.nativeEvent).catch(() => false);
      if (!allowed) {
        showToast({ text: "Allow the app to comment as you to share" });
        await copyCard();
        return;
      }
      const response = await api.share(puzzle.date);
      if (response.ok && response.commentUrl) {
        onCommented();
        showToast({ text: "Scorecard posted!", appearance: "success" });
        window.setTimeout(() => navigateTo(response.commentUrl as string), 600);
      } else {
        showToast({ text: response.message });
        await copyCard();
      }
    } catch {
      showToast({ text: "Could not post the scorecard. Copying it instead." });
      await copyCard();
    } finally {
      setSharing(false);
    }
  };

  const handleFlair = async () => {
    if (flairBusy || !stats) return;
    const next = !stats.flairOptIn;
    setFlairBusy(true);
    try {
      const response = await api.flair(next);
      if (response.ok) {
        onFlair(next);
        showToast({ text: response.message, appearance: "success" });
      } else {
        showToast({ text: response.message });
      }
    } catch {
      showToast({ text: "Could not update your streak flair." });
    } finally {
      setFlairBusy(false);
    }
  };

  if (!open || !puzzle) return null;

  return (
    <div className="result-scrim lagoon-result-scrim" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="result-sheet lagoon-result-sheet" role="dialog" aria-modal="true" aria-labelledby="result-title">
        <div className="sheet-grabber lagoon-sheet-grabber" />
        <button className="sheet-close" type="button" aria-label="Close results" onClick={onClose}>×</button>
        {!isToday && <div className="archive-banner">Archive puzzle · doesn&apos;t affect your streak</div>}
        <div className="result-heading">
          <p className="result-kicker">{won ? "CHAIN COMPLETE" : "THAT'S A WRAP"}</p>
          <h2 id="result-title">{won ? "Rang it! ⛳ " + label : "The chain didn’t hold"}</h2>
          <p className="result-subtitle">
            {won
              ? taps.length + " taps · par " + puzzle.par + " · push " + pushes.length + " of 3" + hintsText
              : "Best push: " + bestPush + " of " + puzzle.dominoes.length + " toppled · par was " + puzzle.par + " taps"}
          </p>
        </div>
        <div className="score-total"><strong>{shownScore}</strong><span>pts</span></div>
        {global?.percentile !== null && global?.percentile !== undefined && (
          <p className="percentile-line">Beat {global.percentile}% of players</p>
        )}
        <Histogram global={global} score={score} />
        <p className="par-percent">🎯 {global?.parPercent ?? 0}% of solvers hit par today</p>
        {loggedIn && stats && (
          <p className="streak-line">🔥 {stats.currentStreak}-day streak · Best {stats.maxStreak}</p>
        )}
        {loggedIn ? (
          <div className="result-actions">
            <button className="result-action primary-action" type="button" disabled={commented || sharing} onClick={handleShare}>
              {commented ? "✓ Scorecard posted" : sharing ? "Posting…" : "💬 Comment my scorecard"}
            </button>
            <button className="result-action secondary-action" type="button" onClick={() => void copyCard()}>
              📋 Copy scorecard
            </button>
            <button className="result-action secondary-action" type="button" disabled={flairBusy} onClick={() => void handleFlair()}>
              {stats?.flairOptIn ? "🔔 Turn streak flair off" : "🔔 Wear streak flair"}
            </button>
            {hasSolution && <button className="result-action secondary-action" type="button" onClick={onReplay}>
              ▶ Watch the par solution
            </button>}
          </div>
        ) : (
          <div className="result-actions">
            <p className="login-note">Log in to Reddit to save your streak and post your scorecard.</p>
            <button className="result-action secondary-action" type="button" onClick={() => void copyCard()}>
              📋 Copy scorecard
            </button>
          </div>
        )}
        <footer className="result-footer">{countdown}</footer>
      </section>
    </div>
  );
}
