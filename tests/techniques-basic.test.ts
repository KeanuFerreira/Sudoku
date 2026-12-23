import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import type { CellDigit, Finder } from "../src/engine/board";
import type { Technique } from "../src/engine/difficulty";
import {
  ALL_DIGITS, bit, cellAt, cellName, CELLS, columnOf, DIGITS, formatGrid, houseName, HOUSES, maskOf, parseGrid,
  rowOf,
} from "../src/engine/grid";
import type { Digit, Mask, Values } from "../src/engine/grid";
import { findSolutions, hasUniqueSolution } from "../src/engine/search";
import { jellyfish, swordfish, xWing } from "../src/engine/techniques/fish";
import { claiming, pointing } from "../src/engine/techniques/locked";
import { fullHouse, hiddenSingle, nakedSingle } from "../src/engine/techniques/singles";
import {
  hiddenPair, hiddenQuad, hiddenTriple, nakedPair, nakedQuad, nakedTriple,
} from "../src/engine/techniques/subsets";
import { aDigit, listDigits, listOf } from "../src/engine/techniques/words";
import { GIVENS, SOLUTION } from "./helpers";

const FINDERS: [Technique, Finder][] = [
  ["full-house", fullHouse], ["hidden-single", hiddenSingle], ["naked-single", nakedSingle],
  ["pointing", pointing], ["claiming", claiming],
  ["naked-pair", nakedPair], ["hidden-pair", hiddenPair], ["naked-triple", nakedTriple],
  ["hidden-triple", hiddenTriple], ["naked-quad", nakedQuad], ["hidden-quad", hiddenQuad],
  ["x-wing", xWing], ["swordfish", swordfish], ["jellyfish", jellyfish],
];
const EMPTY: Values = CELLS.map(() => 0);

/** Writes candidates as "r4c2=37 r4c5=3", in board order. */
const written = (candidates: CellDigit[]) =>
  CELLS.flatMap((cell) => {
    const digits = candidates.filter((c) => c.cell === cell).map((c) => c.digit);
    return digits.length ? [`r${rowOf(cell) + 1}c${columnOf(cell) + 1}=${digits.join("")}`] : [];
  }).join(" ");

/** What a finder says about a board, short enough to compare at a glance. */
function found(finder: Finder, board: Board) {
  const step = finder(board);
  return step && {
    places: written(step.placements),
    key: written(step.key),
    removes: written(step.eliminations),
    houses: step.houses.map(houseName),
  };
}
const removal = (key: string, removes: string, ...houses: string[]) => ({ places: "", key, removes, houses });
const placement = (places: string, house: string) => ({ places, key: "", removes: "", houses: [house] });

/** An empty board with these nine sets of notes in row 4 and every digit everywhere else. */
function rowOfNotes(notes: string): Board {
  const masks = notes.split(" ").map((digits) => maskOf(Array.from(digits, Number)));
  return Board.from(EMPTY, CELLS.map((cell) => (rowOf(cell) === 3 ? masks[columnOf(cell)] : ALL_DIGITS)));
}

/** An empty board where 7 only fits in the cells marked `x`. */
function sevens(map: string, isTurned = false): Board {
  const marks = map.replace(/\s/g, "");
  const markOf = (cell: number) => marks[isTurned ? cellAt(columnOf(cell), rowOf(cell)) : cell];
  return Board.from(EMPTY, CELLS.map((cell) => (markOf(cell) === "x" ? ALL_DIGITS : ALL_DIGITS & ~bit(7))));
}

describe("words", () => {
  it("lists things the way people write them", () => {
    expect(listOf([])).toBe("");
    expect(listDigits(maskOf([4]))).toBe("4");
    expect(listDigits(maskOf([7, 3]))).toBe("3 and 7");
    expect(listDigits(maskOf([9, 2, 5]))).toBe("2, 5 and 9");
    expect([aDigit(7), aDigit(8)]).toEqual(["a 7", "an 8"]);
  });
});

describe("singles", () => {
  it("fills the last cell of a house", () => {
    const board = Board.from(parseGrid("53467891.".padEnd(81, ".")));
    expect(found(fullHouse, board)).toEqual(placement("r1c9=2", "row 1"));
    expect(fullHouse(board)!.explanation).toBe(
      "Row 1 has one empty cell left, and 2 is the only digit still missing. It goes in row 1, column 9.",
    );
    expect(hiddenSingle(board)).toBeNull();
  });
  it("finds no last cell when two are open", () => {
    expect(fullHouse(Board.from(parseGrid("5346789..".padEnd(81, "."))))).toBeNull();
  });

  const sevensAroundTheCenter = `
    ...7..... ......... .........
    7........ ......... ........7
    ......... .....7... .........`;
  it("finds the only spot in a box", () => {
    const board = Board.from(parseGrid(sevensAroundTheCenter));
    expect(found(hiddenSingle, board)).toEqual(placement("r5c5=7", "the center box"));
    expect(hiddenSingle(board)!.explanation).toBe(
      "In the center box, the only place for 7 is row 5, column 5. " +
        "Every other empty cell there already has a 7 in its row, column or box.",
    );
  });
  it("finds nothing when two spots are left in the box", () => {
    expect(hiddenSingle(Board.from(parseGrid(sevensAroundTheCenter.replace(".....7...", "........."))))).toBeNull();
  });
  it("finds the only spot in a row or column", () => {
    const row = parseGrid(`
      123456... ......... .........
      ......7.. ......... .........
      .......7. ......... .........`);
    expect(found(hiddenSingle, Board.from(row))).toEqual(placement("r1c9=7", "row 1"));
    expect(hiddenSingle(Board.from(row))!.explanation).toMatch(/^In row 1, the only place for 7 is column 9\. Every/);

    const column = CELLS.map((cell) => row[cellAt(columnOf(cell), rowOf(cell))]);
    expect(found(hiddenSingle, Board.from(column))).toEqual(placement("r9c1=7", "column 1"));
    expect(hiddenSingle(Board.from(column))!.explanation).toMatch(/^In column 1, the only place for 7 is row 9\. Every/);
  });
  it("says so when the notes, not the digits, leave one spot", () => {
    const board = sevens(`
      xxxxxxxxx xxxxxxxxx xxxxxxxxx
      xxx...xxx xxx.x.xxx xxx...xxx
      xxxxxxxxx xxxxxxxxx xxxxxxxxx`);
    expect(found(hiddenSingle, board)).toEqual(placement("r5c5=7", "the center box"));
    expect(hiddenSingle(board)!.explanation).toBe(
      "In the center box, the only place for 7 is row 5, column 5. The notes already rule it out everywhere else there.",
    );
  });

  const aroundTheCenter = `
    ....4.... ....5.... .........
    ...7..... 12......3 .....8...
    ......... ......... ....6....`;
  it("finds a cell with one digit left", () => {
    const board = Board.from(parseGrid(aroundTheCenter));
    expect(found(nakedSingle, board)).toEqual(placement("r5c5=9", "the center box"));
    expect(nakedSingle(board)!.explanation).toBe(
      "Row 5, column 5 can only be 9. Every other digit is already in its row, column or box.",
    );
  });
  it("finds nothing when every cell has two digits left", () => {
    expect(nakedSingle(Board.from(parseGrid(aroundTheCenter.replace("8", "."))))).toBeNull();
  });
  it("explains a cell narrowed down by notes", () => {
    const limits = CELLS.map((cell) => (cell === 40 ? bit(9) : ALL_DIGITS));
    expect(nakedSingle(Board.from(EMPTY, limits))!.explanation).toBe(
      "Row 5, column 5 can only be 9. The notes already rule out every other digit there.",
    );
  });

  it("solves an easy puzzle", () => {
    const board = Board.from(parseGrid(GIVENS));
    for (let step = fullHouse(board) ?? hiddenSingle(board); step; step = fullHouse(board) ?? hiddenSingle(board)) {
      board.apply(step);
    }
    expect(formatGrid(board.values)).toBe(SOLUTION);
  });
});

describe("pointing and claiming", () => {
  const inBox = `
    ...xxxxxx x.x.x..x. ...xxxxxx
    xxxxxxxxx xxxxxxxxx xxxxxxxxx
    xxxxxxxxx xxxxxxxxx xxxxxxxxx`;
  it("points out of a box along a row or column", () => {
    const row = removal("r2c1=7 r2c3=7", "r2c5=7 r2c8=7", "the top-left box");
    expect(found(pointing, sevens(inBox))).toEqual(row);
    expect(pointing(sevens(inBox))!.explanation).toBe(
      "In the top-left box, the only places for 7 are the yellow notes, and they are all in row 2. " +
        "One of them has to be right, so 7 cannot go anywhere else in row 2.",
    );
    const column = removal("r1c2=7 r3c2=7", "r5c2=7 r8c2=7", "the top-left box");
    expect(found(pointing, sevens(inBox, true))).toEqual(column);
  });
  it("does not point when the box has a spot off the line, or only one spot", () => {
    expect(pointing(sevens(inBox.replace("...xxxxxx", ".x.xxxxxx")))).toBeNull();
    expect(pointing(sevens(inBox.replace("x.x.x..x.", "x...x..x.")))).toBeNull();
  });

  const inRow = `
    xxxxxxxxx xxxxxxxxx xxxxxxxxx
    xxx.x.xxx ...x.x... xxxx..xxx
    xxxxxxxxx xxxxxxxxx xxxxxxxxx`;
  it("claims a box from a row or column", () => {
    expect(found(claiming, sevens(inRow))).toEqual(removal("r5c4=7 r5c6=7", "r4c5=7 r6c4=7", "row 5"));
    expect(claiming(sevens(inRow))!.explanation).toBe(
      "In row 5, the only places for 7 are the yellow notes, and they are all in the center box. " +
        "One of them has to be right, so 7 cannot go anywhere else in the center box.",
    );
    expect(found(claiming, sevens(inRow, true))).toEqual(removal("r4c5=7 r6c5=7", "r4c6=7 r5c4=7", "column 5"));
  });
  it("does not claim when the row reaches another box", () => {
    expect(claiming(sevens(inRow.replace("...x.x...", "...x.x..x")))).toBeNull();
  });
});

describe("naked subsets", () => {
  it("finds a pair", () => {
    const board = rowOfNotes("37 1357 2468 2468 1234 1245689 37 1245689 1245689");
    expect(found(nakedPair, board)).toEqual(removal("r4c1=37 r4c7=37", "r4c2=37 r4c5=3", "row 4"));
    expect(nakedPair(board)!.explanation).toBe(
      "In row 4, the two cells with yellow notes can only hold 3 and 7. " +
        "Between them they use up both digits, so no other cell in row 4 can have them.",
    );
  });
  it("finds no pair when the digits differ, or when it removes nothing", () => {
    expect(nakedPair(rowOfNotes("37 1357 2468 2468 1234 1245689 38 1245689 1245689"))).toBeNull();
    expect(nakedPair(rowOfNotes("37 1245 2468 2468 1246 1245689 37 1245689 1245689"))).toBeNull();
  });

  it("finds a triple in which no cell has all three digits", () => {
    const board = rowOfNotes("13 1245689 2468 37 1234 24568 17 2459 2689");
    expect(found(nakedTriple, board)).toEqual(removal("r4c1=13 r4c4=37 r4c7=17", "r4c2=1 r4c5=13", "row 4"));
    expect(nakedTriple(board)!.explanation).toBe(
      "In row 4, the three cells with yellow notes can only hold 1, 3 and 7. " +
        "Between them they use up all three digits, so no other cell in row 4 can have them.",
    );
  });
  it("does not call a pair and a hanger-on a triple", () => {
    const board = rowOfNotes("37 1245689 2468 37 1234 24568 13 2459 2689");
    expect(found(nakedPair, board)!.removes).toBe("r4c5=3 r4c7=3");
    expect(nakedTriple(board)).toBeNull();
  });

  it("finds a quad", () => {
    const board = rowOfNotes("12 156789 23 56789 34 56789 14 456789 56789");
    expect(found(nakedQuad, board)).toEqual(removal("r4c1=12 r4c3=23 r4c5=34 r4c7=14", "r4c2=1 r4c8=4", "row 4"));
    expect([nakedPair(board), nakedTriple(board)]).toEqual([null, null]);
  });
  it("finds no quad over five digits, or in two pairs", () => {
    expect(nakedQuad(rowOfNotes("12 156789 23 56789 34 56789 15 456789 56789"))).toBeNull();
    expect(nakedQuad(rowOfNotes("12 156789 12 56789 34 56789 34 456789 56789"))).toBeNull();
  });
});

describe("hidden subsets", () => {
  it("finds a pair", () => {
    const board = rowOfNotes("13567 124568 24689 12459 124689 1245689 2379 1245689 45689");
    expect(found(hiddenPair, board)).toEqual(removal("r4c1=37 r4c7=37", "r4c1=156 r4c7=29", "row 4"));
    expect(hiddenPair(board)!.explanation).toBe(
      "The digits 3 and 7 fit in only two cells of row 4, the ones with yellow notes. " +
        "Those cells have to hold both digits, so nothing else can go there.",
    );
  });
  it("finds no pair when one digit has a third spot, or when the cells hold nothing else", () => {
    expect(hiddenPair(rowOfNotes("13567 1245678 24689 12459 124689 1245689 2379 1245689 45689"))).toBeNull();
    expect(hiddenPair(rowOfNotes("37 124568 24689 12459 124689 1245689 37 1245689 45689"))).toBeNull();
  });

  it("finds a triple", () => {
    const board = rowOfNotes("13467 1258 134678 14678 459 13678 3467 2679 1348");
    expect(found(hiddenTriple, board)).toEqual(
      removal("r4c2=25 r4c5=59 r4c8=29", "r4c2=18 r4c5=4 r4c8=67", "row 4"),
    );
    expect(hiddenPair(board)).toBeNull();
  });
  it("finds no triple when one digit has a fourth spot", () => {
    expect(hiddenTriple(rowOfNotes("134679 1258 134678 14678 459 13678 3467 2679 1348"))).toBeNull();
  });

  it("finds a quad", () => {
    const board = rowOfNotes("125 56789 236 56789 56789 347 56789 56789 1489");
    expect(found(hiddenQuad, board)).toEqual(
      removal("r4c1=12 r4c3=23 r4c6=34 r4c9=14", "r4c1=5 r4c3=6 r4c6=7 r4c9=89", "row 4"),
    );
    expect([hiddenPair(board), hiddenTriple(board)]).toEqual([null, null]);
  });
  it("finds no quad when one digit has a fifth cell", () => {
    expect(hiddenQuad(rowOfNotes("125 456789 236 56789 56789 347 56789 56789 1489"))).toBeNull();
  });
});

describe("fish", () => {
  const xWingMap = `
    xx.xx.xxx ..x..x... xxxxx.xxx
    xx.xx.xxx xx.xxxxxx xx.xx.xxx
    xx.xx.xxx ..x..x... xx.xx.xxx`;
  it("finds an X-Wing by rows and by columns", () => {
    expect(found(xWing, sevens(xWingMap))).toEqual(
      removal("r2c3=7 r2c6=7 r8c3=7 r8c6=7", "r3c3=7 r5c6=7", "row 2", "row 8"),
    );
    expect(xWing(sevens(xWingMap))!.explanation).toBe(
      "In rows 2 and 8, the only places for 7 are in columns 3 and 6. " +
        "Each of these rows needs its own 7 in a different column, so they use up both columns. " +
        "That leaves no room for 7 anywhere else in those columns.",
    );
    expect(found(xWing, sevens(xWingMap, true))).toEqual(
      removal("r3c2=7 r3c8=7 r6c2=7 r6c8=7", "r3c3=7 r6c5=7", "column 2", "column 8"),
    );
  });
  it("finds no X-Wing when a row has a third spot, or when it removes nothing", () => {
    expect(xWing(sevens(xWingMap.replace("..x..x...", "..x..x..x")))).toBeNull();
    expect(xWing(sevens(xWingMap.replace("xxxxx.xxx", "xx.xx.xxx").replace("xx.xxxxxx", "xx.xx.xxx")))).toBeNull();
  });

  const swordfishMap = `
    .x..x.... x.xx.xx.x x.xxxxx.x
    x.xx.xx.x ....x..x. x.xx.xx.x
    x.xx.xxxx x.xx.xx.x .x.....x.`;
  it("finds a Swordfish in which every row has two spots", () => {
    expect(found(swordfish, sevens(swordfishMap))).toEqual(
      removal("r1c2=7 r1c5=7 r5c5=7 r5c8=7 r9c2=7 r9c8=7", "r3c5=7 r7c8=7", "row 1", "row 5", "row 9"),
    );
    expect(xWing(sevens(swordfishMap))).toBeNull();
  });
  it("finds no Swordfish when a row has a spot too many, or when two rows are already an X-Wing", () => {
    expect(swordfish(sevens(swordfishMap.replace(".x..x....", ".x..x...x")))).toBeNull();
    const withThirdRow = sevens(xWingMap.replace("xx.xxxxxx", "..x..x..x"));
    expect(found(xWing, withThirdRow)!.removes).toBe("r3c3=7 r5c3=7 r5c6=7");
    expect(swordfish(withThirdRow)).toBeNull();
  });

  const jellyfishMap = `
    x.x...... .xxxxx.x. .x.xxx.x.
    ..x...x.. .x.xxx.x. ......x.x
    .x.xxx.x. .x.xxx.xx x.......x`;
  it("finds a Jellyfish", () => {
    expect(found(jellyfish, sevens(jellyfishMap))).toEqual(
      removal(
        "r1c1=7 r1c3=7 r4c3=7 r4c7=7 r6c7=7 r6c9=7 r9c1=7 r9c9=7", "r2c3=7 r8c9=7",
        "row 1", "row 4", "row 6", "row 9",
      ),
    );
    expect([xWing(sevens(jellyfishMap)), swordfish(sevens(jellyfishMap))]).toEqual([null, null]);
  });
  it("finds no Jellyfish when a row has a spot too many", () => {
    expect(jellyfish(sevens(jellyfishMap.replace("x.x......", "x.x.x....")))).toBeNull();
  });
});

describe("on random puzzles", () => {
  /** Mulberry32: small, and the same sequence every run. */
  function seededRandom(seed: number) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
    };
  }
  const random = seededRandom(2024);
  const shuffled = <T>(items: readonly T[]) =>
    items.map((item) => ({ item, order: random() })).sort((a, b) => a.order - b.order).map(({ item }) => item);

  function randomPuzzle() {
    const grid = [...EMPTY];
    for (const box of [18, 22, 26]) shuffled(DIGITS).forEach((digit, i) => (grid[HOUSES[box][i]] = digit));
    const [solution] = findSolutions(grid, 1);
    const givens = [...solution];
    for (const cell of shuffled(CELLS)) {
      givens[cell] = 0;
      if (!hasUniqueSolution(givens)) givens[cell] = solution[cell];
    }
    return { givens, solution };
  }

  /** Notes with some wrong digits already crossed out, as a player might have them. */
  const someNotes = (solution: Values): Mask[] =>
    solution.map((digit) => maskOf(DIGITS.filter((d: Digit) => d === digit || random() < 0.8)));

  it("only takes sound steps that change something", () => {
    const seen = new Set<Technique>();
    const problems: string[] = [];

    const check = (technique: Technique, finder: Finder, board: Board, solution: Values) => {
      const before = [...board.values, ...board.candidates].join();
      const step = finder(board);
      const complain = (problem: string) => problems.push(`${technique}: ${problem} on ${formatGrid(board.values)}`);
      if ([...board.values, ...board.candidates].join() !== before) complain("changed the board");
      if (!step) return null;

      seen.add(technique);
      const { placements, eliminations, key, houses, nudge, explanation } = step;
      const all = [...placements, ...eliminations, ...key];
      if (step.technique !== technique) complain(`is labeled ${step.technique}`);
      if (!placements.length && !eliminations.length) complain("changes nothing");
      if (placements.some(({ cell, digit }) => solution[cell] !== digit)) complain("places a wrong digit");
      if (eliminations.some(({ cell, digit }) => solution[cell] === digit)) complain("removes a right digit");
      if (all.some(({ cell, digit }) => !board.allows(cell, digit))) complain("uses a candidate that is not there");
      if (new Set(all.map(({ cell, digit }) => cell * 10 + digit)).size !== all.length) complain("repeats a candidate");
      if (!houses.length) complain("shades nothing");
      if (placements.some(({ cell }) => nudge.includes(cellName(cell)))) complain("gives the cell away");
      if (/undefined|NaN|[!\u2014]|\b(a 8|an [1-79])\b/.test(nudge + explanation)) complain("is badly worded");
      return step;
    };

    for (let n = 0; n < 40; n++) {
      const { givens, solution } = randomPuzzle();
      for (const board of [Board.from(givens), Board.from(givens, someNotes(solution))]) {
        while (!board.isFull) {
          const steps = FINDERS.map(([technique, finder]) => check(technique, finder, board, solution));
          const easiest = steps.find((step) => step);
          if (!easiest) break;
          board.apply(easiest);
        }
        if (board.isFull && formatGrid(board.values) !== formatGrid(solution)) problems.push("reached a wrong solution");
      }
    }
    expect(problems).toEqual([]);
    expect(FINDERS.map(([technique]) => technique).filter((technique) => !seen.has(technique))).toEqual([]);
  });
});
