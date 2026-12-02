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
  wiggle: boolean;
  onTap: (cell: number) => void;
  onDenied: (cell: number) => void;
}

export function DominoTile({
  cell, row, col, cellPx, turns, locked, isStart, fallen, redOutline, wiggle, onTap, onDenied,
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
    left: col * cellPx + cellPx / 2,
    top: row * cellPx + cellPx / 2,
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
      {locked ? (
        <span className="lock-bolt" aria-hidden="true">✥</span>
      ) : (
        <span className="arrow-face" aria-hidden="true">
          <i className="arrow-pip pip-one" />
          <i className="arrow-pip pip-two" />
          <i className="arrow-pip pip-three" />
          <i className="arrow-head" />
        </span>
      )}
      {isStart && <span className="start-label">PUSH</span>}
      {fallen && <span className="dust-puff" aria-hidden="true"><i /><i /><i /><i /></span>}
    </button>
  );
}
