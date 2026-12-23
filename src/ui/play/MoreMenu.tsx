import { useRef, useState } from "react";
import { notesIn } from "../../game/game";
import type { Game } from "../../game/game";
import { hrefFor } from "../router";
import { store } from "../store";
import { closeDialog, Dialog } from "./Dialog";
import { MoreIcon } from "./icons";

export function MoreMenu({ game }: { game: Game }) {
  const [open, setOpen] = useState<"menu" | "restart" | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button} type="button" className="play-header-button" aria-label="More" aria-haspopup="dialog"
        onClick={() => setOpen("menu")}
      >
        <MoreIcon />
      </button>
      {open === "menu" && (
        <Dialog
          className="play-menu"
          aria-label="More"
          style={below(button.current!)}
          onClose={() => setOpen((now) => (now === "menu" ? null : now))}
          onClick={(event) => event.target === event.currentTarget && closeDialog(event)}
        >
          <ul>
            <li>
              <button
                type="button"
                onClick={(event) => {
                  closeDialog(event);
                  setOpen("restart");
                }}
              >
                Restart puzzle
              </button>
            </li>
            <li>
              <button
                type="button"
                disabled={game.notes.every((_, cell) => !notesIn(game, cell))}
                onClick={(event) => {
                  store.play({ type: "clear-notes" });
                  closeDialog(event);
                }}
              >
                Clear all notes
              </button>
            </li>
            <li><a href={hrefFor({ page: "guide" })}>How to play</a></li>
            <li><a href={hrefFor({ page: "settings" })}>Settings</a></li>
          </ul>
        </Dialog>
      )}
      {open === "restart" && (
        <Dialog className="play-sheet" aria-labelledby="play-restart-title" onClose={() => setOpen(null)}>
          <h2 id="play-restart-title">Restart this puzzle?</h2>
          <p>Your digits and notes are cleared and the clock starts again.</p>
          <div className="play-sheet-actions">
            <button
              type="button" className="play-button is-main"
              onClick={(event) => {
                store.play({ type: "restart" });
                closeDialog(event);
              }}
            >
              Restart
            </button>
            <button type="button" className="play-button" onClick={closeDialog}>Keep playing</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function below(button: HTMLElement) {
  const { bottom, right } = button.getBoundingClientRect();
  return { top: bottom + 4, right: document.documentElement.clientWidth - right };
}
