import { useEffect, useMemo, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { isSolved } from "../../game/game";
import { cellAt, columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { lookOf } from "../../game/session";
import type { Session } from "../../game/session";
import { Board } from "../board/Board";
import { store, useApp } from "../store";
import { LONG_PRESS, settlePress, useLoneClick } from "./usePress";
import { useRipple } from "./useRipple";

const CENTER = 40;
/** How far from the middle of its cell, in cells, a finger must be to leave it. More than half, so a tap near an edge may slip. */
const REACH = 0.75;
/** How many pixels a finger must move to drag. The board can still be growing, and then cells pass by under one that rests. */
const TREMBLE = 8;

/** The board with its input: taps, drags, and focus for keyboards. */
export function PlayBoard({ session }: { session: Session }) {
  const settings = useApp((state) => state.settings);
  const looks = useMemo(() => lookOf(session, settings), [session, settings]);
  const board = useRef<HTMLDivElement>(null);
  const { noteTouch, stopClick, isLoneClick } = useLoneClick();
  const { cursor, selection } = session;
  // The finger that counts is the latest on the board, unless the one before it is in the middle of a drag.
  const finger = useRef<number | null>(null);
  const isDragging = useRef(false);
  const landing = useRef({ x: 0, y: 0 });
  const holdTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  useEffect(() => {
    if (cursor === null || !board.current!.contains(document.activeElement)) return;
    board.current!.querySelector<HTMLElement>(`[data-cell="${cursor}"]`)!.focus({ preventScroll: true });
  }, [cursor]);
  useRipple(board, session.event);

  const endTouch = (event: PointerEvent) => {
    noteTouch(event);
    if (event.pointerId !== finger.current) return;
    finger.current = null;
    window.clearTimeout(holdTimer.current);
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
        if (event.button !== 0 || (finger.current !== null && isDragging.current)) return;
        settlePress();
        isDragging.current = false;
        finger.current = event.pointerId;
        landing.current = { x: event.clientX, y: event.clientY };
        event.currentTarget.setPointerCapture(event.pointerId);
        store.play({ type: "touch-start", cell: cellUnder(event) });
        window.clearTimeout(holdTimer.current);
        // The session knows whether this is still a hold: the finger may have moved, or another one may have done something.
        holdTimer.current = window.setTimeout(() => store.play({ type: "hold" }), LONG_PRESS);
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== finger.current) return;
        const { touch } = store.getState().session!;
        const { x, y } = landing.current;
        if (!touch || (!isDragging.current && Math.hypot(event.clientX - x, event.clientY - y) < TREMBLE)) return;
        const cell = cellUnder(event, touch.last);
        if (cell !== touch.last) isDragging.current = true;
        store.play({ type: "touch-move", cell });
      }}
      onPointerUp={endTouch}
      onPointerCancel={endTouch}
      onTouchEnd={stopClick}
      onClick={(event: MouseEvent) => {
        const cell = (event.target as Element).closest<HTMLElement>("[data-cell]")?.dataset.cell;
        if (cell && isLoneClick(event)) store.play({ type: "tap", cell: Number(cell) });
      }}
      onContextMenu={(event) => event.preventDefault()}
    />
  );
}

/** The cell at the pointer, or the nearest one while a drag strays off the board. Stays with `current` until clearly out of it. */
function cellUnder({ currentTarget: board, clientX, clientY }: PointerEvent<HTMLElement>, current?: Cell): Cell {
  const { left, top, width } = board.getBoundingClientRect();
  const scale = width / board.offsetWidth; // Not 1 while the board is still growing into its place.
  const row = (((clientY - top) / scale - board.clientTop) / board.clientHeight) * 9;
  const column = (((clientX - left) / scale - board.clientLeft) / board.clientWidth) * 9;
  if (current !== undefined) {
    const distance = Math.max(Math.abs(row - rowOf(current) - 0.5), Math.abs(column - columnOf(current) - 0.5));
    if (distance < REACH) return current;
  }
  const index = (position: number) => Math.min(8, Math.max(0, Math.floor(position)));
  return cellAt(index(row), index(column));
}
