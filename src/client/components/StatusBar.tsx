import { useEffect, useState } from "react";
import { MAX_HINTS, MAX_PUSHES } from "../../shared/game/constants";

interface StatusBarProps {
  taps: number;
  pushesUsed: number;
  hintsUsed: number;
  hintPending: boolean;
  hintDisabled: boolean;
  onHint: () => void;
}

export function StatusBar({
  taps, pushesUsed, hintsUsed, hintPending, hintDisabled, onHint,
}: StatusBarProps) {
  const [confirming, setConfirming] = useState(false);
  const hintsLeft = Math.max(0, MAX_HINTS - hintsUsed);
  const disabled = hintDisabled || hintPending || hintsLeft === 0;

  useEffect(() => {
    if (disabled) {
      setConfirming(false);
      return;
    }
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirming, disabled]);

  const handleHint = () => {
    if (disabled) return;
    if (confirming) {
      setConfirming(false);
      onHint();
    } else {
      setConfirming(true);
    }
  };

  return (
    <div className="status-bar feed-status" aria-live="polite">
      <div className="feed-status-side feed-status-left">
        <span className="status-label">TAPS</span>
        <strong>{taps}</strong>
      </div>
      <div className="hint-button-area">
        <button
          className={"hint-button" + (confirming ? " hint-button-confirm" : "")}
          type="button"
          disabled={disabled}
          onClick={handleHint}
          aria-busy={hintPending}
          aria-label={
            hintPending ? "Getting hint" :
            hintsLeft === 0 ? "No hints left" :
            confirming ? "Confirm hint, costs 100 points" :
            "Show hint, " + hintsLeft + " remaining"
          }
        >
          {hintPending ? "💡 Loading…" :
            hintsLeft === 0 ? "💡 0 left" :
            confirming ? "Show hint? −100" :
            "💡 Hint (" + hintsLeft + ")"}
        </button>
      </div>
      <div className="feed-status-side feed-status-right">
        <span className="status-label">PUSHES</span>
        <span className="push-dots" aria-label={pushesUsed + " of " + MAX_PUSHES + " pushes used"}>
          {Array.from({ length: MAX_PUSHES }, (_, index) => (
            <span key={index} className={"push-dot" + (index < pushesUsed ? " used" : "")} />
          ))}
        </span>
      </div>
    </div>
  );
}
