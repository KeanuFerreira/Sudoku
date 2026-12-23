import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import type { CellDigit, Finder, Step } from "../src/engine/board";
import type { Technique } from "../src/engine/difficulty";
import { ALL_DIGITS, bit, cellAt, cellName, CELLS, DIGITS, HOUSES, maskOf } from "../src/engine/grid";
import type { Cell, Digit, House, Mask } from "../src/engine/grid";
import { findSolutions, hasUniqueSolution } from "../src/engine/search";
import { xyChain } from "../src/engine/techniques/chains";
import { simpleColoring, skyscraper, twoStringKite } from "../src/engine/techniques/patterns";
import { bugPlusOne, uniqueRectangle } from "../src/engine/techniques/uniqueness";
import { wWing, xyWing, xyzWing } from "../src/engine/techniques/wings";

// Cells are written the way the app names them: "r2c5" is row 2, column 5.
const cellOf = (name: string): Cell => cellAt(Number(name[1]) - 1, Number(name[3]) - 1);
const nameOf = (cell: Cell) => `r${Math.floor(cell / 9) + 1}c${(cell % 9) + 1}`;
const cellsOf = (names: string) => names.split(" ").map(cellOf);
const row = (n: number): House => n - 1;
const column = (n: number): House => 8 + n;
const box = (n: number): House => 17 + n;

/** Reads as "4: r1c6 r3c6", ordered by digit and then by cell. */
function written(notes: readonly CellDigit[]) {
  return DIGITS.filter((digit) => notes.some((note) => note.digit === digit))
    .map((digit) => {
      const cells = notes.filter((note) => note.digit === digit).map((note) => note.cell);
      return `${digit}: ${cells.sort((a, b) => a - b).map(nameOf).join(" ")}`;
    })
    .join(", ");
}

/** An empty board with every note in every cell, except where a digit only fits in the given cells of a house. */
function boardWhere(digit: Digit, spots: [House, string][]) {
  const limits = new Array<Mask>(81).fill(ALL_DIGITS);
  for (const [house, names] of spots) {
    for (const cell of HOUSES[house]) if (!cellsOf(names).includes(cell)) limits[cell] &= ~bit(digit);
  }
  return Board.from(new Array(81).fill(0), limits);
}

/** The same board with some cells narrowed down to a few notes, as in { r1c1: "37" }. */
function withNotes(notes: Record<string, string>, board = boardWhere(1, [])) {
  const next = board.clone();
  for (const [name, digits] of Object.entries(notes)) next.candidates[cellOf(name)] &= maskOf([...digits].map(Number));
  return next;
}

/** Reads 81 cells: one digit is a filled cell, more are notes. */
function position(text: string) {
  const cells = text.trim().split(/\s+/);
  return Board.from(
    cells.map((c) => (c.length === 1 ? Number(c) : 0)),
    cells.map((c) => maskOf([...c].map(Number))),
  );
}

describe("skyscraper", () => {
  it("rules a digit out where it sees both far ends", () => {
    const step = skyscraper(boardWhere(4, [[row(2), "r2c3 r2c5"], [row(7), "r7c3 r7c6"]]))!;
    expect(written(step.eliminations)).toBe("4: r1c6 r3c6 r8c5 r9c5");
    expect(written(step.key)).toBe("4: r2c3 r7c3");
    expect(written(step.other)).toBe("4: r2c5 r7c6");
    expect(step.houses).toEqual([row(2), row(7)]);
    expect(step.nudge).toBe("Compare where 4 can go in row 2 and in row 7.");
    expect(step.explanation).toBe(
      "4 has just two spots in row 2 and two in row 7. The yellow 4s share column 3, so they can't both be right, " +
        "and at least one green 4 must be. Any cell that sees both green 4s can't be 4.",
    );
  });
  it("works on columns too", () => {
    const step = skyscraper(boardWhere(4, [[column(2), "r3c2 r5c2"], [column(7), "r3c7 r6c7"]]))!;
    expect(written(step.eliminations)).toBe("4: r5c8 r5c9 r6c1 r6c3");
    expect(step.houses).toEqual([column(2), column(7)]);
  });
  it("leaves an X-Wing alone", () => {
    expect(skyscraper(boardWhere(4, [[row(2), "r2c3 r2c5"], [row(7), "r7c3 r7c5"]]))).toBeNull();
  });
  it("needs two houses with just two spots", () => {
    expect(skyscraper(boardWhere(4, [[row(2), "r2c3 r2c5"], [row(7), "r7c3 r7c6 r7c9"]]))).toBeNull();
  });
});

describe("two-string kite", () => {
  it("rules a digit out where the far ends cross", () => {
    const step = twoStringKite(boardWhere(4, [[row(2), "r2c2 r2c7"], [column(3), "r3c3 r8c3"]]))!;
    expect(written(step.eliminations)).toBe("4: r8c7");
    expect(written(step.key)).toBe("4: r2c2 r3c3");
    expect(written(step.other)).toBe("4: r2c7 r8c3");
    expect(step.houses).toEqual([row(2), column(3)]);
    expect(step.explanation).toContain("share the top-left box");
  });
  it("needs the far ends outside the shared box", () => {
    expect(twoStringKite(boardWhere(4, [[row(2), "r2c1 r2c2"], [column(3), "r3c3 r8c3"]]))).toBeNull();
  });
  it("needs two different cells in the shared box", () => {
    expect(twoStringKite(boardWhere(4, [[row(2), "r2c3 r2c7"], [column(3), "r2c3 r8c3"]]))).toBeNull();
  });
});

describe("simple coloring", () => {
  it("rules a digit out where it sees both colors", () => {
    const step = simpleColoring(
      boardWhere(4, [[row(1), "r1c1 r1c5"], [column(5), "r1c5 r9c5"], [row(9), "r9c2 r9c5"]]),
    )!;
    expect(written(step.eliminations)).toBe("4: r2c2 r3c2 r7c1 r8c1");
    expect(written(step.key)).toBe("4: r1c1 r9c5");
    expect(written(step.other)).toBe("4: r1c5 r9c2");
    expect(step.explanation).toContain("A cell that sees both colors can't be 4 either way.");
  });
  it("rules out a color that appears twice in a house", () => {
    const step = simpleColoring(
      boardWhere(4, [[row(1), "r1c1 r1c5"], [column(5), "r1c5 r6c5"], [row(6), "r6c2 r6c5"], [column(2), "r2c2 r6c2"]]),
    )!;
    expect(written(step.eliminations)).toBe("4: r1c1 r2c2 r6c5");
    expect(written(step.key)).toBe("4: r1c5 r6c2");
    expect(step.other).toEqual(step.eliminations);
    expect(step.houses).toEqual([box(1)]);
    expect(step.explanation).toContain("Two green ones share the top-left box, which is impossible, so they are all wrong.");
  });
  it("finds nothing when no cell sees both colors", () => {
    expect(simpleColoring(boardWhere(4, [[row(1), "r1c1 r1c5"], [column(5), "r1c5 r6c5"]]))).toBeNull();
  });
});

describe("XY-Wing", () => {
  it("rules out the digit the pincers share", () => {
    const step = xyWing(withNotes({ r1c1: "37", r1c6: "35", r3c2: "57" }))!;
    expect(written(step.eliminations)).toBe("5: r1c2 r1c3 r3c4 r3c5 r3c6");
    expect(written(step.key)).toBe("3: r1c1, 7: r1c1");
    expect(written(step.other)).toBe("5: r1c6 r3c2");
    expect(step.nudge).toBe("Look for three cells with two notes each, made from 3, 5 and 7.");
    expect(step.explanation).toBe(
      "The yellow cell, row 1, column 1, is either 3 or 7. If it is 3, one green 5 must be right. " +
        "If it is 7, the other one must be. So any cell that sees both green 5s can't be 5.",
    );
  });
  it("leaves a Naked Triple alone", () => {
    expect(xyWing(withNotes({ r1c1: "37", r1c6: "35", r1c3: "57" }))).toBeNull();
  });
  it("needs pincers that share a digit", () => {
    expect(xyWing(withNotes({ r1c1: "37", r1c6: "35", r3c2: "67" }))).toBeNull();
  });
});

describe("XYZ-Wing", () => {
  it("rules the shared digit out where it sees all three cells", () => {
    const step = xyzWing(withNotes({ r1c1: "357", r1c6: "35", r3c2: "57" }))!;
    expect(written(step.eliminations)).toBe("5: r1c2 r1c3");
    expect(written(step.key)).toBe("3: r1c1, 5: r1c1, 7: r1c1");
    expect(written(step.other)).toBe("5: r1c6 r3c2");
    expect(step.explanation).toContain("has the notes 3, 5 and 7. If it is 3 or 7,");
    expect(step.explanation).toContain("any cell that sees all three can't be 5.");
  });
  it("finds nothing when no cell that sees all three has the digit", () => {
    expect(xyzWing(withNotes({ r1c1: "357", r1c6: "35", r3c2: "57", r1c2: "124", r1c3: "124" }))).toBeNull();
  });
  it("leaves a Naked Triple alone", () => {
    expect(xyzWing(withNotes({ r1c1: "357", r1c6: "35", r1c3: "57" }))).toBeNull();
  });
});

describe("W-Wing", () => {
  const ends = { r1c1: "37", r5c6: "37" };
  it("links two cells with the same notes", () => {
    const step = wWing(withNotes(ends, boardWhere(3, [[column(9), "r1c9 r5c9"]])))!;
    expect(written(step.eliminations)).toBe("7: r1c6 r5c1");
    expect(written(step.key)).toBe("3: r1c9 r5c9");
    expect(written(step.other)).toBe("7: r1c1 r5c6");
    expect(step.houses).toEqual([column(9)]);
    expect(step.explanation).toContain("column 9 would have no spot left for 3");
  });
  it("needs a house where the linking digit has just two spots", () => {
    expect(wWing(withNotes(ends, boardWhere(3, [[column(9), "r1c9 r5c9 r8c9"]])))).toBeNull();
  });
});

describe("unique rectangle", () => {
  const twoSolutions = "the puzzle would have two solutions";
  it("type 1: opens up the fourth corner", () => {
    const step = uniqueRectangle(withNotes({ r1c1: "37", r1c5: "37", r2c1: "37", r2c5: "357" }))!;
    expect(written(step.eliminations)).toBe("3: r2c5, 7: r2c5");
    expect(written(step.key)).toBe("3: r1c1 r1c5 r2c1, 7: r1c1 r1c5 r2c1");
    expect(step.explanation).toContain("If row 2, column 5 were 3 or 7 too");
    expect(step.explanation).toContain(twoSolutions);
  });
  it("type 1: names one digit when the other is already gone", () => {
    const step = uniqueRectangle(withNotes({ r4c2: "37", r8c2: "37", r4c3: "37", r8c3: "57" }))!;
    expect(written(step.eliminations)).toBe("7: r8c3");
    expect(step.explanation).toContain("It has only one, so that cell can't be 7.");
  });
  it("type 2: one of two corners must hold the extra digit", () => {
    const step = uniqueRectangle(withNotes({ r1c1: "37", r1c5: "37", r2c1: "357", r2c5: "357" }))!;
    expect(written(step.eliminations)).toBe("5: r2c2 r2c3 r2c4 r2c6 r2c7 r2c8 r2c9");
    expect(written(step.other)).toBe("5: r2c1 r2c5");
    expect(step.explanation).toContain(twoSolutions);
  });
  it("type 4: one digit is locked into two corners", () => {
    const locked = boardWhere(3, [[row(2), "r2c1 r2c5"]]);
    const step = uniqueRectangle(withNotes({ r1c1: "37", r1c5: "37", r2c1: "357", r2c5: "379" }, locked))!;
    expect(written(step.eliminations)).toBe("7: r2c1 r2c5");
    expect(written(step.key)).toBe("3: r1c1 r1c5, 7: r1c1 r1c5");
    expect(written(step.other)).toBe("3: r2c1 r2c5");
    expect(step.houses).toEqual([row(2)]);
    expect(step.explanation).toContain(twoSolutions);
  });
  it("needs corners in exactly two boxes", () => {
    expect(uniqueRectangle(withNotes({ r1c1: "37", r1c5: "37", r5c1: "37", r5c5: "357" }))).toBeNull();
  });
  it("needs four empty corners", () => {
    const values = new Array(81).fill(0);
    values[cellOf("r2c1")] = 7;
    const board = Board.from(values);
    board.candidates[cellOf("r1c5")] = maskOf([3, 7]);
    board.candidates[cellOf("r2c5")] = maskOf([3, 7]);
    expect(uniqueRectangle(board)).toBeNull();
  });
});

describe("BUG+1", () => {
  // Positions reached while solving generated puzzles. Every other cell has two notes.
  const positions: [string, string][] = [
    ["8 in r6c9", `
      8 9 6 7 4 1 3 5 2
      3 5 1 6 2 8 4 7 9
      2 47 47 3 5 9 8 6 1
      4 6 2 8 7 5 1 9 3
      9 1 78 4 6 3 5 2 78
      5 78 3 1 9 2 6 48 478
      6 48 5 2 1 7 9 3 48
      1 2 48 9 3 6 7 48 5
      7 3 9 5 8 4 2 1 6`],
    ["8 in r5c9", `
      7 2 1 5 4 9 8 3 6
      8 5 3 1 2 6 9 7 4
      4 9 6 7 8 3 1 2 5
      5 4 28 6 7 1 3 9 28
      3 6 7 28 9 5 4 18 128
      9 1 28 4 3 28 6 5 7
      6 8 5 3 1 7 2 4 9
      12 3 9 28 5 4 7 6 18
      12 7 4 9 6 28 5 18 3`],
    ["3 in r2c3", `
      5 9 1 8 6 2 7 4 3
      6 38 348 34 7 9 2 5 1
      2 7 34 1 5 34 8 9 6
      7 1 5 6 3 8 9 2 4
      89 4 89 7 2 1 3 6 5
      3 2 6 9 4 5 1 7 8
      1 5 7 2 8 6 4 3 9
      49 6 39 34 1 7 5 8 2
      48 38 2 5 9 34 6 1 7`],
  ];
  it.each(positions)("places the %s", (answer, text) => {
    const board = position(text);
    const [digit, name] = answer.split(" in ");
    const step = bugPlusOne(board)!;
    expect(step.placements).toEqual([{ cell: cellOf(name), digit: Number(digit) }]);
    expect(findSolutions(board.values).map((solution) => solution[cellOf(name)])).toEqual([Number(digit)]);
    expect(step.explanation).toContain("The puzzle has only one");
    expect(step.nudge).not.toContain(cellName(cellOf(name)));
  });
  it.each([
    ["the cell with three notes has only two", "r6c9", [4, 7]],
    ["another cell has three notes", "r5c3", [3, 7, 8]],
    ["a note has more or fewer than two spots", "r5c3", [3, 7]],
  ])("finds nothing when %s", (_, name, notes) => {
    const board = position(positions[0][1]);
    board.candidates[cellOf(name)] = maskOf(notes);
    expect(bugPlusOne(board)).toBeNull();
  });
});

describe("XY-Chain", () => {
  const four = { r1c1: "47", r1c5: "37", r6c5: "39", r6c2: "49" };
  it("rules the end digit out where it sees both ends", () => {
    const step = xyChain(withNotes(four))!;
    expect(written(step.eliminations)).toBe("4: r1c2 r2c2 r3c2 r4c1 r5c1 r6c1");
    expect(step.key).toEqual([
      { cell: cellOf("r1c1"), digit: 7 }, { cell: cellOf("r1c5"), digit: 3 }, { cell: cellOf("r6c5"), digit: 9 },
    ]);
    expect(written(step.other)).toBe("4: r1c1 r6c2");
    expect(step.explanation).toBe(
      "If the green 4 in row 1, column 1 is wrong, that cell is 7. This forces the other yellow notes in turn: " +
        "3, then 9, and finally the green 4 in row 6, column 2. " +
        "So one green 4 is always right, and any cell that sees both can't be 4.",
    );
  });
  it("prefers the shortest chain", () => {
    const five = { r1c1: "12", r1c4: "25", r4c4: "56", r4c8: "68", r7c8: "18" };
    const later = { r2c2: "47", r2c6: "37", r9c6: "39", r9c3: "49" };
    expect(written(xyChain(withNotes(five))!.eliminations)).toBe("1: r1c8 r7c1");
    expect(written(xyChain(withNotes({ ...five, ...later }))!.other)).toBe("4: r2c2 r9c3");
  });
  it("leaves an XY-Wing alone", () => {
    expect(xyChain(withNotes({ r1c1: "37", r1c6: "35", r3c2: "57" }))).toBeNull();
  });
  it("needs the same digit at both ends", () => {
    expect(xyChain(withNotes({ ...four, r6c2: "89" }))).toBeNull();
  });
});

describe("soundness", () => {
  const finders: Partial<Record<Technique, Finder>> = {
    skyscraper, "two-string-kite": twoStringKite, "simple-coloring": simpleColoring, "xy-wing": xyWing,
    "xyz-wing": xyzWing, "w-wing": wWing, "unique-rectangle": uniqueRectangle, "xy-chain": xyChain,
  };

  it("never rules out a digit of the solution", () => {
    const random = seededRandom(1);
    const fired = Object.fromEntries(Object.keys(finders).map((technique) => [technique, 0]));
    for (let i = 0; i < 100; i++) {
      const { givens, solution } = randomPuzzle(random);
      for (let k = 0; k < 10; k++) {
        const start = randomPosition(givens, solution, random);
        for (const [technique, find] of Object.entries(finders)) {
          const board = start.clone();
          for (let step = checkedStep(find, board, solution); step; step = checkedStep(find, board, solution)) {
            expect(step.technique).toBe(technique);
            fired[technique]++;
            board.apply(step);
          }
        }
      }
    }
    for (const count of Object.values(fired)) expect(count).toBeGreaterThan(20);
  });

  /** Runs a finder and checks everything a step promises. */
  function checkedStep(find: Finder, board: Board, solution: readonly Digit[]): Step | null {
    const before = board.clone();
    const step = find(board);
    if (!step) return null;
    const { placements, eliminations, key, other, nudge, explanation } = step;
    const inKey = ({ cell, digit }: CellDigit) => key.some((note) => note.cell === cell && note.digit === digit);
    const problems = {
      changesNothing: !eliminations.length || placements.length > 0,
      notOnTheBoard: [...eliminations, ...key, ...other].some(({ cell, digit }) => !board.allows(cell, digit)),
      rulesOutTheSolution: eliminations.some(({ cell, digit }) => solution[cell] === digit),
      hasTwoColors: [...other, ...eliminations].some(inKey),
      givesTheCellAway: eliminations.some(({ cell }) => nudge.includes(cellName(cell))),
      hasBrokenText: /undefined|null|NaN/.test(nudge + explanation),
      changesTheBoard: board.candidates.some((notes, cell) => notes !== before.candidates[cell]),
    };
    if (Object.values(problems).includes(true)) throw new Error(JSON.stringify({ problems, step }));
    return step;
  }
});

type Random = () => number;

function seededRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Fills three boxes at random, completes the grid, then clears cells while the solution stays unique. */
function randomPuzzle(random: Random) {
  const seed = new Array<number>(81).fill(0);
  for (const house of [box(1), box(5), box(9)]) {
    const digits = shuffled(DIGITS, random);
    HOUSES[house].forEach((cell, i) => (seed[cell] = digits[i]));
  }
  const [solution] = findSolutions(seed, 1);
  const givens = [...solution];
  for (const cell of shuffled(CELLS, random)) {
    givens[cell] = 0;
    if (!hasUniqueSolution(givens)) givens[cell] = solution[cell];
  }
  return { givens, solution };
}

/** A later stage of the puzzle: some cells filled in and some wrong notes gone. */
function randomPosition(givens: readonly number[], solution: readonly number[], random: Random) {
  const [filled, cleared] = [random(), random() * 0.9];
  const values = givens.map((value, cell) => (value || random() >= filled ? value : solution[cell]));
  const limits = CELLS.map((cell) => maskOf(DIGITS.filter((d) => d === solution[cell] || random() >= cleared)));
  return Board.from(values, limits);
}
