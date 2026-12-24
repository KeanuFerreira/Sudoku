import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import type { Step } from "../src/engine/board";
import { bit, boxOf, CELLS, columnOf, has, HOUSES, parseGrid, rowOf, sizeOf } from "../src/engine/grid";
import type { Cell, House, Mask } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import { explain } from "../src/engine/learn/explain";
import { POSITIONS } from "../src/engine/learn/positions";
import { FINDERS } from "../src/engine/logic";
import { choose, houseNamed, NUMBERS, placesFor, unionOf } from "./helpers";

/** Every board that a lesson leads through, with what the player searches for on it. */
const WALKTHROUGHS = LESSONS.flatMap((lesson) =>
  POSITIONS[lesson].led.map((position, i) => {
    const board = Board.from(parseGrid(position));
    const step = FINDERS[lesson](board)!;
    const searches = explain(step, board).stages.flatMap(({ search }) => search ?? []);
    return { name: `${lesson} ${i + 1}`, board, step, searches };
  }));

describe.each(WALKTHROUGHS)("the search in $name", ({ board, step, searches }) => {
  it("has one answer", () => {
    expect(searches.length).toBeGreaterThan(0);
    expect(countAnswers(step, board)).toBe(1);
  });

  it("takes each right tap, and has a true reason against every other", () => {
    for (const { targets, objection } of searches) {
      const found: number[] = [];
      while (found.length < targets.length) {
        const right = CELLS.filter((cell) => !objection(cell, found));
        expect(right.filter((cell) => !targets.some((cells) => cells.includes(cell)))).toEqual([]);
        for (const cell of CELLS) {
          // A single cell with a digit on it is no answer to anything, so a tap there does nothing.
          if (right.includes(cell) || (targets[0].length === 1 && board.values[cell])) continue;
          const { text, cells } = objection(cell, found)!;
          expect(cells).toContain(cell);
          expect(text).toSatisfy(() => isTrue(text, { board, step, cell, targets, found }));
        }
        const next = targets.findIndex((cells, i) => !found.includes(i) && cells.every((cell) => right.includes(cell)));
        expect(next).toBeGreaterThanOrEqual(0);
        found.push(next);
      }
    }
  });
});

it("the search for a chain asks for one cell at a time, and says where that is", () => {
  for (const { board, step, searches: [{ ask, targets }] } of WALKTHROUGHS.filter(({ step }) => step.technique === "xy-chain")) {
    const chain = [step.other[0].cell, ...targets.flat()];
    for (let found = 0; found < targets.length; found++) {
      const [, name, digit] = /Which cell with two notes in (.+) can't be (\d) then\? Tap it\.$/.exec(ask(found))!;
      const cells = HOUSES[houseNamed(name)].filter((cell) =>
        cell !== chain[found] && sizeOf(board.candidates[cell]) === 2 && board.allows(cell, Number(digit)));
      expect(cells).toEqual([chain[found + 1]]);
    }
  }
});

/** How many answers the question of a walkthrough has, counted without the code that asks it. */
function countAnswers({ technique, key, other, houses }: Step, board: Board): number {
  const { candidates } = board;
  const sees = (a: Cell, b: Cell) => board.sees(a, b);
  const { digit } = key[0];
  const kind = Math.floor(houses[0] / 9);
  const alike = houses.length ? Array.from({ length: 9 }, (_, i) => kind * 9 + i) : [];
  const places = (house: House) => placesFor(board, digit, house);
  const across = kind === 0 ? columnOf : rowOf;
  const isOne = (numbers: readonly number[]) => new Set(numbers).size === 1;
  const withOnly = (mask: Mask, size: number) => CELLS.filter((cell) => sizeOf(candidates[cell]) === size && !(candidates[cell] & ~mask));
  switch (technique) {
    case "pointing": {
      const lineOf = isOne(key.map(({ cell }) => rowOf(cell))) ? rowOf : columnOf;
      return alike.filter((house) => isOne(places(house).map(lineOf))).length;
    }
    case "claiming":
      return alike.filter((house) => isOne(places(house).map(boxOf))).length;
    case "naked-pair":
    case "naked-triple":
    case "naked-quad": {
      const size = sizeOf(unionOf(key.map((note) => bit(note.digit))));
      const open = HOUSES[houses[0]].filter((cell) => candidates[cell]);
      return choose(open, size).filter((cells) => sizeOf(unionOf(cells.map((cell) => candidates[cell]))) === size).length;
    }
    case "x-wing":
    case "swordfish":
    case "jellyfish": {
      const lines = alike.filter((house) => places(house).length > 0);
      return choose(lines, houses.length).filter((some) => new Set(some.flatMap(places).map(across)).size === houses.length).length;
    }
    case "skyscraper": {
      const pairs = choose(alike.filter((house) => places(house).length === 2), 2);
      return pairs.filter(([a, b]) => places(a).some((cell) => places(b).map(across).includes(across(cell)))).length;
    }
    case "two-string-kite": {
      const strings = [...HOUSES.keys()].filter((house) => house < 18 && places(house).length === 2);
      const pairs = choose(strings, 2).filter(([a, b]) => a < 9 && b > 8);
      return pairs.filter(([a, b]) => places(a).some((cell) => places(b).some((end) => end !== cell && boxOf(end) === boxOf(cell)))).length;
    }
    case "xy-wing": {
      const mask = unionOf([...key, ...other].map((note) => bit(note.digit)));
      const isWing = (cells: readonly Cell[]) =>
        new Set(cells.map((cell) => candidates[cell])).size === 3 && cells.some((pivot) => cells.every((cell) => cell === pivot || sees(pivot, cell)));
      return choose(withOnly(mask, 2), 3).filter(isWing).length;
    }
    case "xyz-wing": {
      const mask = candidates[key[0].cell];
      const wingsOf = (pivot: Cell) => choose(withOnly(mask, 2).filter((cell) => sees(pivot, cell)), 2);
      return withOnly(mask, 3).flatMap(wingsOf).filter(([a, b]) => candidates[a] !== candidates[b]).length;
    }
    case "w-wing": {
      const twins = choose(withOnly(candidates[other[0].cell], 2), 2).filter(([a, b]) => !sees(a, b));
      const links = [...HOUSES.keys()].map(places).filter((cells) => cells.length === 2);
      const joined = twins.flatMap(([a, b]) => links.filter(([c, d]) => (sees(a, c) && sees(b, d)) || (sees(a, d) && sees(b, c))));
      return twins.length === 1 ? new Set(joined.map(String)).size : 0;
    }
    case "unique-rectangle": {
      const pair = unionOf(key.map((note) => bit(note.digit)));
      const lines = choose([0, 1, 2, 3, 4, 5, 6, 7, 8], 2);
      const rectangles = lines.flatMap(([a, b]) => lines.map(([c, d]) => [a * 9 + c, a * 9 + d, b * 9 + c, b * 9 + d]));
      const plain = other.length ? 2 : 3;
      return rectangles.filter((corners) =>
        new Set(corners.map(boxOf)).size === 2 &&
        corners.filter((cell) => candidates[cell] === pair).length === plain &&
        (plain === 3 || corners.every((cell) => (candidates[cell] & pair) === pair))).length;
    }
    case "bug-plus-one":
      return CELLS.filter((cell) => sizeOf(candidates[cell]) > 2).length;
  }
  // The other questions ask for all there is to find: every place for some digits, or every partner of a note. A chain asks
  // for one cell at a time.
  return 1;
}

interface Tap {
  board: Board;
  step: Step;
  cell: Cell;
  targets: readonly (readonly Cell[])[];
  found: readonly number[];
}

function isTrue(reason: string, { board, step: { technique, key, other, houses }, cell, targets, found }: Tap): boolean {
  const places = (name: string, digit: string) => placesFor(board, Number(digit), houseNamed(name));
  const notes = board.candidates[cell];
  const chain = [key[0].cell, ...targets.flat()];
  const reached = [chain[0], ...found.map((i) => targets[i][0])];
  const greens = [...new Set(other.map((note) => note.cell))];
  const REASONS: [RegExp, (...parts: string[]) => boolean][] = [
    [/^(.+) has its (\d) already\.$/, (name, digit) => HOUSES[houseNamed(name)].some((c) => board.values[c] === Number(digit))],
    [/^In (.+), the (\d) has places in more than one (row|column|box)\.$/, (name, digit, line) =>
      new Set(places(name, digit).map({ row: rowOf, column: columnOf, box: boxOf }[line]!)).size > 1],
    [/^(.+) has (\w+) places for the (\d)\.$/, (name, count, digit) => places(name, digit).length === NUMBERS.indexOf(count)],
    // With one answer, nothing else goes together.
    [/^(.+) has only (\w+) places too, but no .+\.$/, (name, count) => places(name, String(key[0].digit)).length === NUMBERS.indexOf(count)],
    [/^(No two others go together with this cell|That doesn't complete a rectangle in two boxes)\.$/, () => true],
    [/^This cell isn't in (.+)\.$/, (name) => !HOUSES[houseNamed(name)].includes(cell)],
    [/^This cell has (?!other)(\w+) notes(?:\.|, so it can't be one of them\.|\. The chain only uses cells with two\.)$/, (count) =>
      sizeOf(notes) === NUMBERS.indexOf(count)],
    [/^No other cell in (.+) has the same two notes\.$/, (name) =>
      HOUSES[houseNamed(name)].filter((c) => board.candidates[c] === notes).length === 1 && sizeOf(notes) === 2],
    [/^Any (\w+) cells with this one have more than \1 digits between them\.$/, (count) => {
      const others = HOUSES[houses[0]].filter((c) => c !== cell && board.candidates[c]);
      const size = NUMBERS.indexOf(count);
      return choose(others, size - 1).every((some) => sizeOf(unionOf([cell, ...some].map((c) => board.candidates[c]))) > size);
    }],
    [/^(?:Neither the (\d) nor the (\d)|None of the \w+ digits) fits in this cell\.$/, () => !key.some(({ digit }) => has(notes, digit))],
    [/^There is no (\d) in this cell\.$/, (digit) => !has(notes, Number(digit))],
    [/^This cell doesn't have both (\d) and (\d)\.$/, (a, b) => !has(notes, Number(a)) || !has(notes, Number(b))],
    [/^This cell has an? (\d), which isn't one of the three digits\.$/, (digit) =>
      has(notes, Number(digit)) && ![...key, ...other].some((note) => note.digit === Number(digit))],
    [/^This cell has other notes\.$/, () => notes !== board.candidates[greens[0]]],
    // Two colors
    [/^This one has its color already\.$/, () => reached.includes(cell)],
    [/^This (\d) shares no row, column or box with a colored one\.$/, () => !reached.some((other) => board.sees(cell, other))],
    [/^(.+) has (\w+) places for the (\d), so these two aren't partners\.$/, (name, count, digit) =>
      places(name, digit).length === NUMBERS.indexOf(count) && NUMBERS.indexOf(count) > 2 &&
      places(name, digit).includes(cell) && places(name, digit).some((other) => reached.includes(other))],
    // W-Wing
    [/^This is one of the green cells\.$/, () => technique === "w-wing" && greens.includes(cell)],
    [/^This (\d) sees neither of the green cells\.$/, () => !greens.some((green) => board.sees(cell, green))],
    [/^Its row, column and box all have more than two places for the (\d)\.$/, (digit) =>
      [...HOUSES.keys()].filter((house) => HOUSES[house].includes(cell)).every((house) => placesFor(board, Number(digit), house).length > 2)],
    [/^The other (\d) in (.+) (sees neither green cell|doesn't see the other green cell)\.$/, (digit, name, which) => {
      const [partner, ...more] = places(name, digit).filter((c) => c !== cell);
      const missed = which.startsWith("sees") ? greens : greens.filter((green) => !board.sees(cell, green));
      return !more.length && places(name, digit).includes(cell) && missed.every((green) => !board.sees(partner, green));
    }],
    // XY-Chain
    [/^This is where the chain starts\.$/, () => cell === chain[0]],
  ];
  const fitting = REASONS.filter(([pattern]) => pattern.test(reason));
  return fitting.length === 1 && fitting[0][1](...partsOf(fitting[0][0], reason));
}
const partsOf = (expression: RegExp, text: string) => expression.exec(text)!.slice(1);
