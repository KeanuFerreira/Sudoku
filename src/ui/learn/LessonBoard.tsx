import { useEffect, useRef } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { cellAt, CELLS, columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { inputOf, searchOf, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import { Board } from "../board/Board";
import { settlePress, useLoneClick } from "../play/usePress";
import { Drawing } from "./Drawing";
import { learning } from "./learning";
import type { Picture } from "./picture";

const CENTER = 40;
/** How far beside a cell, in cells, a finger still finds the note it is after. */
const SLACK = 1 / 3;

/** The board of a lesson. It takes taps and keyboard focus while there is something to cross out. Otherwise it is a picture. */
export function LessonBoard({ study, picture }: { study: Study; picture: Picture }) {
  const board = useRef<HTMLDivElement>(null);
  const { noteTouch, stopClick, isLoneClick } = useLoneClick();
  const down = useRef<{ pointerId: number; cell: Cell } | null>(null);
  const { selected } = study;
  const isOpen = inputOf(study) !== null;

  useEffect(() => {
    if (selected === null || !board.current!.contains(document.activeElement)) return;
    board.current!.querySelector<HTMLElement>(`[data-cell="${selected}"]`)!.focus({ preventScroll: true });
  }, [selected]);

  return (
    <Board
      ref={board}
      className={`lesson-board${isOpen ? " is-open" : ""}${picture.hasLens ? " has-lens" : ""}${picture.isLit ? " is-lit" : ""}`}
      looks={picture.looks}
      selection={selected === null ? [] : [selected]}
      focusCell={isOpen ? selected ?? CENTER : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0 || !isOpen) return;
        settlePress();
        down.current = { pointerId: event.pointerId, cell: cellUnder(event, study) };
      }}
      // As every note is judged at once, a finger that has landed in the wrong place can still slide off.
      onPointerUp={(event) => {
        noteTouch(event);
        const from = down.current;
        if (from?.pointerId !== event.pointerId) return;
        down.current = null;
        if (isOpen && cellUnder(event, study) === from.cell) learning.act({ type: "tap", cell: from.cell });
      }}
      onTouchEnd={stopClick}
      onClick={(event: MouseEvent) => {
        const cell = (event.target as Element).closest<HTMLElement>("[data-cell]")?.dataset.cell;
        if (cell && isLoneClick(event)) learning.act({ type: "tap", cell: Number(cell) });
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Drawing picture={picture} />
    </Board>
  );
}

/** The cell at the pointer, or a neighbor just beside it with a note to cross out when this one has none. */
function cellUnder({ currentTarget: board, clientX, clientY }: PointerEvent, study: Study): Cell {
  const { left, top } = board.getBoundingClientRect();
  const x = ((clientX - left - board.clientLeft) / board.clientWidth) * 9;
  const y = ((clientY - top - board.clientTop) / board.clientHeight) * 9;
  const index = (position: number) => Math.min(8, Math.max(0, Math.floor(position)));
  const cell = cellAt(index(y), index(x));
  const digits = digitsMeant(study);
  const hasNote = (other: Cell) => digits.some((digit) => study.exercise.board.allows(other, digit));
  // A digit on the board works like its key, so it keeps its taps.
  const isKey = inputOf(study) === "digits" && study.exercise.board.values[cell] !== 0;
  if (!digits.length || hasNote(cell) || isKey) return cell;
  const beside = (position: number, start: number) => Math.max(0, start - position, position - start - 1);
  const distance = (other: Cell) => Math.hypot(beside(x, columnOf(other)), beside(y, rowOf(other)));
  const nearest = CELLS.filter(hasNote).reduce((a, b) => (distance(b) < distance(a) ? b : a));
  return distance(nearest) < SLACK ? nearest : cell;
}

/** The digits that a tap is about now. */
function digitsMeant(study: Study) {
  const focus = searchOf(study)?.targets.every((cells) => cells.length === 1) ? stageOf(study)!.focus : study.held;
  return inputOf(study) === "cells" ? study.exercise.answer.map(({ digit }) => digit) : focus === null ? [] : [focus];
}
