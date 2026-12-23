import { bit, CELLS, has, houseName, HOUSES, PEERS } from "./grid";
import type { Cell, House, Mask, Values } from "./grid";

/** The layout a puzzle is played on. Game modes add houses and peers to the classic ones. */
export interface Rules {
  /**
   * Groups of nine cells that hold every digit once. 0-8 are always the rows, 9-17 the columns and 18-26 the
   * boxes, though the boxes need not be square. A mode can add more after them.
   */
  readonly houses: readonly (readonly Cell[])[];
  /** For each cell, the cells that can't hold the same digit. */
  readonly peers: readonly (readonly Cell[])[];
  readonly houseName: (house: House) => string;
}

export const CLASSIC: Rules = { houses: HOUSES, peers: PEERS, houseName };

/** Digits that can't go in a cell because of the digits already on the board. Everything that asks this asks here. */
export function digitsSeenBy(cell: Cell, values: Values, rules: Rules): Mask {
  let mask = 0;
  for (const peer of rules.peers[cell]) if (values[peer]) mask |= bit(values[peer]);
  return mask;
}

/** Cells whose digit breaks the rules. */
export const conflictsIn = (values: Values, rules: Rules): Cell[] =>
  CELLS.filter((cell) => values[cell] && has(digitsSeenBy(cell, values, rules), values[cell]));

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
  rules.peers.map((peers) => Uint8Array.from(CELLS, (cell) => (peers.includes(cell) ? 1 : 0))),
);

/** The box each cell is in, as a house. */
export const boxes = perRules(({ houses }): House[] =>
  CELLS.map((cell) => 18 + houses.slice(18, 27).findIndex((cells) => cells.includes(cell))),
);

/** People spot patterns in a box more easily than along a line, so tips look there first. */
export const boxesFirst = perRules(({ houses }): House[] => {
  const all = houses.map((_, house) => house);
  return [...all.slice(18, 27), ...all.slice(0, 18), ...all.slice(27)];
});
