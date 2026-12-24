import { useEffect, useRef } from "react";
import { inputOf } from "../../game/study";
import type { Study, StudyAction } from "../../game/study";
import { learning } from "./learning";

const DIRECTIONS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" } as const;

/** The same keys as in a game. Enter does what the main button does, unless something else has the focus. */
export function useLessonKeys(onEnter?: () => void) {
  const enter = useRef(onEnter);
  useEffect(() => void (enter.current = onEnter));
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { study } = learning.getState();
      if (!study || event.metaKey || event.ctrlKey || event.altKey) return;
      const action = actionFor(event, study);
      // Arrows work from anywhere, and take the focus to the board, where Enter taps the cell.
      if (action?.type === "move" && !isWithin(event, ".lesson-board")) {
        document.querySelector<HTMLElement>('.lesson-board [tabindex="0"]')!.focus({ preventScroll: true });
      }
      if (action) learning.act(action);
      else if (event.key === "Enter" && !event.repeat && !isWithin(event, "button, a") && enter.current) enter.current();
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

const isWithin = (event: KeyboardEvent, selector: string) => event.target instanceof Element && !!event.target.closest(selector);

function actionFor(event: KeyboardEvent, study: Study): StudyAction | null {
  const isOpen = inputOf(study) !== null;
  if (event.key in DIRECTIONS) return isOpen ? { type: "move", direction: DIRECTIONS[event.key as keyof typeof DIRECTIONS] } : null;
  if (event.repeat) return null;
  const digit = Number(/^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1]);
  if (digit) return isOpen ? { type: "press", digit } : null;
  switch (event.key) {
    case "Enter":
    case " ":
      return isOpen && study.selected !== null && isWithin(event, "[data-cell]") ? { type: "tap", cell: study.selected } : null;
    case "h":
    case "H":
      return study.mode === "alone" ? { type: "next" } : null;
    case "Escape":
      return { type: study.counter ? "resume" : "let-go" };
    default:
      return null;
  }
}
