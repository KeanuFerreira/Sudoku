import type { Session } from "../../game/session";
import { store } from "../store";

/** Several cells only take notes, so going back to digits lets go of them. */
export function switchMode(session: Session, toNotes: boolean) {
  if (!toNotes && session.selection.length > 1) store.play({ type: "deselect" });
  store.play({ type: "set-notes-mode", on: toNotes });
}
