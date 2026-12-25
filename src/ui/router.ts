import { useSyncExternalStore } from "react";
import { TECHNIQUE_IDS } from "../engine/difficulty";
import type { Technique } from "../engine/difficulty";
import { LESSONS } from "../engine/learn/chapters";
import type { Course } from "../game/learning";

export type Route =
  | { page: "home" | "play" | "guide" | "learn" | "settings" }
  | { page: "technique"; technique: Technique }
  | { page: "lesson"; course: Course };

/** Hash addresses work from any folder on any static host, and offline. */
export function hrefFor(route: Route) {
  switch (route.page) {
    case "home": return "#/";
    case "technique": return `#/guide/${route.technique}`;
    case "lesson": return `#/learn/${route.course}`;
    default: return `#/${route.page}`;
  }
}

export function parseRoute(hash: string): Route {
  const [page, detail] = hash.replace(/^#\/?/, "").split("/");
  if (page === "learn") {
    const course = detail === "mix" ? detail : LESSONS.find((id) => id === detail);
    return course ? { page: "lesson", course } : { page: "learn" };
  }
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
let beforeReading: Route | null = null;
/** Pages to look something up during a game. */
const READING: readonly Route["page"][] = ["guide", "technique", "learn", "lesson"];
const listeners = new Set<() => void>();

/** Remembered with each entry of the browser's history, so it is still true after a reload or after coming back to it. */
const cameFrom = (from: string | null) => window.history.replaceState({ from }, "");
if (!window.history.state) cameFrom(null);

window.addEventListener("hashchange", ({ oldURL, newURL }) => {
  // An entry without a state is new. With the state of another entry it would send the player the wrong way.
  if (!window.history.state && newURL === window.location.href) cameFrom(new URL(oldURL).hash);
  previous = parseRoute(new URL(oldURL).hash);
  if (!READING.includes(previous.page)) beforeReading = previous;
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
/** The page one step back in the browser's history. Null when the app opened here. */
export function routeBehind(): Route | null {
  const from: unknown = window.history.state?.from;
  return typeof from === "string" ? parseRoute(from) : null;
}
/** Whether the player came to the guide or the lessons from a game, however far they have looked around since. */
export const cameFromGame = () => beforeReading?.page === "play";

export function navigate(route: Route, { replace = false } = {}) {
  if (replace) window.location.replace(hrefFor(route));
  else window.location.hash = hrefFor(route);
}
