import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";

interface DominoTileProps {
  cell: number;
  row: number;
  col: number;
  cellPx: number;
  turns: number;
  locked: boolean;
  isStart: boolean;
  fallen: boolean;
  redOutline: boolean;
  hinted: boolean;
  wiggle: boolean;
  onTap: (cell: number) => void;
  onDenied: (cell: number) => void;
}

export function DominoTile({
  cell, row, col, cellPx, turns, locked, isStart, fallen, redOutline, hinted, wiggle, onTap, onDenied,
}: DominoTileProps) {
  const [shaking, setShaking] = useState(false);
  useEffect(() => {
    if (!shaking) return;
    const timer = window.setTimeout(() => setShaking(false), 170);
    return () => window.clearTimeout(timer);
  }, [shaking]);

  const width = cellPx * 0.5;
  const height = cellPx * 0.86;
  const angle = ((turns % 4) + 4) % 4;
  const dx = fallen && angle === 1 ? cellPx * 0.5 : fallen && angle === 3 ? -cellPx * 0.5 : 0;
  const dy = fallen && angle === 2 ? cellPx * 0.5 : fallen && angle === 0 ? -cellPx * 0.5 : 0;
  const style: CSSProperties = {
    left: 9 + col * cellPx + cellPx / 2,
    top: 9 + row * cellPx + cellPx / 2,
    width,
    height,
    borderRadius: cellPx * 0.12,
    transform: "translate(-50%, -50%) translate(" + dx + "px, " + dy + "px) rotate(" + (turns * 90) + "deg)" + (fallen ? " scaleY(0.55)" : ""),
    ["--turn" as string]: (turns * 90) + "deg",
  };

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (locked) {
      onDenied(cell);
      setShaking(true);
      return;
    }
    onTap(cell);
  };

  return (
    <button
      type="button"
      className={
        "domino-tile lagoon-domino" +
        (locked ? " domino-locked" : "") +
        (isStart ? " domino-start" : "") +
        (fallen ? " domino-fallen" : "") +
        (redOutline ? " domino-standing-error" : "") +
        (hinted ? " domino-hinted" : "") +
        (shaking ? " tile-shake" : "") +
        (wiggle && isStart ? " first-move-wiggle" : "")
      }
      style={style}
      onPointerDown={handlePointerDown}
      aria-label={
        (isStart ? "Start domino" : "Domino") +
        (locked ? ", locked" : "") +
        ", cell " + (cell + 1) +
        ", direction " + ["north", "east", "south", "west"][angle]
      }
      aria-disabled={locked}
    >
      <svg className="domino-arrow" viewBox="0 0 50 86" aria-hidden="true">
        <line x1="25" y1="74" x2="25" y2="34" stroke="var(--color-arrow)" strokeWidth="8" strokeLinecap="round" />
        <polygon points="25,10 42,38 8,38" fill="var(--color-arrow)" />
      </svg>
      {locked && (
        <svg className="tile-lock-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="var(--color-arrow)" strokeWidth="2" strokeLinecap="round" />
          <rect x="5" y="10" width="14" height="11" rx="2" fill="none" stroke="var(--color-arrow)" strokeWidth="2" />
          <circle cx="12" cy="15" r="1.4" fill="var(--color-arrow)" />
        </svg>
      )}
      {isStart && <span className="start-label">PUSH</span>}
      {fallen && <span className="dust-puff" aria-hidden="true"><i /><i /><i /><i /></span>}
    </button>
  );
}
