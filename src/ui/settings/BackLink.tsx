import type { MouseEvent } from "react";
import { hrefFor, routeBehind } from "../router";
import { say } from "../../language";

export function BackLink() {
  const cameFrom = routeBehind();
  const isFromGame = cameFrom?.page === "play";
  // Stepping back in the history, rather than adding to it, keeps the swipe back gesture making sense.
  const goBack = (event: MouseEvent) => {
    if (!cameFrom) return;
    event.preventDefault();
    window.history.back();
  };
  return (
    <a className="settings-back" href={hrefFor({ page: isFromGame ? "play" : "home" })} onClick={goBack}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
      {say(isFromGame ? "Game" : "Home", isFromGame ? "Spiel" : "Start")}
    </a>
  );
}
