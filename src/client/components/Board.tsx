import type { CSSProperties } from "react";
import type { PublicPuzzle } from "../../shared/types";
import { DominoTile } from "./DominoTile";
import { GongTile } from "./GongTile";

interface BoardProps {
  puzzle: PublicPuzzle;
  boardPx: number;
  turns: Record<number, number>;
  fallen: Set<number>;
  ringing: boolean;
  redStanding: boolean;
  hintPulse: boolean;
  strikeCell: number | null;
  onTap: (cell: number) => void;
  onDenied: (cell: number) => void;
  onGongDenied: () => void;
}

export function Board({
  puzzle, boardPx, turns, fallen, ringing, redStanding, hintPulse, strikeCell, onTap, onDenied, onGongDenied,
}: BoardProps) {
  const cellPx = boardPx / puzzle.cols;
  const boardStyle: CSSProperties = { width: boardPx, height: boardPx };
  const dominoByCell = new Map(puzzle.dominoes.map((domino) => [domino.cell, domino]));
  return (
    <div className="clack-board lagoon-board" style={boardStyle} aria-label="Seven by seven domino board">
      <div className="board-grid lagoon-board-grid" aria-hidden="true">
        {Array.from({ length: puzzle.cols * puzzle.rows }, (_, index) => <span key={index} />)}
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
          wiggle={hintPulse && domino.cell === puzzle.startCell}
          onTap={onTap}
          onDenied={onDenied}
        />
      ))}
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
