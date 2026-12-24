import type { CSSProperties } from "react";
import type { CellDigit } from "../../engine/board";
import { columnOf, digitsIn, has, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import type { Picture } from "./picture";

/** In cells, from the top left corner of the board. */
export type Point = readonly [x: number, y: number];
type Line = readonly [from: Point, to: Point];

const centerOf = (cell: Cell): Point => [columnOf(cell) + 0.5, rowOf(cell) + 0.5];
/** The notes of a cell are three by three, with a margin of 3% around them. */
const NOTE = 0.94 / 3;
const placeOf = ({ cell, digit }: CellDigit): Point =>
  [columnOf(cell) + 0.03 + (((digit - 1) % 3) + 0.5) * NOTE, rowOf(cell) + 0.03 + (Math.floor((digit - 1) / 3) + 0.5) * NOTE];

const keyOf = ({ cell, digit }: CellDigit) => cell * 10 + digit;
const at = (x: number, y: number) => `${x.toFixed(3)} ${y.toFixed(3)}`;

interface LineStyle {
  /** Where it may run, in the order to try: straight, or so far beside that, on either side. */
  tracks: readonly number[];
  /** How much room it should have to other points and to the edge of the board. */
  room: number;
  /** How much it leaves free at both ends. */
  gap: number;
  /** The size of its point, if it is an arrow. */
  tip?: number;
}
const BETWEEN_NOTES: LineStyle = { tracks: [0, 0.27, -0.27, NOTE / 2, -NOTE / 2], room: 0.16, gap: 0.2 };
const BETWEEN_CELLS: LineStyle = { tracks: [0, 0.44, -0.44], room: 0.42, gap: 0.46, tip: 0.2 };

/** What a lesson draws on its board: lines, arrows and circles under the ink, and strokes through notes over it. */
export function Drawing({ picture: { looks, supposed, isChain, lines, passing } }: { picture: Picture }) {
  const marked = looks.flatMap(({ tipKey, tipOther }, cell) => digitsIn(tipKey | tipOther).map((digit) => ({ cell, digit })));
  const crossed = looks.flatMap(({ notes, tipRemoved }, cell) => digitsIn(notes & tipRemoved).map((digit) => ({ cell, digit })));
  const centers = supposed.map(({ cell }) => centerOf(cell));
  const drawn: Line[] = [];
  return (
    <>
      <svg className="lesson-lines" viewBox="0 0 9 9" aria-hidden="true">
        {lines.map(({ from, to, kind }) => {
          const [a, b] = [placeOf(from), placeOf(to)];
          const isSight = has(looks[from.cell].tipRemoved, from.digit);
          // What a crossed out note sees can lie in one line, one behind the other.
          const others = marked.filter(({ digit }) => !isSight || digit !== from.digit).map(placeOf);
          const track = trackFor([a, b], others, BETWEEN_NOTES, isSight ? [] : drawn);
          return (
            <path
              key={`${keyOf(from)}-${keyOf(to)}`}
              className={kind === "one" ? "lesson-link" : isSight ? "lesson-sight" : "lesson-share"}
              d={pathOf([a, b], track, BETWEEN_NOTES)}
            />
          );
        })}
        {isChain && centers.slice(1).map((to, i) => {
          const arrow: Line = [centers[i], to];
          return (
            <path
              key={i}
              className="lesson-so"
              style={{ "--step": i } as CSSProperties}
              d={pathOf(arrow, trackFor(arrow, centers, BETWEEN_CELLS, drawn), BETWEEN_CELLS)}
            />
          );
        })}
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

/** Measures along the line from one point to another, and beside it. */
function axesOf([from, to]: Line) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ux, uy] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  return {
    length,
    /** How far along a line has come to its track, seen from either end. */
    reach: Math.min(0.72, length / 2),
    pointAt: (along: number, beside = 0): Point => [from[0] + ux * along - uy * beside, from[1] + uy * along + ux * beside],
    measure: ([x, y]: Point) => [(x - from[0]) * ux + (y - from[1]) * uy, (y - from[1]) * ux - (x - from[0]) * uy],
  };
}

/** The first track with enough room to see where the line ends, or else the one with the most. It joins those that are drawn. */
function trackFor(line: Line, others: readonly Point[], { tracks, room }: LineStyle, drawn: Line[]) {
  const { length, reach, pointAt, measure } = axesOf(line);
  const between = others.map(measure).filter(([along]) => along > 0.1 && along < length - 0.1);
  const lineOn = (track: number): Line => [pointAt(0, track), pointAt(length, track)];
  const rooms = tracks.map((track) => {
    if (drawn.some((other) => overlap(lineOn(track), other))) return -1;
    const toEdges = [pointAt(reach, track), pointAt(length - reach, track)].flatMap(([x, y]) => [x, y, 9 - x, 9 - y]);
    return Math.min(...toEdges, ...between.map(([, beside]) => Math.abs(beside - track)));
  });
  const track = tracks.find((_, i) => rooms[i] >= room) ?? tracks[rooms.indexOf(Math.max(...rooms))];
  drawn.push(lineOn(track));
  return track;
}

/** Whether two lines run along each other for a while. */
function overlap(line: Line, other: Line) {
  const { length, measure } = axesOf(line);
  const [[from, fromSide], [to, toSide]] = other.map(measure);
  if (Math.abs(fromSide) > 0.1 || Math.abs(toSide) > 0.1) return false;
  return Math.min(length, Math.max(from, to)) - Math.max(0, Math.min(from, to)) > 0.3;
}

function pathOf(line: Line, track: number, { gap, tip = 0 }: LineStyle) {
  const { length, reach, pointAt } = axesOf(line);
  // Between two neighbors there is little room, but a line shorter than this could be a dot.
  const free = Math.min(gap, length / 2 - 0.09);
  let [start, end] = [pointAt(free), pointAt(length - free)];
  let before = start;
  let d = `M${at(...start)}L${at(...end)}`;
  if (track) {
    // It starts and ends as far from the points as a straight line does, and in between it runs beside that.
    const [along, near] = [free * 0.84, Math.sign(track) * free * 0.54];
    const bend = along + (reach - along) / 3;
    const [after, turn, back] = [pointAt(bend, track), pointAt(reach, track), pointAt(length - reach, track)];
    [start, before, end] = [pointAt(along, near), pointAt(length - bend, track), pointAt(length - along, near)];
    d = `M${at(...start)}Q${at(...after)} ${at(...turn)}L${at(...back)}Q${at(...before)} ${at(...end)}`;
  }
  if (!tip) return d;
  const angle = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const size = Math.min(tip, (length - 2 * free) * 0.7);
  const wing = (turn: number) => at(end[0] + Math.cos(angle + turn) * size, end[1] + Math.sin(angle + turn) * size);
  return `${d}M${wing(2.6)}L${at(...end)}L${wing(-2.6)}`;
}
