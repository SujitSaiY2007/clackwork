import { MAX_PUSHES } from "../../shared/game/constants";

interface PushButtonProps {
  pushesUsed: number;
  disabled: boolean;
  pulse: boolean;
  onPush: () => void;
}

export function PushButton({ pushesUsed, disabled, pulse, onPush }: PushButtonProps) {
  const left = Math.max(0, MAX_PUSHES - pushesUsed);
  const label = pushesUsed === 0 ? "P U S H" : "PUSH (" + left + " left)";
  return (
    <div className="push-button-wrap lagoon-push-wrap">
      <button
        className={"push-button lagoon-push" + (pulse ? " push-pulse" : "")}
        type="button"
        disabled={disabled || left === 0}
        onClick={onPush}
      >
        {label}
      </button>
    </div>
  );
}
