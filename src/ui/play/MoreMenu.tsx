import { useRef, useState } from "react";
import { notesIn } from "../../game/game";
import type { Game } from "../../game/game";
import { hrefFor } from "../router";
import { store } from "../store";
import { closeDialog, closeFromOutside, Dialog } from "./Dialog";
import { MoreIcon } from "./icons";
import { say } from "../../language";

export function MoreMenu({ game }: { game: Game }) {
  const [open, setOpen] = useState<"menu" | "restart" | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button} type="button" className="play-header-button" aria-label={say("More", "Mehr")} aria-haspopup="dialog"
        onClick={() => setOpen("menu")}
      >
        <MoreIcon />
      </button>
      {open === "menu" && (
        <Dialog
          className="play-menu"
          aria-label={say("More", "Mehr")}
          style={below(button.current!)}
          onClose={() => setOpen((now) => (now === "menu" ? null : now))}
          onClick={closeFromOutside}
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
                {say("Restart puzzle", "Rätsel neu beginnen")}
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
                {say("Clear all notes", "Alle Notizen löschen")}
              </button>
            </li>
            <li><a href={hrefFor({ page: "guide" })}>{say("How to play", "Spielanleitung")}</a></li>
            <li><a href={hrefFor({ page: "settings" })}>{say("Settings", "Einstellungen")}</a></li>
          </ul>
        </Dialog>
      )}
      {open === "restart" && (
        <Dialog className="play-sheet" aria-labelledby="play-restart-title" onClose={() => setOpen(null)}>
          <h2 id="play-restart-title">{say("Restart this puzzle?", "Dieses Rätsel neu beginnen?")}</h2>
          <p>{say(
            "Your digits, notes and colors are cleared and the clock starts again.",
            "Deine Ziffern, Notizen und Farben werden gelöscht, und die Uhr beginnt von vorn.",
          )}</p>
          <div className="play-sheet-actions">
            <button
              type="button" className="play-button is-main"
              onClick={(event) => {
                store.play({ type: "restart" });
                closeDialog(event);
              }}
            >
              {say("Restart", "Neu beginnen")}
            </button>
            <button type="button" className="play-button" onClick={closeDialog}>{say("Keep playing", "Weiterspielen")}</button>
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
