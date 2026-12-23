import { bit, CELLS, houseName as classicHouseName, HOUSES } from "./grid";
import type { Cell, House, Mask, Values } from "./grid";
import { clueConflicts, ruledOutByClue } from "./modes/clues";
import type { Clue } from "./modes/clues";
import type { Mode } from "./modes/modes";

/** What a puzzle is played by. Game modes add houses, peers or clues to the classic rules, or reshape the boxes. */
export interface Rules {
  readonly mode: Mode;
  /**
   * Groups of nine cells that hold every digit once: rows 0-8, columns 9-17, boxes 18-26, then any a mode adds.
   * Rows and columns never change; a mode can give the boxes another shape.
   */
  readonly houses: readonly (readonly Cell[])[];
  /** For each cell, the cells that can't hold the same digit. */
  readonly peers: readonly (readonly Cell[])[];
  /** True when two different cells can't hold the same digit. */
  readonly sees: (a: Cell, b: Cell) => boolean;
  readonly houseName: (house: House) => string;
  /** Clues printed on the board. */
  readonly clues: readonly Clue[];
  /** The clues that involve each cell. */
  readonly cluesAt: readonly (readonly Clue[])[];
}

interface Parts {
  mode: Mode;
  houses: readonly (readonly Cell[])[];
  /** Pairs of cells that can't hold the same digit although they share no house. */
  pairs?: readonly (readonly [Cell, Cell])[];
  clues?: readonly Clue[];
  houseName?: (house: House) => string;
}

export function makeRules({ mode, houses, pairs = [], clues = [], houseName = classicHouseName }: Parts): Rules {
  const table = new Uint8Array(81 * 81);
  const link = (a: Cell, b: Cell) => {
    if (a !== b) table[a * 81 + b] = table[b * 81 + a] = 1;
  };
  const linkAll = (cells: readonly Cell[]) => cells.forEach((a, i) => cells.slice(i + 1).forEach((b) => link(a, b)));
  houses.forEach(linkAll);
  pairs.forEach(([a, b]) => link(a, b));
  // The digits in a cage never repeat.
  for (const clue of clues) if (clue.kind === "cage") linkAll(clue.cells);

  const sees = (a: Cell, b: Cell) => table[a * 81 + b] === 1;
  return {
    mode,
    houses,
    peers: CELLS.map((a) => CELLS.filter((b) => sees(a, b))),
    sees,
    houseName,
    clues,
    cluesAt: CELLS.map((cell) => clues.filter((clue) => clue.cells.includes(cell))),
  };
}

export const CLASSIC: Rules = makeRules({ mode: "classic", houses: HOUSES });

/** Digits that the digits on the board rule out in a cell. The cell's own digit is ignored. */
export function digitsSeenBy(cell: Cell, values: Values, rules: Rules): Mask {
  let mask = 0;
  for (const peer of rules.peers[cell]) if (values[peer]) mask |= bit(values[peer]);
  for (const clue of rules.cluesAt[cell]) mask |= ruledOutByClue(clue, cell, values);
  return mask;
}

/** Cells whose digit repeats where it may not, or breaks a clue. */
export function conflictsIn(values: Values, rules: Rules): Cell[] {
  const broken = new Set(rules.clues.flatMap((clue) => clueConflicts(clue, values)));
  return CELLS.filter(
    (cell) => values[cell] && (broken.has(cell) || rules.peers[cell].some((peer) => values[peer] === values[cell])),
  );
}
