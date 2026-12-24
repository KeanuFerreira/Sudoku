import type { CSSProperties } from "react";
import type { CellDigit } from "../../engine/board";
import { columnOf, digitsIn, has, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import type { Picture } from "./picture";

/** In cells, from the top left corner of the board. */
type Point = readonly [x: number, y: number];

const centerOf = (cell: Cell): Point => [columnOf(cell) + 0.5, rowOf(cell) + 0.5];
/** The notes of a cell are three by three, with a margin of 3% around them. */
const NOTE = 0.94 / 3;
const placeOf = ({ cell, digit }: CellDigit): Point =>
  [columnOf(cell) + 0.03 + (((digit - 1) % 3) + 0.5) * NOTE, rowOf(cell) + 0.03 + (Math.floor((digit - 1) / 3) + 0.5) * NOTE];

const keyOf = ({ cell, digit }: CellDigit) => cell * 10 + digit;
const isSamePoint = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];
const at = (x: number, y: number) => `${x.toFixed(3)} ${y.toFixed(3)}`;

/** What a lesson draws on its board: lines, arrows and circles under the ink, and strokes through notes over it. */
export function Drawing({ picture: { looks, supposed, isChain, lines, passing } }: { picture: Picture }) {
  const marked = looks.flatMap(({ tipKey, tipOther }, cell) => digitsIn(tipKey | tipOther).map((digit) => placeOf({ cell, digit })));
  const crossed = looks.flatMap(({ notes, tipRemoved }, cell) => digitsIn(notes & tipRemoved).map((digit) => ({ cell, digit })));
  const steps = isChain ? supposed.slice(1).map(({ cell }, i) => [centerOf(supposed[i].cell), centerOf(cell)] as const) : [];
  return (
    <>
      <svg className="lesson-lines" viewBox="0 0 9 9" aria-hidden="true">
        {lines.map(({ from, to, kind }) => {
          const [a, b] = [placeOf(from), placeOf(to)];
          const isSight = has(looks[from.cell].tipRemoved, from.digit);
          return (
            <path
              key={`${keyOf(from)}-${keyOf(to)}`}
              className={kind === "one" ? "lesson-link" : isSight ? "lesson-sight" : "lesson-share"}
              d={pathOf(a, b, { gap: 0.2, room: 0.16, aside: 0.24, avoid: isSight ? [] : marked })}
            />
          );
        })}
        {steps.map(([a, b], i) => (
          <path
            key={i}
            className="lesson-so"
            style={{ "--step": i } as CSSProperties}
            d={pathOf(a, b, {
              gap: 0.46, room: 0.42, aside: 0.5, tip: 0.2,
              avoid: supposed.map(({ cell }) => centerOf(cell)),
              isTaken: steps.slice(0, i).some(([c, d]) => overlap(a, b, c, d)),
            })}
          />
        ))}
        {supposed.map(({ cell, digit, isGreen }, i) => (
          <circle
            key={`${cell}-${digit}`}
            className={`lesson-supposed${isGreen ? " is-green" : ""}`}
            style={{ "--step": isChain ? i : 0 } as CSSProperties}
            cx={centerOf(cell)[0]}
            cy={centerOf(cell)[1]}
            r={0.385}
          />
        ))}
      </svg>
      <svg className="lesson-strikes" viewBox="0 0 9 9" aria-hidden="true">
        {passing.map((note) => <path key={keyOf(note)} className="is-passing" d={strike(note)} />)}
        {crossed.map((note) => <path key={keyOf(note)} d={strike(note)} />)}
      </svg>
    </>
  );
}

/** From corner to corner. A line through the middle would turn a small 1 into a 4. */
function strike(note: CellDigit) {
  const [x, y] = placeOf(note);
  const half = NOTE / 2 - 0.01;
  return `M${at(x - half, y + half)}L${at(x + half, y - half)}`;
}

interface PathOptions {
  /** How much to leave free at both ends. */
  gap: number;
  /** How close something may be to the line before that steps aside, and by how much. */
  room: number;
  aside: number;
  avoid: readonly Point[];
  /** Whether another line runs here already. */
  isTaken?: boolean;
  /** How large the point of an arrow is. */
  tip?: number;
}

/** A line between two points that steps aside, toward the middle of the board, when something is in its way. */
function pathOf(from: Point, to: Point, { gap, room, aside, avoid, isTaken = false, tip = 0 }: PathOptions) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const [ux, uy] = [dx / length, dy / length];
  /** A point so far along the line, and so far to its side. */
  const point = (along: number, side = 0): Point => [from[0] + ux * along - uy * side, from[1] + uy * along + ux * side];
  const isInWay = ([x, y]: Point) => {
    const along = (x - from[0]) * ux + (y - from[1]) * uy;
    return along > 0.1 && along < length - 0.1 && Math.abs((x - from[0]) * uy - (y - from[1]) * ux) < room;
  };
  // Between two neighbors there is little room, but a line shorter than this could be a dot.
  const free = Math.min(gap, length / 2 - 0.09);
  let [start, end] = [point(free), point(length - free)];
  let before = start;
  let d = `M${at(...start)}L${at(...end)}`;
  if (isTaken || avoid.some((other) => !isSamePoint(other, from) && !isSamePoint(other, to) && isInWay(other))) {
    const [mx, my] = point(length / 2);
    const side = ((4.5 - mx) * -uy + (4.5 - my) * ux >= 0 ? 1 : -1) * (isTaken ? -1 : 1);
    // A curve only comes three quarters of the way to its two handles.
    const [handle, reach] = [(side * aside * 4) / 3, Math.min(0.5, length / 3)];
    [start, before, end] = [point(free * 0.75, side * free * 0.66), point(length - reach, handle), point(length - free * 0.75, side * free * 0.66)];
    d = `M${at(...start)}C${at(...point(reach, handle))} ${at(...before)} ${at(...end)}`;
  }
  if (!tip) return d;
  const angle = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const size = Math.min(tip, (length - 2 * free) * 0.7);
  const wing = (turn: number) => at(end[0] + Math.cos(angle + turn) * size, end[1] + Math.sin(angle + turn) * size);
  return `${d}M${wing(2.6)}L${at(...end)}L${wing(-2.6)}`;
}

/** Whether two lines run along each other for a while. */
function overlap(a: Point, b: Point, c: Point, d: Point) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const off = (p: Point) => Math.abs((p[0] - a[0]) * uy - (p[1] - a[1]) * ux);
  const along = (p: Point) => (p[0] - a[0]) * ux + (p[1] - a[1]) * uy;
  if (off(c) > 0.1 || off(d) > 0.1) return false;
  return Math.min(length, Math.max(along(c), along(d))) - Math.max(0, Math.min(along(c), along(d))) > 0.3;
}
