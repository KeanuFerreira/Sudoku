import { useSyncExternalStore } from "react";
import { TECHNIQUE_IDS } from "../engine/difficulty";
import type { Technique } from "../engine/difficulty";

export type Route =
  | { page: "home" | "play" | "guide" | "settings" }
  | { page: "technique"; technique: Technique };

/** Hash addresses work from any folder on any static host, and offline. */
export const hrefFor = (route: Route) =>
  route.page === "home" ? "#/" : route.page === "technique" ? `#/guide/${route.technique}` : `#/${route.page}`;

export function parseRoute(hash: string): Route {
  const [page, detail] = hash.replace(/^#\/?/, "").split("/");
  if (page === "guide" && detail) {
    const technique = TECHNIQUE_IDS.find((id) => id === detail);
    return technique ? { page: "technique", technique } : { page: "guide" };
  }
  return page === "play" || page === "guide" || page === "settings" ? { page } : { page: "home" };
}

// Kept here instead of read from the address bar, so that the page on screen and the page before it always
// change together, even when two moves follow each other faster than the browser reports them.
let address = window.location.hash;
let previous: Route | null = null;
let beforeGuide: Route | null = null;
const listeners = new Set<() => void>();

window.addEventListener("hashchange", ({ oldURL, newURL }) => {
  previous = parseRoute(new URL(oldURL).hash);
  if (previous.page !== "guide" && previous.page !== "technique") beforeGuide = previous;
  address = new URL(newURL).hash;
  for (const listener of listeners) listener();
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useRoute = () => parseRoute(useSyncExternalStore(subscribe, () => address));

/** The page before this one. Null when the app opened here. */
export const previousRoute = () => previous;
/** Whether the player came to the guide from a game, however far they have looked around in it since. */
export const cameFromGame = () => beforeGuide?.page === "play";

export function navigate(route: Route, { replace = false } = {}) {
  if (replace) window.location.replace(hrefFor(route));
  else window.location.hash = hrefFor(route);
}
