import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { cellAt, CELLS, columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { inputOf, searchOf, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import { Board } from "../board/Board";
import { awaitLift, settlePress, useLoneClick } from "../play/usePress";
import { Drawing } from "./Drawing";
import { learning } from "./learning";
import { pictureOf } from "./picture";
import type { Picture } from "./picture";

const CENTER = 40;
/** How far beside a cell, in cells, a finger still finds the note it is after. */
const SLACK = 1 / 3;
/** How far a finger may roll, in cells, and still tap where it has landed. */
const ROLL = 1 / 2;
/** So long, in milliseconds, a second tap may still belong to the first. What that has brought up shouldn't get it. */
export const DOUBLE_TAP = 400;

/** The board of a lesson. It takes taps and keyboard focus while there is something to cross out. Otherwise it is a picture. */
export function LessonBoard({ study, picture }: { study: Study; picture: Picture }) {
  const board = useRef<HTMLDivElement>(null);
  const { noteTouch, stopClick, isLoneClick } = useLoneClick();
  /** Where a finger is down. It taps once it lifts, or before the next one does something. */
  const landing = useRef<{ pointerId: number; cell: Cell; x: number; y: number } | null>(null);
  /** The cell that is lit up, so that a player can see where the finger is. */
  const [touched, setTouched] = useState<Cell | null>(null);
  /** The last tap that has led on to another question. */
  const opener = useRef({ cell: -1, time: 0 });
  const { selected, stage } = study;
  const isOpen = inputOf(study) !== null;
  const isDown = ({ pointerId }: PointerEvent) => landing.current?.pointerId === pointerId;
  const letGo = () => {
    landing.current = null;
    setTouched(null);
  };
  const tap = () => {
    if (!landing.current) return;
    const { cell } = landing.current;
    letGo();
    if (cell === opener.current.cell && Date.now() - opener.current.time < DOUBLE_TAP) return;
    learning.act({ type: "tap", cell });
    if (learning.getState().study!.stage !== stage) opener.current = { cell, time: Date.now() };
  };
  useEffect(() => () => void (landing.current = null), []);

  useEffect(() => {
    if (selected === null || !board.current!.contains(document.activeElement)) return;
    board.current!.querySelector<HTMLElement>(`[data-cell="${selected}"]`)!.focus({ preventScroll: true });
  }, [selected]);

  return (
    <Board
      ref={board}
      className={`lesson-board${isOpen ? " is-open" : ""}${picture.hasLens ? " has-lens" : ""}${picture.isLit ? " is-lit" : ""}`}
      looks={touched === null ? picture.looks : pictureOf({ ...study, selected: touched }).looks}
      selection={selected === null ? [] : [selected]}
      focusCell={isOpen ? selected ?? CENTER : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0 || !isOpen) return;
        settlePress();
        // What was still down may just have brought another digit to hand, or found the last note.
        const now = learning.getState().study!;
        if (inputOf(now) === null) return;
        const cell = cellUnder(event, now);
        event.currentTarget.setPointerCapture(event.pointerId);
        landing.current = { pointerId: event.pointerId, cell, x: event.clientX, y: event.clientY };
        awaitLift(tap);
        setTouched(cell);
      }}
      // As every note is judged at once, a finger that has landed in the wrong place can still slide off.
      onPointerMove={(event) => {
        if (!isDown(event)) return;
        const { x, y } = landing.current!;
        if (Math.hypot(event.clientX - x, event.clientY - y) > (ROLL * event.currentTarget.clientWidth) / 9) letGo();
      }}
      onPointerUp={(event) => {
        noteTouch(event);
        if (isDown(event)) tap();
      }}
      onPointerCancel={(event) => isDown(event) && letGo()}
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
