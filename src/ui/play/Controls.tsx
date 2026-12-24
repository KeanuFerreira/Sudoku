import type { ReactNode } from "react";
import { DIGITS, has } from "../../engine/grid";
import type { Digit } from "../../engine/grid";
import { canFinish } from "../../game/game";
import { canErase, digitsLeft, notedDigits, writesNotes } from "../../game/session";
import type { Session, SessionAction, Settings } from "../../game/session";
import { store, useApp } from "../store";
import { EraseIcon, FillNotesIcon, FinishIcon, RedoIcon, TipIcon, UndoIcon } from "./icons";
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
        {/* Finish needs notes in every cell, so there is nothing left to fill in and the two can share a place. */}
        {settings.offerFinish && canFinish(game)
          ? <Action label="Finish" icon={<FinishIcon />} type="finish" isMain />
          : <Action label="Fill notes" icon={<FillNotesIcon />} type="fill-notes" />}
        <Action label="Tip" icon={<TipIcon />} type="ask-tip" />
      </div>
      <div className="play-modes" role="group" aria-label="Write">
        <Mode label="Digits" toNotes={false} isOn={!isNotes} />
        <Mode label="Notes" toNotes isOn={isNotes} />
      </div>
      <Keypad session={session} settings={settings} isNotes={isNotes} />
    </div>
  );
}

interface ActionProps {
  label: string;
  icon: ReactNode;
  type: Extract<SessionAction["type"], "undo" | "redo" | "fill-notes" | "finish" | "ask-tip">;
  disabled?: boolean;
  isMain?: boolean;
}

function Action({ label, icon, type, disabled, isMain }: ActionProps) {
  const { handlers } = usePress(() => store.play({ type }));
  return (
    <button type="button" className={`play-action${isMain ? " is-main" : ""}`} disabled={disabled} {...handlers}>
      {icon}
      {label}
    </button>
  );
}

function Mode({ label, toNotes, isOn }: { label: string; toNotes: boolean; isOn: boolean }) {
  const { handlers } = usePress(() => switchMode(toNotes));
  return <button type="button" aria-pressed={isOn} {...handlers}>{label}</button>;
}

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
          isShown={session.shown === digit}
          isNoted={has(noted, digit)}
        />
      ))}
      <EraseKey disabled={!canErase(session)} />
    </div>
  );
}

function EraseKey({ disabled }: { disabled: boolean }) {
  const { isDown, handlers } = usePress(() => store.play({ type: "erase" }));
  return (
    <button type="button" className={`play-key play-erase${isDown ? " is-down" : ""}`} disabled={disabled} {...handlers}>
      <EraseIcon />
      <span className="play-key-label">Erase</span>
    </button>
  );
}

interface DigitKeyProps {
  digit: Digit;
  left: number;
  isHeld: boolean;
  isShown: boolean;
  isNoted: boolean;
}

function DigitKey({ digit, left, isHeld, isShown, isNoted }: DigitKeyProps) {
  const { isDown, handlers } = usePress(
    () => store.play({ type: "press", digit }),
    () => store.play({ type: "show", digit }),
  );
  const state = `${isHeld ? " is-held" : ""}${isShown ? " is-shown" : ""}${isNoted ? " is-noted" : ""}${isDown ? " is-down" : ""}${left ? "" : " is-done"}`;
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
