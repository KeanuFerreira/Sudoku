import { useSyncExternalStore } from "react";

/** Chromium's offer to install the app. Not in TypeScript's own types because Safari does not have it. */
interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

/** How this browser installs the app: with a button, by hand from the Share menu, or not at all. */
export type InstallWay = { kind: "button"; install: () => void } | { kind: "share-menu" } | null;

const DISMISSED_KEY = "sudoku-install-dismissed";

let way = firstWay();
const listeners = new Set<() => void>();

function firstWay(): InstallWay {
  return isIos() && !isInstalled() && !wasDismissed() ? { kind: "share-menu" } : null;
}

function isInstalled() {
  // Safari on iPhone had its own flag before it knew the media query.
  const isHomeScreenApp = "standalone" in navigator && navigator.standalone === true;
  return isHomeScreenApp || window.matchMedia("(display-mode: standalone)").matches;
}

function isIos() {
  // An iPad says it is a Mac, but no Mac has a touch screen.
  const isIpad = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return isIpad || /iPhone|iPad|iPod/.test(navigator.userAgent);
}

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) !== null;
  } catch {
    return false;
  }
}

function setWay(next: InstallWay) {
  way = next;
  for (const listener of listeners) listener();
}

// The offer comes once and early, whichever page is open, so it is caught here rather than in a component.
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  if (wasDismissed()) return;
  const offer = event as InstallPrompt;
  setWay({
    kind: "button",
    install: () => {
      setWay(null);
      void offer.prompt();
    },
  });
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useInstallWay = () => useSyncExternalStore(subscribe, () => way);

export function dismissInstall() {
  setWay(null);
  try {
    localStorage.setItem(DISMISSED_KEY, "yes");
  } catch {
    // Storage is blocked: the card comes back next time.
  }
}
