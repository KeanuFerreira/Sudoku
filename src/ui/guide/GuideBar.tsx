import { isSolved } from "../../game/game";
import { cameFromGame, hrefFor } from "../router";
import { useApp } from "../store";
import { say } from "../../language";

/** The ways out at the top of a guide page. */
export function GuideBar({ backTo }: { backTo: "home" | "guide" }) {
  const isPlaying = useApp(({ session }) => session !== null && !isSolved(session.game));
  return (
    <nav className="guide-bar" aria-label={say("Back", "Zurück")}>
      <a className="guide-back" href={hrefFor({ page: backTo })}>
        <Chevron direction="left" />
        {backTo === "home" ? say("Home", "Start") : say("Guide", "Anleitung")}
      </a>
      {isPlaying && cameFromGame() && (
        <a className="guide-to-game" href={hrefFor({ page: "play" })}>{say("Back to your game", "Zurück zum Spiel")}</a>
      )}
    </nav>
  );
}

export const Chevron = ({ direction }: { direction: "left" | "right" }) => (
  <svg className="guide-chevron" viewBox="0 0 24 24" aria-hidden="true">
    <path d={direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
  </svg>
);
