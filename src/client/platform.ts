import { isLocalSimulation } from "./localMode";

type ToastOptions = {
  text: string;
  appearance?: "success" | "neutral" | "error";
};

export async function canRunAsUser(event: Event): Promise<boolean> {
  if (isLocalSimulation) return false;
  const devvit = await import("@devvit/web/client");
  return devvit.canRunAsUser(event);
}

export function showToast(options: ToastOptions): void {
  if (isLocalSimulation) {
    console.info("[Clackwork local]", options.text);
    return;
  }
  void import("@devvit/web/client").then(({ showToast: toast }) => toast(options));
}

export function navigateTo(url: string): void {
  if (isLocalSimulation) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  void import("@devvit/web/client").then(({ navigateTo: navigate }) => navigate(url));
}
