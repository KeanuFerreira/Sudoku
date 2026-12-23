import { useEffect, useRef } from "react";
import { levelName } from "../../engine/level";
import type { Level } from "../../engine/level";
import { percent } from "./percent";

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
        <h2 id="home-dialog-title">Start a new {levelName(level)} game?</h2>
        <p>{describeLoss(unfinished)} The new game takes its place.</p>
        <div className="home-dialog-buttons">
          <button className="home-button is-quiet" value="keep">Keep my game</button>
          <button className="home-button" value="replace">Start new game</button>
        </div>
      </form>
    </dialog>
  );
}

const describeLoss = ({ level, share }: UnfinishedGame) =>
  `Your ${levelName(level)} game ${share < 0.01 ? "has just started" : `is ${percent(share)} done`}.`;
