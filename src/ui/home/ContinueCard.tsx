import { CELLS } from "../../engine/grid";
import { levelName, levelOf } from "../../engine/level";
import { isGiven, notesIn, progress } from "../../game/game";
import { elapsedAt, plainLook } from "../../game/session";
import type { Session } from "../../game/session";
import { Board } from "../board/Board";
import { pickUpBoard } from "../board/carry";
import { hrefFor } from "../router";
import { useApp } from "../store";
import { formatTime } from "../formatTime";
import { percent } from "./percent";
import { say } from "../../language";

export function ContinueCard({ session }: { session: Session }) {
  const { game } = session;
  const showTimer = useApp((state) => state.settings.showTimer);
  const facts = [`${percent(progress(game))} ${say("filled", "gefüllt")}`, showTimer && formatTime(elapsedAt(session, Date.now()))];
  return (
    <a className="home-continue" href={hrefFor({ page: "play" })} onClick={pickUpBoard}>
      <div className="home-picture" aria-hidden="true">
        <Board
          looks={CELLS.map((cell) => plainLook(game.values[cell], isGiven(game, cell), notesIn(game, cell), game.colors[cell]))}
          twist={game.puzzle}
        />
      </div>
      <div className="home-continue-text">
        <h2>{levelName(levelOf(game.puzzle))}</h2>
        <p className="home-quiet">{facts.filter(Boolean).join(", ")}</p>
        <span className="home-button">{say("Continue", "Weiter")}</span>
      </div>
    </a>
  );
}
