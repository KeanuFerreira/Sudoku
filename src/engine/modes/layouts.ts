import type { Random } from "../generate";
import { boxOf, cellAt, CELLS, columnOf, HOUSES, rowOf } from "../grid";
import type { Cell } from "../grid";
import { makeRules } from "../rules";
import type { Rules } from "../rules";
import { say } from "../../language";

const nine = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const WINDOW_NAMES = say(
  ["the top-left window", "the top-right window", "the bottom-left window", "the bottom-right window"],
  ["das Fenster oben links", "das Fenster oben rechts", "das Fenster unten links", "das Fenster unten rechts"],
);
const DIAGONAL_NAMES = say(
  ["the diagonal from the top left", "the diagonal from the top right"],
  ["die Diagonale von links oben", "die Diagonale von rechts oben"],
);

/** From the top left to the bottom right, and from the top right to the bottom left. */
export const DIAGONALS: readonly (readonly Cell[])[] = [
  nine.map((i) => cellAt(i, i)),
  nine.map((i) => cellAt(i, 8 - i)),
];
/** Four extra boxes, each one row and one column in from the usual ones. */
export const WINDOWS: readonly (readonly Cell[])[] = [[1, 1], [1, 5], [5, 1], [5, 5]].map(([row, column]) =>
  nine.map((i) => cellAt(row + Math.floor(i / 3), column + (i % 3))),
);
const KNIGHT_MOVES = [[1, 2], [2, 1], [2, -1], [1, -2]] as const;
/** Every pair of cells a knight's move apart, once. */
const KNIGHT_PAIRS: readonly (readonly [Cell, Cell])[] = CELLS.flatMap((cell) =>
  KNIGHT_MOVES.map(([rows, columns]) => [rowOf(cell) + rows, columnOf(cell) + columns])
    .filter(([row, column]) => row < 9 && column >= 0 && column < 9)
    .map(([row, column]) => [cell, cellAt(row, column)] as const),
);

export const DIAGONAL_RULES = makeRules({
  mode: "diagonal",
  houses: [...HOUSES, ...DIAGONALS],
  extraKind: say("diagonal", "Diagonale"),
  extraName: (i) => DIAGONAL_NAMES[i],
});
export const WINDOWS_RULES = makeRules({
  mode: "windows",
  houses: [...HOUSES, ...WINDOWS],
  extraKind: say("window", "Fenster"),
  extraName: (i) => WINDOW_NAMES[i],
});
export const KNIGHT_RULES = makeRules({ mode: "knight", houses: HOUSES, pairs: KNIGHT_PAIRS });

// Jigsaw

/** Nine odd-shaped boxes: for each cell the number of its box, 0...8, as 81 characters. */
export type Regions = string;

export const jigsawRules = (regions: Regions): Rules =>
  makeRules({
    mode: "jigsaw",
    houses: [...HOUSES.slice(0, 18), ...nine.map((region) => CELLS.filter((cell) => regions[cell] === String(region)))],
  });

const touching = CELLS.map((a) =>
  CELLS.filter((b) => Math.abs(rowOf(a) - rowOf(b)) + Math.abs(columnOf(a) - columnOf(b)) === 1),
);
/** The cells that share a side with a cell. */
export const cellsBeside = (cell: Cell) => touching[cell];
const opposite = (cell: Cell): Cell => 80 - cell;

/**
 * Bends the usual boxes out of shape by swapping cells between neighbors. The result looks the same upside down,
 * which makes it look designed rather than accidental. No box stays square, but each keeps most of its cells, so
 * that it is still the top-left box, the center box and so on.
 */
export function bendBoxes(random: Random): Regions {
  let regions: readonly number[];
  const kept = (box: number) => CELLS.filter((cell) => boxOf(cell) === box && regions[cell] === box).length;
  do {
    regions = CELLS.map(boxOf);
    for (let done = 0; done < 20; ) {
      const next = swapCells(regions, random);
      if (!next) continue;
      regions = next;
      done++;
    }
  } while (nine.some((box) => kept(box) < 5 || kept(box) > 7));
  return regions.join("");
}

function swapCells(regions: readonly number[], random: Random): number[] | null {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const a = pick(CELLS);
  const other = pick(cellsBeside(a).map((cell) => regions[cell]).filter((region) => region !== regions[a]));
  if (other === undefined) return null;
  const b = pick(CELLS.filter((cell) => regions[cell] === other && cellsBeside(cell).some((c) => c !== a && regions[c] === regions[a])));
  if (b === undefined) return null;

  const next = [...regions];
  const give = (cell: Cell, region: number) => {
    next[cell] = region;
    next[opposite(cell)] = 8 - region;
  };
  give(a, regions[b]);
  give(b, regions[a]);
  const isWhole = nine.every((region) => isConnected(CELLS.filter((cell) => next[cell] === region)));
  return isWhole ? next : null;
}

/** True for nine cells in one piece. */
function isConnected(cells: readonly Cell[]): boolean {
  if (cells.length !== 9) return false;
  const reached = new Set([cells[0]]);
  for (const cell of reached) for (const next of cellsBeside(cell)) if (cells.includes(next)) reached.add(next);
  return reached.size === 9;
}
