import { useMemo, type CSSProperties, type PointerEvent } from "react";
import type { PublicPuzzle } from "../../shared/types";

interface TutorialOverlayProps {
  puzzle: PublicPuzzle;
  boardPx: number;
  onDismiss: () => void;
}

export function TutorialOverlay({ puzzle, boardPx, onDismiss }: TutorialOverlayProps) {
  const cellPx = boardPx / puzzle.cols;
  const startRow = Math.floor(puzzle.startCell / puzzle.cols);
  const startCol = puzzle.startCell % puzzle.cols;
  const unlocked = useMemo(
    () => puzzle.dominoes.filter((d) => !d.locked && d.cell !== puzzle.startCell),
    [puzzle.dominoes, puzzle.startCell]
  );
  const nearest = unlocked.reduce((best, d) => {
    const row = Math.floor(d.cell / puzzle.cols);
    const col = d.cell % puzzle.cols;
    const bestRow = Math.floor(best.cell / puzzle.cols);
    const bestCol = best.cell % puzzle.cols;
    const distance = Math.abs(row - startRow) + Math.abs(col - startCol);
    const bestDistance = Math.abs(bestRow - startRow) + Math.abs(bestCol - startCol);
    return distance < bestDistance ? d : best;
  }, unlocked[0] ?? puzzle.dominoes[0]!);
  const tileRow = Math.floor(nearest.cell / puzzle.cols);
  const tileCol = nearest.cell % puzzle.cols;
  const centerX = typeof window === "undefined" ? 160 : window.innerWidth / 2;
  const centerY = typeof window === "undefined" ? 300 : window.innerHeight / 2;
  const spotlightStyle: CSSProperties = {
    left: centerX - boardPx / 2 + (startCol + 0.5) * cellPx,
    top: centerY - boardPx / 2 + (startRow + 0.5) * cellPx,
    width: cellPx * 1.65,
    height: cellPx * 1.65,
  };
  const handStyle: CSSProperties = {
    left: centerX - boardPx / 2 + (tileCol + 0.5) * cellPx + 10,
    top: centerY - boardPx / 2 + (tileRow + 0.5) * cellPx + 8,
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    onDismiss();
  };
  return (
    <div className="tutorial-overlay lagoon-tutorial" onPointerDown={onPointerDown} role="dialog" aria-modal="true" aria-label="How to play Clackwork">
      <div className="tutorial-spotlight lagoon-spotlight" style={spotlightStyle} />
      <div className="ghost-hand" style={handStyle} aria-hidden="true">👆</div>
      <div className="ghost-hand ghost-hand-push" aria-hidden="true">👆</div>
      <div className="tutorial-copy lagoon-tutorial-copy">
        <p className="tutorial-line-one">👆 Tap a domino to turn it</p>
        <p>Push the glowing one — each domino knocks the one it points at</p>
        <p>Topple them ALL, then ring the 🔔</p>
        <small>Fewer taps = better score · 3 pushes · 💡 hints cost points</small>
        <button className="button brass-button tutorial-button lagoon-tutorial-button" type="button" onClick={(event) => { event.stopPropagation(); onDismiss(); }}>
          Let&apos;s go
        </button>
      </div>
    </div>
  );
}
