import { useEffect, useState, type CSSProperties, type PointerEvent } from "react";

interface GongTileProps {
  row: number;
  col: number;
  cellPx: number;
  ringing: boolean;
  onDenied: () => void;
}

export function GongTile({ row, col, cellPx, ringing, onDenied }: GongTileProps) {
  const [shaking, setShaking] = useState(false);
  useEffect(() => {
    if (!shaking) return;
    const timer = window.setTimeout(() => setShaking(false), 170);
    return () => window.clearTimeout(timer);
  }, [shaking]);
  const size = cellPx * 0.78;
  const style: CSSProperties = {
    left: 9 + col * cellPx + cellPx / 2,
    top: 9 + row * cellPx + cellPx / 2,
    width: size,
    height: size,
  };
  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    onDenied();
    setShaking(true);
  };
  return (
    <button
      className={"gong-tile lagoon-gong" + (ringing ? " gong-ringing" : "") + (shaking ? " tile-shake" : "")}
      style={style}
      type="button"
      aria-label="Gong, not tappable"
      onPointerDown={handlePointerDown}
    >
      <span className="gong-ring gong-ring-one" />
      <span className="gong-ring gong-ring-two" />
      <span className="gong-center">🔔</span>
      {ringing && <><span className="gong-wave wave-one" /><span className="gong-wave wave-two" /><span className="gong-wave wave-three" /></>}
    </button>
  );
}
