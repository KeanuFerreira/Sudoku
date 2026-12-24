import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { cellAt, CELLS, columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { inputOf, searchOf, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import { Board } from "../board/Board";
import { awaitLift, settlePress, useLoneClick } from "../play/usePress";
import { Drawing } from "./Drawing";
import type { Point } from "./Drawing";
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
/** So long, in milliseconds, fast thumbs never overlap. A finger that is down for longer while another one taps only rests there. */
const RESTING = 1000;

/** The board of a lesson. It takes taps and keyboard focus while there is something to cross out. Otherwise it is a picture. */
export function LessonBoard({ study, picture }: { study: Study; picture: Picture }) {
  const board = useRef<HTMLDivElement>(null);
  const { noteTouch, stopClick, isLoneClick } = useLoneClick();
  /** Where fingers are down, in the order of landing. Each one taps once it lifts, or before a later one does something. */
  const landings = useRef(new Map<number, { point: Point; time: number }>());
  /** Where the last one is. Its cell is lit up, so that a player can see what it is on. */
  const [touched, setTouched] = useState<Point | null>(null);
  /** The last tap that has led on to another question. */
  const opener = useRef({ cell: -1, time: 0 });
  const { selected } = study;
  const isOpen = inputOf(study) !== null;
  /** When one finger moves away, all are let go. Two may be trying to zoom, and a tablet has gestures for four or five. */
  const letGo = () => {
    landings.current.clear();
    setTouched(null);
  };
  const tap = (point: Point) => {
    // An earlier finger may just have brought another digit to hand.
    const before = learning.getState().study!;
    const cell = cellUnder(point, before);
    if (cell === opener.current.cell && Date.now() - opener.current.time < DOUBLE_TAP) return;
    learning.act({ type: "tap", cell });
    if (learning.getState().study!.stage === before.stage) return;
    // The other fingers are still on what the last question was about.
    opener.current = { cell, time: Date.now() };
    landings.current.clear();
  };
  /** Taps for the fingers that are down, up to the one that lifts. */
  const settle = (lifted?: number) => {
    for (const [id, { point, time }] of landings.current) {
      landings.current.delete(id);
      if (id === lifted || Date.now() - time < RESTING) tap(point);
      if (id === lifted) break;
    }
    setTouched([...landings.current.values()].at(-1)?.point ?? null);
  };
  useEffect(() => () => landings.current.clear(), []);

  useEffect(() => {
    if (selected === null || !board.current!.contains(document.activeElement)) return;
    board.current!.querySelector<HTMLElement>(`[data-cell="${selected}"]`)!.focus({ preventScroll: true });
  }, [selected]);

  return (
    <Board
      ref={board}
      className={`lesson-board${isOpen ? " is-open" : ""}${picture.hasLens ? " has-lens" : ""}${picture.isLit ? " is-lit" : ""}`}
      looks={touched ? pictureOf({ ...study, selected: cellUnder(touched, study) }).looks : picture.looks}
      selection={selected === null ? [] : [selected]}
      focusCell={isOpen ? selected ?? CENTER : undefined}
      onPointerDown={(event) => {
        if (event.button !== 0 || !isOpen) return;
        if (!landings.current.size) settlePress();
        event.currentTarget.setPointerCapture(event.pointerId);
        const point = pointAt(event);
        landings.current.set(event.pointerId, { point, time: Date.now() });
        awaitLift(settle);
        setTouched(point);
      }}
      // As every note is judged at once, a finger that has landed in the wrong place can still slide off.
      onPointerMove={(event) => {
        const start = landings.current.get(event.pointerId)?.point;
        if (!start) return;
        const [x, y] = pointAt(event);
        if (Math.hypot(x - start[0], y - start[1]) > ROLL) letGo();
      }}
      onPointerUp={(event) => {
        noteTouch(event);
        if (landings.current.has(event.pointerId)) settle(event.pointerId);
      }}
      onPointerCancel={letGo}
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

function pointAt({ currentTarget: board, clientX, clientY }: PointerEvent): Point {
  const { left, top } = board.getBoundingClientRect();
  return [((clientX - left - board.clientLeft) / board.clientWidth) * 9, ((clientY - top - board.clientTop) / board.clientHeight) * 9];
}

/** The cell at this point, or a neighbor just beside it with a note to cross out when this one has none. */
function cellUnder([x, y]: Point, study: Study): Cell {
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
