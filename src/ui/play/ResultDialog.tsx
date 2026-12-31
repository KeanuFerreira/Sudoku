import { useState } from "react";
import { levelName } from "../../engine/level";
import type { Result } from "../../game/store";
import { navigate } from "../router";
import { store, useApp } from "../store";
import { closeDialog, Dialog } from "./Dialog";
import { formatTime } from "../formatTime";
import { say } from "../../language";

export function ResultDialog({ result }: { result: Result }) {
  const isMaking = useApp((state) => state.making !== null);
  const [hasFailed, setHasFailed] = useState(false);
  const playAgain = async () => {
    setHasFailed(false);
    setHasFailed(!(await store.startGame(result.level)));
  };
  const goHome = () => {
    store.cancelStart();
    navigate({ page: "home" });
  };
  return (
    <Dialog className="play-sheet play-result" aria-labelledby="play-result-title" onClose={goHome}>
      <h2 id="play-result-title">{say("Solved", "Gelöst")}</h2>
      {result.isBest && <p className="play-result-best"><mark>{say("Best time", "Bestzeit")}</mark></p>}
      <dl>
        <div><dt>{say("Time", "Zeit")}</dt><dd>{formatTime(result.time)}</dd></div>
        <div><dt>{say("Mistakes", "Fehler")}</dt><dd>{result.mistakes}</dd></div>
        <div><dt>{say("Tips used", "Genutzte Tipps")}</dt><dd>{result.tips}</dd></div>
      </dl>
      {result.tips > 0 && <p className="play-result-hint">{say("Best times count only without tips.", "Bestzeiten zählen nur ohne Tipps.")}</p>}
      <div className="play-sheet-actions">
        <button type="button" className="play-button is-main" disabled={isMaking} aria-busy={isMaking} onClick={playAgain}>
          {isMaking
            ? say("Making a puzzle", "Rätsel wird erstellt")
            : say(`New ${levelName(result.level)} game`, `Neues Spiel „${levelName(result.level)}“`)}
        </button>
        <button type="button" className="play-button" onClick={closeDialog}>{say("Home", "Start")}</button>
      </div>
      <p className="play-result-problem" role="status">{hasFailed && say(
        "Could not make a puzzle. Try again.",
        "Rätsel ließ sich nicht erstellen. Versuch es nochmal.",
      )}</p>
    </Dialog>
  );
}
