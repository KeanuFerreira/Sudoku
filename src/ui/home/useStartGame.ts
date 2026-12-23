import { useEffect, useRef, useState } from "react";
import type { Difficulty } from "../../engine/difficulty";
import { navigate } from "../router";
import { store } from "../store";

/** Starts a game and goes to it. Leaving the page cancels a puzzle that is still being made. */
export function useStartGame() {
  const [failed, setFailed] = useState<Difficulty | null>(null);
  const latest = useRef(0);

  const start = async (difficulty: Difficulty) => {
    const attempt = ++latest.current;
    const { session, records } = store.getState();
    const isFirstGame = !session && !Object.keys(records).length;
    setFailed(null);
    const hasStarted = await store.startGame(difficulty);
    if (attempt !== latest.current) return;
    if (!hasStarted) return setFailed(difficulty);
    if (isFirstGame) askToKeepSavedGames();
    navigate({ page: "play" });
  };

  const cancel = () => {
    latest.current++;
    store.cancelStart();
  };
  useEffect(() => cancel, []);

  return { failed, start, cancel };
}

/** Browsers may clear a site's saved data when space runs low, unless it asks to keep it. */
function askToKeepSavedGames() {
  navigator.storage?.persist?.().catch(() => {});
}
