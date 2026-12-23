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

const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
export const useRoute = () => parseRoute(useSyncExternalStore(subscribe, () => window.location.hash));

export function navigate(route: Route, { replace = false } = {}) {
  if (replace) window.location.replace(hrefFor(route));
  else window.location.hash = hrefFor(route);
}
