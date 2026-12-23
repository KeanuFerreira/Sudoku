import { shuffled } from "../generate";
import type { Random } from "../generate";
import { CELLS, columnOf, rowOf } from "../grid";
import type { Cell, Values } from "../grid";
import type { Clue } from "./clues";
import { cellsBeside } from "./layouts";

/** Shades some of the cells that hold an even digit. */
export function shadeEvens(solution: Values, random: Random, count: number): Clue[] {
  const evens = CELLS.filter((cell) => solution[cell] % 2 === 0);
  return shuffled(evens, random).slice(0, count).sort((a, b) => a - b).map((cell) => ({ kind: "even", cells: [cell] }));
}

/** Puts dots between some of the neighbors that are one apart. */
export function placeDots(solution: Values, random: Random, count: number): Clue[] {
  const pairs = CELLS.flatMap((a) =>
    cellsBeside(a).filter((b) => b > a && Math.abs(solution[a] - solution[b]) === 1).map((b) => [a, b]),
  );
  return shuffled(pairs, random).slice(0, count).map((cells) => ({ kind: "dot", cells }));
}

/** Draws cages of two to four cells in one piece, all with different digits. */
export function drawCages(solution: Values, random: Random, count: number): Clue[] {
  const taken = new Set<Cell>();
  const clues: Clue[] = [];
  for (const start of shuffled(CELLS, random)) {
    if (clues.length === count) break;
    if (taken.has(start)) continue;
    const size = [2, 2, 3, 3, 4][Math.floor(random() * 5)];
    const cells = [start];
    while (cells.length < size) {
      const next = shuffled(cells.flatMap(cellsBeside), random).find(
        (cell) => !taken.has(cell) && !cells.includes(cell) && cells.every((c) => solution[c] !== solution[cell]),
      );
      if (next === undefined) break;
      cells.push(next);
    }
    if (cells.length < 2) continue;
    cells.forEach((cell) => taken.add(cell));
    clues.push({
      kind: "cage",
      cells: cells.sort((a, b) => a - b),
      sum: cells.reduce((sum, cell) => sum + solution[cell], 0),
    });
  }
  return clues;
}

/** Lays thermometers along rising digits. They never cross, touch themselves or share a cell. */
export function layThermometers(solution: Values, random: Random, count: number): Clue[] {
  const taken = new Set<Cell>();
  const clues: Clue[] = [];
  for (const start of shuffled(CELLS, random)) {
    if (clues.length === count) break;
    if (taken.has(start) || solution[start] > 5) continue;
    const length = 4 + Math.floor(random() * 3);
    const cells = [start];
    while (cells.length < length) {
      const last = cells[cells.length - 1];
      const next = shuffled(cellsAround(last), random).find(
        (cell) =>
          !taken.has(cell) && solution[cell] > solution[last] && solution[cell] <= solution[last] + 3 &&
          cells.every((other) => other === last || !cellsAround(other).includes(cell)) &&
          !crosses(last, cell, clues),
      );
      if (next === undefined) break;
      cells.push(next);
    }
    if (cells.length < 4) continue;
    cells.forEach((cell) => taken.add(cell));
    clues.push({ kind: "thermo", cells });
  }
  return clues;
}

const around = CELLS.map((a) =>
  CELLS.filter((b) => a !== b && Math.abs(rowOf(a) - rowOf(b)) <= 1 && Math.abs(columnOf(a) - columnOf(b)) <= 1),
);
/** The cells that share a side or a corner with a cell. */
const cellsAround = (cell: Cell) => around[cell];

/** True when a diagonal step would cut through a diagonal step of a thermometer already drawn. */
function crosses(from: Cell, to: Cell, clues: readonly Clue[]): boolean {
  if (rowOf(from) === rowOf(to) || columnOf(from) === columnOf(to)) return false;
  const corners = [rowOf(from) * 9 + columnOf(to), rowOf(to) * 9 + columnOf(from)];
  return clues.some(({ cells }) =>
    cells.some((cell, i) => i > 0 && corners.includes(cell) && corners.includes(cells[i - 1])),
  );
}
