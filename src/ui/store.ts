import { useSyncExternalStore } from "react";
import { makePuzzle } from "../game/makePuzzle";
import { Store } from "../game/store";
import type { AppState } from "../game/store";

function safeStorage() {
  try {
    return window.localStorage; // Reading this property throws when the browser blocks storage.
  } catch {
    return null;
  }
}

export const store = new Store({ storage: safeStorage(), makePuzzle });

export const useApp = <T,>(select: (state: AppState) => T): T =>
  useSyncExternalStore(store.subscribe, () => select(store.getState()));
