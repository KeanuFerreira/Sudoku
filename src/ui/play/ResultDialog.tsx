import { useState } from "react";
import { levelName } from "../../engine/level";
import type { Result } from "../../game/store";
import { navigate } from "../router";
import { store, useApp } from "../store";
import { closeDialog, Dialog } from "./Dialog";
import { formatTime } from "../formatTime";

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
      <h2 id="play-result-title">Solved</h2>
      {result.isBest && <p className="play-result-best"><mark>Best time</mark></p>}
      <dl>
        <div><dt>Time</dt><dd>{formatTime(result.time)}</dd></div>
        <div><dt>Mistakes</dt><dd>{result.mistakes}</dd></div>
        <div><dt>Tips used</dt><dd>{result.tips}</dd></div>
      </dl>
      {result.tips > 0 && <p className="play-result-hint">Best times count only without tips.</p>}
      {result.tips === 0 && result.isWorkedOut && (
        <p className="play-result-hint">Best times count only if every cell is down to one note before you press Finish.</p>
      )}
      <div className="play-sheet-actions">
        <button type="button" className="play-button is-main" disabled={isMaking} aria-busy={isMaking} onClick={playAgain}>
          {isMaking ? "Making a puzzle" : `New ${levelName(result.level)} game`}
        </button>
        <button type="button" className="play-button" onClick={closeDialog}>Home</button>
      </div>
      <p className="play-result-problem" role="status">{hasFailed && "Could not make a puzzle. Try again."}</p>
    </Dialog>
  );
}
