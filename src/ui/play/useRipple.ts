import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { columnOf, rowOf } from "../../engine/grid";
import type { GameEvent } from "../../game/session";

/** A quiet ripple over every row, column or box that a digit has just completed. It starts at that digit. */
export function useRipple(board: RefObject<HTMLElement | null>, event: GameEvent | null) {
  const latest = useRef(event);
  useEffect(() => {
    // Coming back from another page shows the same event again.
    if (event === latest.current) return;
    latest.current = event;
    if (!event?.completed.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const [start] = event.completed;
    const color = getComputedStyle(board.current!).getPropertyValue("--cell-selected");
    for (const cell of event.completed) {
      const steps = Math.max(Math.abs(rowOf(cell) - rowOf(start)), Math.abs(columnOf(cell) - columnOf(start)));
      const square = board.current!.querySelector<HTMLElement>(`[data-cell="${cell}"]`)!;
      square.animate([{ backgroundColor: color, offset: 0.4 }], {
        duration: 450,
        delay: steps * 35,
        easing: "ease-in-out",
        // A color of the player's hides the cell under it, so there it has to ripple itself.
        pseudoElement: square.dataset.color ? "::before" : null,
      });
    }
  }, [board, event]);
}
