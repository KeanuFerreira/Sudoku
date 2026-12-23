import { parseRoute } from "../router";
import type { Route } from "../router";

let previous: Route | null = null;
let isFromGame = false;

window.addEventListener("hashchange", ({ oldURL }) => {
  previous = parseRoute(new URL(oldURL).hash);
  if (previous.page !== "guide" && previous.page !== "technique") isFromGame = previous.page === "play";
});

/** The page the player just came from. */
export const previousRoute = () => previous;
/** Whether the player came to the guide from the game, however far they have looked around in it since. */
export const cameFromGame = () => isFromGame;
