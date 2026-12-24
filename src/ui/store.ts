import { useSyncExternalStore } from "react";
import { makePuzzle } from "../game/makePuzzle";
import { Store } from "../game/store";
import type { AppState } from "../game/store";

export function safeStorage() {
  try {
    return window.localStorage; // Reading this property throws when the browser blocks storage.
  } catch {
    return null;
  }
}

export const store = new Store({ storage: safeStorage(), makePuzzle });

// The game may have gone on in another tab. A page that was put aside doesn't hear about that, so it looks again.
window.addEventListener("storage", store.refresh);
window.addEventListener("pageshow", store.refresh);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) store.refresh();
});

export const useApp = <T,>(select: (state: AppState) => T): T =>
  useSyncExternalStore(store.subscribe, () => select(store.getState()));
