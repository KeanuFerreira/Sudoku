import { bit, CELLS, columnOf, houseName as classicHouseName, HOUSES, rowOf } from "./grid";
import type { Cell, Digit, House, Mask, Values } from "./grid";
import { clueConflicts, ruledOutByClue } from "./modes/clues";
import type { Clue } from "./modes/clues";
import type { Mode } from "./modes/modes";
import { say } from "../language";

/** What a puzzle is played by. Game modes add houses, peers or clues to the classic rules, or reshape the boxes. */
export interface Rules {
  readonly mode: Mode;
  /**
   * Groups of nine cells that hold every digit once. 0-8 are always the rows, 9-17 the columns and 18-26 the
   * boxes, though the boxes need not be square. A mode can add more after them.
   */
  readonly houses: readonly (readonly Cell[])[];
  /** For each cell, the cells that can't hold the same digit. */
  readonly peers: readonly (readonly Cell[])[];
  readonly houseName: (house: House) => string;
  /** "in row 4", "on the diagonal from the top left" */
  readonly inHouse: (house: House) => string;
  /** What the houses are called: "row", "column", "box" and any a mode adds. */
  readonly houseKinds: readonly string[];
  /** Clues printed on the board. */
  readonly clues: readonly Clue[];
}

interface Parts {
  mode: Mode;
  houses: Rules["houses"];
  /** Pairs of cells that can't hold the same digit although they share no house. */
  pairs?: readonly (readonly [Cell, Cell])[];
  clues?: readonly Clue[];
  /** What the added houses are called, and the name of each. */
  extraKind?: string;
  extraName?: (index: number) => string;
}

export function makeRules({ mode, houses, pairs = [], clues = [], extraKind, extraName }: Parts): Rules {
  const peers = CELLS.map(() => new Set<Cell>());
  const link = (a: Cell, b: Cell) => {
    if (a === b) return;
    peers[a].add(b);
    peers[b].add(a);
  };
  const linkAll = (cells: readonly Cell[]) => cells.forEach((a) => cells.forEach((b) => link(a, b)));
  houses.forEach(linkAll);
  pairs.forEach(([a, b]) => link(a, b));
  // The digits in a cage never repeat.
  for (const clue of clues) if (clue.kind === "cage") linkAll(clue.cells);

  const houseName = (house: House) => (house < 27 || !extraName ? classicHouseName(house) : extraName(house - 27));
  return {
    mode,
    houses,
    peers: peers.map((cells) => [...cells].sort((a, b) => a - b)),
    houseName,
    inHouse: (house) => say(
      `${house > 26 && mode === "diagonal" ? "on" : "in"} ${houseName(house)}`,
      inGerman(houseName(house)),
    ),
    houseKinds: [...say(["row", "column", "box"], ["Zeile", "Spalte", "Block"]), ...(extraKind ? [extraKind] : [])],
    clues,
  };
}

/** "in Zeile 4", "im Block oben links", "auf der Diagonale von links oben". Only diagonals are feminine and have an article. */
const inGerman = (name: string) =>
  /^(der|das) /.test(name) ? name.replace(/^\w+/, "im") : name.startsWith("die ") ? `auf der ${name.slice(4)}` : `in ${name}`;

export const CLASSIC: Rules = makeRules({ mode: "classic", houses: HOUSES });

/** Digits that can't go in a cell because of the digits already on the board. Everything that asks this asks here. */
export function digitsSeenBy(cell: Cell, values: Values, rules: Rules): Mask {
  let mask = 0;
  for (const peer of rules.peers[cell]) if (values[peer]) mask |= bit(values[peer]);
  for (const clue of cluesAt(rules)[cell]) mask |= ruledOutByClue(clue, cell, values);
  return mask;
}

/** Takes out of `notes`, in place, what a digit just written in `cell` rules out in the other cells. */
export function sweep(cell: Cell, digit: Digit, values: Values, notes: Mask[], rules: Rules) {
  for (const peer of rules.peers[cell]) notes[peer] &= ~bit(digit);
  sweepClues(cell, values, notes, rules);
}

/** The same for just the clues of the cell. They can rule out something with no digit in it as well. */
export function sweepClues(cell: Cell, values: Values, notes: Mask[], rules: Rules) {
  for (const clue of cluesAt(rules)[cell]) {
    for (const other of clue.cells) if (other !== cell) notes[other] &= ~ruledOutByClue(clue, other, values);
  }
}

/** Cells whose digit breaks the rules: it repeats where it may not, or a clue can't be met. Leaves out any `givens`. */
export function conflictsIn(values: Values, rules: Rules, givens?: Values): Cell[] {
  const broken = new Set(rules.clues.flatMap((clue) => clueConflicts(clue, values, givens)));
  const breaksRules = (cell: Cell) => broken.has(cell) || rules.peers[cell].some((peer) => values[peer] === values[cell]);
  return CELLS.filter((cell) => values[cell] && !givens?.[cell] && breaksRules(cell));
}

/** Works something out once for each set of rules, because the solver asks for it all the time. */
export function perRules<T extends object>(workOut: (rules: Rules) => T): (rules: Rules) => T {
  const known = new WeakMap<Rules, T>();
  return (rules) => {
    let result = known.get(rules);
    if (!result) known.set(rules, (result = workOut(rules)));
    return result;
  };
}

/** `sight(rules)[a][b]` is 1 when the two cells can't hold the same digit. */
export const sight = perRules((rules) =>
  rules.peers.map((peers) => {
    const seen = new Uint8Array(81);
    for (const peer of peers) seen[peer] = 1;
    return seen;
  }),
);

/** The box each cell is in, as a house. */
export const boxes = perRules(({ houses }): House[] =>
  CELLS.map((cell) => 18 + houses.slice(18, 27).findIndex((cells) => cells.includes(cell))),
);

/** Whether two cells share a row, column or box. With a twist, there can be other ways to see each other. */
export const inLine = (a: Cell, b: Cell, rules: Rules) =>
  rowOf(a) === rowOf(b) || columnOf(a) === columnOf(b) || boxes(rules)[a] === boxes(rules)[b];

/** People spot patterns in a box more easily than along a line, so tips look there first. */
export const boxesFirst = perRules(({ houses }): House[] => {
  const all = houses.map((_, house) => house);
  return [...all.slice(18, 27), ...all.slice(0, 18), ...all.slice(27)];
});

/** The clues that involve each cell. */
export const cluesAt = perRules(({ clues }): Clue[][] =>
  CELLS.map((cell) => clues.filter((clue) => clue.cells.includes(cell))),
);
