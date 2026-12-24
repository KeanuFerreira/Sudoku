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
              d={pathOf(a, b, !isSight && isBlocked(a, b, marked, 0.16) ? 1 : 0, { gap: 0.2, aside: 0.27 })}
            />
          );
        })}
        {isChain && arrowsBetween(supposed.map(({ cell }) => centerOf(cell))).map(({ from, to, side }, i) => (
          <path
            key={i}
            className="lesson-so"
            style={{ "--step": i } as CSSProperties}
            d={pathOf(from, to, side, { gap: 0.46, aside: 0.44, tip: 0.2 })}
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

/** Where a line runs: straight, or in a curve on the side toward the middle of the board, or on the other side. */
type Side = 0 | 1 | -1;

/** From each point to the next. An arrow leaves out the points in between, and doesn't run where another one does. */
function arrowsBetween(points: readonly Point[]) {
  const arrows: { from: Point; to: Point; side: Side }[] = [];
  for (const [i, to] of points.slice(1).entries()) {
    const from = points[i];
    const taken = arrows.filter((arrow) => overlap(from, to, arrow.from, arrow.to)).map(({ side }) => side);
    const sides: Side[] = isBlocked(from, to, points, 0.42) ? [1, -1] : [0, 1, -1];
    arrows.push({ from, to, side: sides.find((side) => !taken.includes(side)) ?? 1 });
  }
  return arrows;
}

/** Whether one of the other points is so close to the line between these two that it can't run straight. */
function isBlocked(from: Point, to: Point, others: readonly Point[], room: number) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  return others.some((other) => {
    if (isSamePoint(other, from) || isSamePoint(other, to)) return false;
    const [x, y] = [other[0] - from[0], other[1] - from[1]];
    const along = (x * dx + y * dy) / length;
    return along > 0.1 && along < length - 0.1 && Math.abs(x * dy - y * dx) / length < room;
  });
}

interface PathOptions {
  /** How much to leave free at both ends. */
  gap: number;
  /** How far a curve goes to its side. */
  aside: number;
  /** How large the point of an arrow is. */
  tip?: number;
}

/** A line between two points. With a `tip`, it is an arrow. */
function pathOf(from: Point, to: Point, side: Side, { gap, aside, tip = 0 }: PathOptions) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);
  const [ux, uy] = [dx / length, dy / length];
  /** A point so far along the line, and so far to its side. */
  const point = (along: number, off = 0): Point => [from[0] + ux * along - uy * off, from[1] + uy * along + ux * off];
  // Between two neighbors there is little room, but a line shorter than this could be a dot.
  const free = Math.min(gap, length / 2 - 0.09);
  let [start, end] = [point(free), point(length - free)];
  let before = start;
  let d = `M${at(...start)}L${at(...end)}`;
  if (side) {
    const [mx, my] = point(length / 2);
    // In the middle row or column, either side will do, as long as it is the same one from both ends.
    const way = side * Math.sign((4.5 - mx) * -uy + (4.5 - my) * ux || ux - uy || 1);
    // It starts and ends as far from the points as a straight line does, and in between it runs beside that.
    const [along, reach] = [free * 0.84, Math.min(0.72, length / 2)];
    const [near, off, bend] = [way * free * 0.54, way * aside, along + (reach - along) / 3];
    const [after, turn, back] = [point(bend, off), point(reach, off), point(length - reach, off)];
    [start, before, end] = [point(along, near), point(length - bend, off), point(length - along, near)];
    d = `M${at(...start)}Q${at(...after)} ${at(...turn)}L${at(...back)}Q${at(...before)} ${at(...end)}`;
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
