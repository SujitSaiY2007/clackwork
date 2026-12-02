// Local-only switch. Enable with http://127.0.0.1:5173/?local=1
export const isLocalSimulation =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("local") === "1";
