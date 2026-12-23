import { useEffect } from "react";
import type { Puzzle } from "../../engine/generate";
import { store } from "../store";

/** Runs the clock while the play screen is in view, and saves the time when the app goes to the background. */
export function useClock(puzzle: Puzzle) {
  useEffect(() => {
    const sync = (event?: Event) => {
      const isInView = event?.type !== "pagehide" && !document.hidden;
      store.play({ type: isInView ? "resume" : "pause" });
      if (!isInView) store.save();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", sync);
      window.removeEventListener("pageshow", sync);
      store.play({ type: "pause" });
    };
  }, [puzzle]);
}
