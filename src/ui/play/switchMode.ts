import { store } from "../store";

/** Several cells only take notes and colors, so going back to digits lets go of them. */
export function switchMode(to: "digits" | "notes" | "colors") {
  const { session } = store.getState();
  if (to === "digits" && session && session.selection.length > 1) store.play({ type: "deselect" });
  store.play(to === "colors" ? { type: "set-color-mode", on: true } : { type: "set-notes-mode", on: to === "notes" });
}
