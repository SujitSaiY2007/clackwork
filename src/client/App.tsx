import { useEffect, useRef, useState } from "react";
import { Board } from "./components/Board";
import { Confetti } from "./components/Confetti";
import { ErrorScreen } from "./components/ErrorScreen";
import { Header } from "./components/Header";
import { LoadingScreen } from "./components/LoadingScreen";
import { PushButton } from "./components/PushButton";
import { ResultPanel } from "./components/ResultPanel";
import { StatusBar } from "./components/StatusBar";
import { TutorialOverlay } from "./components/TutorialOverlay";
import { isMuted, setMuted, sfx, unlockAudio } from "./audio";
import { useGame } from "./useGame";
import { isLocalSimulation } from "./localMode";

export function App() {
  const game = useGame();
  const rootRef = useRef<HTMLElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(typeof window === "undefined" ? 320 : window.innerWidth);
  const [containerHeight, setContainerHeight] = useState(typeof window === "undefined" ? 600 : window.innerHeight);
  const [muted, setMutedState] = useState(isMuted());

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const update = () => {
      setContainerWidth(root.clientWidth || window.innerWidth);
      setContainerHeight(root.clientHeight || window.innerHeight);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(root);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  const boardPx = Math.floor(Math.min(containerWidth - 24, containerHeight - 190, 440));
  const state = game.state;
  const puzzle = state.puzzle;

  if (state.phase === "loading") return <LoadingScreen />;
  if (state.phase === "error") {
    return <ErrorScreen message={state.errorMessage ?? "Connection lost — tap to reload"} onReload={() => window.location.reload()} />;
  }

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
    if (!next) {
      unlockAudio();
      sfx.ui();
    }
  };

  return (
    <main ref={rootRef} className={"game-shell lagoon-night-shell lagoon-shell" + (game.screenShake ? " screen-shake" : "")}>
      {isLocalSimulation && (
        <div className="local-mode-banner" role="status">
          LOCAL SIMULATION · Reddit services are mocked
        </div>
      )}
      {puzzle && (
        <>
          <Header
            puzzleNumber={puzzle.number}
            difficultyLabel={puzzle.difficultyLabel}
            par={puzzle.par}
            muted={muted}
            onToggleMuted={toggleMuted}
          />
          <StatusBar
            taps={state.taps.length}
            pushesUsed={state.pushes.length}
            hintsUsed={state.hints.length}
            hintPending={state.hintPending}
            hintDisabled={state.phase !== "playing" || state.status !== "playing"}
            onHint={game.requestHint}
          />
          <div className="board-stage lagoon-board-stage">
            {boardPx > 0 && (
              <Board
                puzzle={puzzle}
                boardPx={boardPx}
                turns={state.turns}
                fallen={state.fallen}
                ringing={game.gongRinging}
                redStanding={state.lastChain?.outcome === "gong_early"}
                activeHint={game.activeHint}
                hintPulse={game.hintPulse}
                strikeCell={game.strikeCell}
                onTap={game.tapCell}
                onDenied={game.denyTap}
                onGongDenied={game.denyTap}
              />
            )}
            {game.banner && <div className="chain-banner lagoon-banner" role="status">{game.banner}</div>}
          </div>
          <PushButton
            pushesUsed={state.pushes.length}
            disabled={state.phase !== "playing" || state.status !== "playing"}
            pulse={game.hintPulse}
            onPush={game.runPush}
          />
          {state.phase === "tutorial" && (
            <TutorialOverlay puzzle={puzzle} boardPx={Math.max(0, boardPx)} onDismiss={game.dismissTutorial} />
          )}
          <Confetti active={game.confettiActive} />
          <ResultPanel
            open={state.resultOpen}
            puzzle={puzzle}
            loggedIn={state.init?.loggedIn ?? false}
            isToday={state.init?.isToday ?? true}
            taps={state.taps}
            pushes={state.pushes}
            hints={state.hints}
            status={state.status}
            score={state.score}
            commented={state.commented}
            stats={state.stats}
            global={state.global}
            hasSolution={state.solution !== null}
            onClose={game.closeResult}
            onCommented={game.markCommented}
            onFlair={game.updateFlair}
            onStats={game.updateStats}
            onReplay={game.replaySolution}
          />
        </>
      )}
    </main>
  );
}
