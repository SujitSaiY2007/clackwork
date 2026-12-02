import { MAX_PUSHES } from "../../shared/game/constants";

interface StatusBarProps {
  taps: number;
  pushesUsed: number;
}

export function StatusBar({ taps, pushesUsed }: StatusBarProps) {
  return (
    <div className="status-bar lagoon-status" aria-live="polite">
      <div className="tap-count"><span className="status-label">Taps</span><strong>{taps}</strong></div>
      <div className="push-count">
        <span className="status-label">Pushes</span>
        <span className="push-dots" aria-label={pushesUsed + " of " + MAX_PUSHES + " pushes used"}>
          {Array.from({ length: MAX_PUSHES }, (_, index) => (
            <span key={index} className={"push-dot" + (index < pushesUsed ? " used" : "")} />
          ))}
        </span>
      </div>
    </div>
  );
}
