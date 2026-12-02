interface HeaderProps {
  puzzleNumber: number;
  difficultyLabel: string;
  par: number;
  muted: boolean;
  onToggleMuted: () => void;
}

export function Header({ puzzleNumber, difficultyLabel, par, muted, onToggleMuted }: HeaderProps) {
  return (
    <header className="game-header lagoon-header">
      <div className="brand-lockup">
        <span className="brand-name">CLACKWORK</span>
        <span className="puzzle-number">#{puzzleNumber}</span>
      </div>
      <div className="header-meta">
        <span className="difficulty-chip">{difficultyLabel}</span>
        <span className="par-chip">Par {par}</span>
        <button
          className="sound-toggle"
          type="button"
          aria-label={muted ? "Turn sound on" : "Mute sound"}
          title={muted ? "Turn sound on" : "Mute sound"}
          onClick={onToggleMuted}
        >
          {muted ? "🔇" : "🔊"}
        </button>
      </div>
    </header>
  );
}
