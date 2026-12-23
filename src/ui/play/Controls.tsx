import type { ReactNode } from "react";
import { DIGITS, has } from "../../engine/grid";
import type { Digit } from "../../engine/grid";
import { canErase, digitsLeft, notedDigits, writesNotes } from "../../game/session";
import type { Session, SessionAction, Settings } from "../../game/session";
import { store, useApp } from "../store";
import { EraseIcon, FillNotesIcon, RedoIcon, TipIcon, UndoIcon } from "./icons";
import { statusOf } from "./status";
import { switchMode } from "./switchMode";
import { usePress } from "./usePress";

/** Everything below or beside the board. Stays in place, unseen, while a tip covers it. */
export function Controls({ session, isCovered }: { session: Session; isCovered: boolean }) {
  const settings = useApp((state) => state.settings);
  const { game } = session;
  const isNotes = writesNotes(session);
  return (
    <div className="play-controls" inert={isCovered}>
      <p className="play-status" aria-live="polite">{statusOf(session, settings)}</p>
      <div className="play-actions" role="group" aria-label="Actions">
        <Action label="Undo" icon={<UndoIcon />} type="undo" disabled={!game.undoable.length} />
        <Action label="Redo" icon={<RedoIcon />} type="redo" disabled={!game.redoable.length} />
        <Action label="Fill notes" icon={<FillNotesIcon />} type="fill-notes" />
        <Action label="Tip" icon={<TipIcon />} type="ask-tip" />
      </div>
      <div className="play-modes" role="group" aria-label="Write">
        <button type="button" aria-pressed={!isNotes} onClick={() => switchMode(session, false)}>Digits</button>
        <button type="button" aria-pressed={isNotes} onClick={() => switchMode(session, true)}>Notes</button>
      </div>
      <Keypad session={session} settings={settings} isNotes={isNotes} />
    </div>
  );
}

interface ActionProps {
  label: string;
  icon: ReactNode;
  type: Extract<SessionAction["type"], "undo" | "redo" | "fill-notes" | "ask-tip">;
  disabled?: boolean;
}

const Action = ({ label, icon, type, disabled }: ActionProps) => (
  <button type="button" className="play-action" disabled={disabled} onClick={() => store.play({ type })}>
    {icon}
    {label}
  </button>
);

interface KeypadProps {
  session: Session;
  settings: Settings;
  isNotes: boolean;
}

function Keypad({ session, settings, isNotes }: KeypadProps) {
  const noted = isNotes ? notedDigits(session) : 0;
  return (
    <div className={`play-keypad${isNotes ? " is-notes" : ""}`} role="group" aria-label={isNotes ? "Notes" : "Digits"}>
      {DIGITS.map((digit) => (
        <DigitKey
          key={digit}
          digit={digit}
          left={digitsLeft(session.game, digit, settings)}
          isHeld={session.held === digit}
          isNoted={has(noted, digit)}
        />
      ))}
      <button
        type="button"
        className="play-key play-erase"
        disabled={!canErase(session)}
        onClick={() => store.play({ type: "erase" })}
      >
        <EraseIcon />
        <span className="play-key-label">Erase</span>
      </button>
    </div>
  );
}

interface DigitKeyProps {
  digit: Digit;
  left: number;
  isHeld: boolean;
  isNoted: boolean;
}

function DigitKey({ digit, left, isHeld, isNoted }: DigitKeyProps) {
  const { isDown, handlers } = usePress((isLong) => store.play({ type: "press", digit, flip: isLong }));
  const state = `${isHeld ? " is-held" : ""}${isNoted ? " is-noted" : ""}${isDown ? " is-down" : ""}${left ? "" : " is-done"}`;
  return (
    <button
      type="button"
      className={`play-key${state}`}
      aria-label={`${digit}, ${left ? `${left} left` : "done"}`}
      aria-pressed={isHeld || isNoted}
      {...handlers}
    >
      <span className="play-key-digit">{digit}{" "}</span>
      <span className="play-key-label">{left || "done"}</span>
    </button>
  );
}
