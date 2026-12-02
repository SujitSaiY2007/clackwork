export function LoadingScreen() {
  return (
    <div className="screen-message lagoon-screen-message lagoon-loading-screen" role="status" aria-live="polite">
      <div className="loading-domino" aria-hidden="true"><span /><span /><span /></div>
      <strong>Setting the table…</strong>
      <span className="muted-copy">Your daily chain is on its way.</span>
    </div>
  );
}
