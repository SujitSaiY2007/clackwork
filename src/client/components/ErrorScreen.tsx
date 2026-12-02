interface ErrorScreenProps {
  message: string;
  onReload: () => void;
}

export function ErrorScreen({ message, onReload }: ErrorScreenProps) {
  return (
    <div className="screen-message error-screen lagoon-screen-message lagoon-error-screen" role="alert">
      <div className="error-mark" aria-hidden="true">!</div>
      <strong>{message}</strong>
      <button className="button primary-action" type="button" onClick={onReload}>
        Reload game
      </button>
    </div>
  );
}
