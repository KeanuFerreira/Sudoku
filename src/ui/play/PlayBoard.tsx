import { useEffect, useMemo, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { isSolved } from "../../game/game";
import { cellAt, columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { lookOf } from "../../game/session";
import type { Session } from "../../game/session";
import { Board } from "../board/Board";
import { store, useApp } from "../store";
import { useLoneClick } from "./usePress";

const CENTER = 40;
/** How far from the middle of its cell, in cells, a finger must be to leave it. More than half, so a tap near an edge may slip. */
const REACH = 0.75;

/** The board with its input: taps, drags, and focus for keyboards. */
export function PlayBoard({ session }: { session: Session }) {
  const settings = useApp((state) => state.settings);
  const looks = useMemo(() => lookOf(session, settings), [session, settings]);
  const board = useRef<HTMLDivElement>(null);
  const { noteTouch, isLoneClick } = useLoneClick();
  const { cursor, selection } = session;
  // The finger on the board. Not always the first one down: the other thumb may still rest on a key.
  const finger = useRef<number | null>(null);

  useEffect(() => {
    if (cursor === null || !board.current!.contains(document.activeElement)) return;
    board.current!.querySelector<HTMLElement>(`[data-cell="${cursor}"]`)!.focus({ preventScroll: true });
  }, [cursor]);

  const endTouch = (event: PointerEvent) => {
    noteTouch(event);
    if (event.pointerId !== finger.current) return;
    finger.current = null;
    store.play({ type: "touch-end" });
  };
  return (
    <Board
      ref={board}
      className={`play-board${isSolved(session.game) ? " is-solved" : ""}`}
      looks={looks}
      twist={session.game.puzzle}
      selection={selection}
      focusCell={cursor ?? CENTER}
      onPointerDown={(event) => {
        if (finger.current !== null || event.button !== 0) return;
        finger.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        store.play({ type: "touch-start", cell: cellUnder(event) });
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== finger.current) return;
        const { touch } = store.getState().session!;
        if (touch) store.play({ type: "touch-move", cell: cellUnder(event, touch.last) });
      }}
      onPointerUp={endTouch}
      onPointerCancel={endTouch}
      onClick={(event: MouseEvent) => {
        const cell = (event.target as Element).closest<HTMLElement>("[data-cell]")?.dataset.cell;
        if (cell && isLoneClick(event)) store.play({ type: "tap", cell: Number(cell) });
      }}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
}

/** The cell at the pointer, or the nearest one while a drag strays off the board. Stays with `current` until clearly out of it. */
function cellUnder({ currentTarget: board, clientX, clientY }: PointerEvent, current?: Cell): Cell {
  const { left, top } = board.getBoundingClientRect();
  const row = ((clientY - top - board.clientTop) / board.clientHeight) * 9;
  const column = ((clientX - left - board.clientLeft) / board.clientWidth) * 9;
  if (current !== undefined) {
    const distance = Math.max(Math.abs(row - rowOf(current) - 0.5), Math.abs(column - columnOf(current) - 0.5));
    if (distance < REACH) return current;
  }
  const index = (position: number) => Math.min(8, Math.max(0, Math.floor(position)));
  return cellAt(index(row), index(column));
}
