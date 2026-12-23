import { useEffect, useMemo, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { isSolved } from "../../game/game";
import { cellAt } from "../../engine/grid";
import { lookOf } from "../../game/session";
import type { Session } from "../../game/session";
import { Board } from "../board/Board";
import { store, useApp } from "../store";
import { useLoneClick } from "./usePress";

const CENTER = 40;

/** The board with its input: taps, drags, and focus for keyboards. */
export function PlayBoard({ session }: { session: Session }) {
  const settings = useApp((state) => state.settings);
  const looks = useMemo(() => lookOf(session, settings), [session, settings]);
  const board = useRef<HTMLDivElement>(null);
  const { noteTouch, isLoneClick } = useLoneClick();
  const { cursor, selection } = session;

  useEffect(() => {
    if (cursor === null || !board.current!.contains(document.activeElement)) return;
    board.current!.querySelector<HTMLElement>(`[data-cell="${cursor}"]`)!.focus({ preventScroll: true });
  }, [cursor]);

  const endTouch = (event: PointerEvent) => {
    noteTouch(event);
    if (event.isPrimary) store.play({ type: "touch-end" });
  };
  return (
    <Board
      ref={board}
      className={`play-board${isSolved(session.game) ? " is-solved" : ""}`}
      looks={looks}
      selection={selection}
      focusCell={cursor ?? CENTER}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        store.play({ type: "touch-start", cell: cellUnder(event) });
      }}
      onPointerMove={(event) => {
        if (event.isPrimary && event.currentTarget.hasPointerCapture(event.pointerId)) {
          store.play({ type: "touch-move", cell: cellUnder(event) });
        }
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

/** The cell at the pointer, or the nearest one while a drag strays off the board. */
function cellUnder({ currentTarget: board, clientX, clientY }: PointerEvent) {
  const { left, top } = board.getBoundingClientRect();
  const index = (offset: number, size: number) => Math.min(8, Math.max(0, Math.floor((offset / size) * 9)));
  return cellAt(
    index(clientY - top - board.clientTop, board.clientHeight),
    index(clientX - left - board.clientLeft, board.clientWidth),
  );
}
