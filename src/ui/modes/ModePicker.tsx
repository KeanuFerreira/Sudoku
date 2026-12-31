import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { MODE_INFO, MODES } from "../../engine/modes/modes";
import type { Mode } from "../../engine/modes/modes";
import { ModePicture } from "./ModePicture";
import "./ModePicker.css";
import { say } from "../../language";

interface ModePickerProps {
  value: Mode;
  onChange: (mode: Mode) => void;
}

/** One tile per game mode, and the rule of the chosen one below them. */
export function ModePicker({ value, onChange }: ModePickerProps) {
  const id = useId();
  const row = useRef<HTMLDivElement>(null);
  const timer = useRef(0);

  useLayoutEffect(() => {
    // Also calls back once at the start, before anything is painted.
    const observer = new ResizeObserver(() => showChosen(row.current!, "instant"));
    observer.observe(row.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    // Some people tap twice. If the row moved at once, the second tap would choose another tile. Keys need no wait.
    const wait = row.current!.querySelector(":focus-visible") ? 0 : 350;
    timer.current = window.setTimeout(() => showChosen(row.current!), wait);
    return () => clearTimeout(timer.current);
  }, [value]);

  return (
    <div className="mode-picker">
      <div
        ref={row}
        className="mode-tiles"
        role="radiogroup"
        aria-label={say("Game mode", "Spielmodus")}
        // The player has begun to swipe the row, so it shouldn't move by itself anymore.
        onPointerCancel={() => clearTimeout(timer.current)}
      >
        {MODES.map((mode) => (
          <label key={mode} className={`mode-tile${mode === value ? " is-chosen" : ""}`}>
            <input
              type="radio"
              name={id}
              value={mode}
              checked={mode === value}
              onChange={() => onChange(mode)}
              aria-describedby={`${id}-${mode}`}
            />
            <ModePicture mode={mode} />
            {MODE_INFO[mode].name}
          </label>
        ))}
      </div>
      <div className="mode-rules">
        {MODES.map((mode) => (
          <p key={mode} id={`${id}-${mode}`} className={mode === value ? "is-chosen" : ""}>{MODE_INFO[mode].rule}</p>
        ))}
      </div>
    </div>
  );
}

/** Scrolls the row just far enough to show the chosen tile and something of its neighbors. Never scrolls the page. */
function showChosen(row: HTMLElement, behavior: ScrollBehavior = "auto") {
  const { offsetLeft: left, offsetWidth: width } = row.querySelector<HTMLElement>(".is-chosen")!;
  const middle = left + (width - row.clientWidth) / 2;
  // None in large text, where the neighbors don't fit.
  const slack = Math.max(0, row.clientWidth / 2 - 1.5 * width);
  row.scrollTo({ left: Math.min(middle + slack, Math.max(middle - slack, row.scrollLeft)), behavior });
}
