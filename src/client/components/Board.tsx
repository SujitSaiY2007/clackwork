import type { CSSProperties } from "react";
import type { HintRecord, PublicPuzzle } from "../../shared/types";
import { DominoTile } from "./DominoTile";
import { GongTile } from "./GongTile";

interface BoardProps {
  puzzle: PublicPuzzle;
  boardPx: number;
  turns: Record<number, number>;
  fallen: Set<number>;
  ringing: boolean;
  redStanding: boolean;
  activeHint: HintRecord | null;
  hintPulse: boolean;
  strikeCell: number | null;
  onTap: (cell: number) => void;
  onDenied: (cell: number) => void;
  onGongDenied: () => void;
}

export function Board({
  puzzle, boardPx, turns, fallen, ringing, redStanding, activeHint, hintPulse, strikeCell, onTap, onDenied, onGongDenied,
}: BoardProps) {
  const cellPx = boardPx / puzzle.cols;
  const boardStyle: CSSProperties = {
    width: boardPx + 18,
    height: boardPx + 18,
    ["--cell-px" as string]: cellPx + "px",
  };
  const dominoByCell = new Map(puzzle.dominoes.map((domino) => [domino.cell, domino]));
  return (
    <div className="clack-board feed-board" style={boardStyle} aria-label="Seven by seven domino board">
      <div className="board-grid feed-board-grid" aria-hidden="true">
        {Array.from({ length: puzzle.cols * puzzle.rows }, (_, index) => (
          <span key={index} className={index === puzzle.gongCell ? "gong-cell" : ""} />
        ))}
      </div>
      {puzzle.dominoes.map((domino) => (
        <DominoTile
          key={domino.cell}
          cell={domino.cell}
          row={Math.floor(domino.cell / puzzle.cols)}
          col={domino.cell % puzzle.cols}
          cellPx={cellPx}
          turns={turns[domino.cell] ?? domino.dir}
          locked={domino.locked}
          isStart={domino.cell === puzzle.startCell}
          fallen={fallen.has(domino.cell)}
          redOutline={redStanding && !fallen.has(domino.cell)}
          hinted={activeHint?.cell === domino.cell}
          wiggle={hintPulse && domino.cell === puzzle.startCell}
          onTap={onTap}
          onDenied={onDenied}
        />
      ))}
      {activeHint && (
        <svg
          className="hint-ghost-arrow"
          viewBox="0 0 50 86"
          aria-hidden="true"
          style={{
            left: 9 + (activeHint.cell % puzzle.cols) * cellPx + cellPx / 2,
            top: 9 + Math.floor(activeHint.cell / puzzle.cols) * cellPx + cellPx / 2,
            width: cellPx * 0.5,
            height: cellPx * 0.86,
            transform: "translate(-50%, -50%) rotate(" + (activeHint.dir * 90) + "deg)",
          }}
        >
          <line x1="25" y1="74" x2="25" y2="34" stroke="var(--color-hint)" strokeWidth="8" strokeLinecap="round" strokeDasharray="4 3" />
          <polygon points="25,10 42,38 8,38" fill="var(--color-hint)" stroke="var(--color-hint)" strokeWidth="1" strokeDasharray="4 3" />
        </svg>
      )}
      <GongTile
        row={Math.floor(puzzle.gongCell / puzzle.cols)}
        col={puzzle.gongCell % puzzle.cols}
        cellPx={cellPx}
        ringing={ringing}
        onDenied={onGongDenied}
      />
      {strikeCell !== null && strikeCell >= 0 && !dominoByCell.has(strikeCell) && strikeCell !== puzzle.gongCell && (
        <span
          className="strike-mark"
          style={{
            left: (strikeCell % puzzle.cols) * cellPx + cellPx / 2,
            top: Math.floor(strikeCell / puzzle.cols) * cellPx + cellPx / 2,
          }}
          aria-hidden="true"
        >✕</span>
      )}
    </div>
  );
}
