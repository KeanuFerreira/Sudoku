import { columnOf, rowOf } from "../../engine/grid";
import type { Cell } from "../../engine/grid";
import { sumCell } from "../../engine/modes/clues";

/** From one dash of a cage's outline to the next, in cells. */
const PERIOD = 1 / 8;
const DASH = 0.072;
/** The outline runs half a period inside the cells. That puts the middle of a dash on every corner. */
const INSET = PERIOD / 2;

/** A dashed outline with the sum in its top left corner. */
export function Cage({ cells, sum }: { cells: readonly Cell[]; sum: number }) {
  const [[left, top], ...corners] = cornersOf(cells);
  // The outline starts and ends with a full dash, clear of the sum.
  const start = [left + (String(sum).length + 2) * PERIOD - DASH / 2, top];
  const end = [left, top + 2 * PERIOD - DASH / 2];
  return (
    <>
      <polyline
        className="mark-cage"
        points={[start, ...corners, end].join(" ")}
        strokeDasharray={`${DASH} ${PERIOD - DASH}`}
      />
      <text className="mark-sum" x={left - 0.015} y={top + 0.155}>{sum}</text>
    </>
  );
}

/** The corners of the outline, clockwise from the top left one. */
function cornersOf(cells: readonly Cell[]): [x: number, y: number][] {
  const isInside = (x: number, y: number) =>
    cells.some((cell) => columnOf(cell) === Math.floor(x) && rowOf(cell) === Math.floor(y));
  const corners: [number, number][] = [];
  const first = sumCell(cells);
  const [startX, startY] = [columnOf(first), rowOf(first) + 1];
  // Walk around the cage with its cells on the right hand side, beginning up the left side of the first cell.
  let [x, y, dx, dy] = [startX, startY, 0, -1];
  do {
    x += dx;
    y += dy;
    const [aheadRight, aheadLeft] = [
      isInside(x + (dx - dy) / 2, y + (dy + dx) / 2),
      isInside(x + (dx + dy) / 2, y + (dy - dx) / 2),
    ];
    if (aheadRight && !aheadLeft) continue;
    const [nextX, nextY] = aheadRight ? [dy, -dx] : [-dy, dx];
    corners.push([x - (dy + nextY) * INSET, y + (dx + nextX) * INSET]);
    [dx, dy] = [nextX, nextY];
  } while (x !== startX || y !== startY || dy !== -1);
  return corners;
}
