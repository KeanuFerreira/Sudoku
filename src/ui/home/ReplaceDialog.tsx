import { useEffect, useRef } from "react";
import { levelName } from "../../engine/level";
import type { Level } from "../../engine/level";
import { percent } from "./percent";
import { say } from "../../language";

export interface UnfinishedGame {
  level: Level;
  /** Share of the empty cells filled so far, 0...1. */
  share: number;
}

interface ReplaceDialogProps {
  level: Level;
  unfinished: UnfinishedGame;
  onAnswer: (replaces: boolean) => void;
}

/** Asks before a new game takes the place of the unfinished one. */
export function ReplaceDialog({ level, unfinished, onAnswer }: ReplaceDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current!.showModal();
    // Otherwise the first button gets the focus, and Safari then rings it as if it had been chosen.
    dialog.current!.focus();
  }, []);
  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className="home-dialog"
      aria-labelledby="home-dialog-title"
      onClose={() => onAnswer(dialog.current!.returnValue === "replace")}
      onClick={(event) => event.target === dialog.current && dialog.current.close()}
    >
      <form method="dialog">
        <h2 id="home-dialog-title">{say(`Start a new ${levelName(level)} game?`, `Neues Spiel „${levelName(level)}“ beginnen?`)}</h2>
        <p>{describeLoss(unfinished)} {say("The new game takes its place.", "Das neue Spiel tritt an seine Stelle.")}</p>
        <div className="home-dialog-buttons">
          <button className="home-button is-quiet" value="keep">{say("Keep my game", "Mein Spiel behalten")}</button>
          <button className="home-button" value="replace">{say("Start new game", "Neu beginnen")}</button>
        </div>
      </form>
    </dialog>
  );
}

const describeLoss = ({ level, share }: UnfinishedGame) =>
  say(
    `Your ${levelName(level)} game ${share < 0.01 ? "has just started" : `is ${percent(share)} done`}.`,
    `Dein Spiel „${levelName(level)}“ ${share < 0.01 ? "hat gerade erst begonnen" : `ist zu ${percent(share)} fertig`}.`,
  );
