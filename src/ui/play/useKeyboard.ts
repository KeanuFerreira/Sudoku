import { useEffect } from "react";
import { COLORS } from "../../game/game";
import { writesNotes } from "../../game/session";
import type { Session, SessionAction } from "../../game/session";
import { store } from "../store";
import { switchMode } from "./switchMode";

const DIRECTIONS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const;

export function useKeyboard() {
  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

function onKeyDown(event: KeyboardEvent) {
  const { session } = store.getState();
  if (!session || document.querySelector("dialog[open]") || isWithin(event, "input, textarea, select")) return;

  const isShortcut = event.metaKey || event.ctrlKey || event.altKey;
  if (!isShortcut && !event.repeat && event.key.toLowerCase() === "n") {
    return switchMode(session.colorMode || !writesNotes(session) ? "notes" : "digits");
  }

  const action = isShortcut ? shortcutFor(event) : actionFor(event, session);
  if (!action) return;
  event.preventDefault();
  store.play(action);
}

const isWithin = (event: KeyboardEvent, selector: string) => event.target instanceof Element && !!event.target.closest(selector);

function shortcutFor(event: KeyboardEvent): SessionAction | null {
  const key = event.key.toLowerCase();
  if (event.altKey) return null;
  if (key === "z") return { type: event.shiftKey ? "redo" : "undo" };
  return key === "y" && event.ctrlKey ? { type: "redo" } : null;
}

function actionFor(event: KeyboardEvent, { tip, colorMode }: Session): SessionAction | null {
  const hasTip = tip !== null;
  if (event.key in DIRECTIONS) {
    // Inside the tip card the arrows scroll a long explanation.
    if (isWithin(event, ".play-tip")) return null;
    return { type: "move", direction: DIRECTIONS[event.key as keyof typeof DIRECTIONS], extend: event.shiftKey };
  }
  if (event.repeat) return null;

  // With Shift the character changes, but not the key it is printed on.
  const digit = Number(/^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1]);
  if (digit && colorMode) return COLORS.includes(digit) ? { type: "press-color", color: digit, typed: true } : null;
  if (digit) return { type: "press", digit, flip: event.shiftKey };
  switch (event.key) {
    case "c":
    case "C":
      return { type: "set-color-mode", on: !colorMode };
    case "0":
    case "Backspace":
    case "Delete":
      return { type: "erase" };
    case "h":
    case "H":
      return { type: "ask-tip" };
    case "Enter":
      return hasTip && !isWithin(event, "button, a") ? { type: "advance-tip" } : null;
    case "Escape":
      return { type: hasTip ? "dismiss-tip" : "deselect" };
    default:
      return null;
  }
}
