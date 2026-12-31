import type { ReactNode } from "react";
import { DIGITS, has } from "../../engine/grid";
import type { Digit } from "../../engine/grid";
import { capitalize } from "../../engine/techniques/words";
import { canFinish, COLORS } from "../../game/game";
import type { Color } from "../../game/game";
import { canErase, digitsLeft, notedDigits, writesNotes } from "../../game/session";
import type { Session, SessionAction, Settings } from "../../game/session";
import { COLOR_NAMES, COLOR_WORDS } from "../board/colors";
import { store, useApp } from "../store";
import { EraseIcon, FillNotesIcon, FinishIcon, RedoIcon, TipIcon, UndoIcon } from "./icons";
import { statusOf } from "./status";
import { switchMode } from "./switchMode";
import { usePress } from "./usePress";
import { say } from "../../language";

/** Everything below or beside the board. Stays in place, unseen, while a tip covers it. */
export function Controls({ session, isCovered }: { session: Session; isCovered: boolean }) {
  const settings = useApp((state) => state.settings);
  const { game, colorMode } = session;
  const isNotes = writesNotes(session);
  return (
    <div className="play-controls" inert={isCovered}>
      <p className="play-status" aria-live="polite">{statusOf(session, settings)}</p>
      <div className="play-actions" role="group" aria-label={say("Actions", "Aktionen")}>
        <Action label={say("Undo", "Zurück")} icon={<UndoIcon />} type="undo" disabled={!game.undoable.length} />
        <Action label={say("Redo", "Vor")} icon={<RedoIcon />} type="redo" disabled={!game.redoable.length} />
        {/* Finish needs notes in every cell, so there is nothing left to fill in and the two can share a place. */}
        {settings.offerFinish && canFinish(game)
          ? <Action label={say("Finish", "Ausfüllen")} icon={<FinishIcon />} type="finish" isMain />
          : <Action label={say("Fill notes", "Autonotiz")} icon={<FillNotesIcon />} type="fill-notes" />}
        <Action label={say("Tip", "Tipp")} icon={<TipIcon />} type="ask-tip" />
      </div>
      <div className="play-modes" role="group" aria-label={say("Write", "Schreiben")}>
        <Mode label={say("Digits", "Ziffer")} mode="digits" isOn={!colorMode && !isNotes} />
        <Mode label={say("Notes", "Notiz")} mode="notes" isOn={!colorMode && isNotes} />
        <Mode label={say("Colors", "Farbe")} mode="colors" isOn={colorMode} />
      </div>
      {colorMode ? <Palette session={session} /> : <Keypad session={session} settings={settings} isNotes={isNotes} />}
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

function Mode({ label, mode, isOn }: { label: string; mode: Parameters<typeof switchMode>[0]; isOn: boolean }) {
  const { handlers } = usePress(() => switchMode(mode));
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
    <div className={`play-keypad${isNotes ? " is-notes" : ""}`} role="group" aria-label={say(
      isNotes ? "Notes" : "Digits",
      isNotes ? "Notizen" : "Ziffern",
    )}>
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
      <span className="play-key-label">{say("Erase", "Löschen")}</span>
    </button>
  );
}

/** The color pen in place of the digits. */
function Palette({ session: { game, color } }: { session: Session }) {
  const { isDown, handlers } = usePress(() => store.play({ type: "clear-colors" }));
  return (
    <div className="play-keypad is-palette" role="group" aria-label={say("Colors", "Farben")}>
      {COLORS.map((other) => <ColorKey key={other} color={other} isPicked={other === color} />)}
      <button
        type="button" className={`play-key play-clear${isDown ? " is-down" : ""}`}
        disabled={!game.colors.some(Boolean)} {...handlers}
      >
        {say("Clear all colors", "Alle Farben löschen")}
      </button>
    </div>
  );
}

function ColorKey({ color, isPicked }: { color: Color; isPicked: boolean }) {
  const { isDown, handlers } = usePress(() => store.play({ type: "press-color", color }));
    return (
    <button
      type="button" className={`play-key${isPicked ? " is-picked" : ""}${isDown ? " is-down" : ""}`}
      aria-label={capitalize(COLOR_WORDS[color])} aria-pressed={isPicked} {...handlers}
    >
      <span className="play-color" data-color={COLOR_NAMES[color]} />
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
      aria-label={`${digit}, ${left ? `${left} ${say("left", "übrig")}` : say("done", "fertig")}`}
      aria-pressed={isHeld || isNoted}
      {...handlers}
    >
      <span className="play-key-digit">{digit}{" "}</span>
      <span className="play-key-label">{left || say("done", "fertig")}</span>
    </button>
  );
}
