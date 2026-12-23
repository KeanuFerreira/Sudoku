import { describe, expect, it } from "vitest";
import { Board } from "../src/engine/board";
import { bit, CELLS, digitsIn, has, HOUSES } from "../src/engine/grid";
import type { Cell, Digit } from "../src/engine/grid";
import { clueConflicts } from "../src/engine/modes/clues";
import type { Clue } from "../src/engine/modes/clues";
import { bendBoxes, DIAGONAL_RULES, jigsawRules, KNIGHT_RULES, WINDOWS_RULES } from "../src/engine/modes/layouts";
import { boxes, CLASSIC, conflictsIn, digitsSeenBy, makeRules, sight } from "../src/engine/rules";
import type { Rules } from "../src/engine/rules";
import { isConnected, PEERS, randomFrom } from "./helpers";

const withDigits = (digits: Record<Cell, Digit>) => CELLS.map((cell) => digits[cell] ?? 0);
const withClues = (...clues: Clue[]) => makeRules({ mode: "thermo", houses: HOUSES, clues });
/** The digits still possible in a cell, going by the digits on the board. */
const possible = (cell: Cell, digits: Record<Cell, Digit>, rules: Rules) =>
  digitsIn(0x1ff & ~digitsSeenBy(cell, withDigits(digits), rules));
const newPeers = (cell: Cell, rules: Rules) => rules.peers[cell].filter((peer) => !PEERS[cell].includes(peer));

describe("layouts", () => {
  it("has the usual peers and boxes in classic", () => {
    expect(CLASSIC.peers).toEqual(PEERS);
    expect(boxes(CLASSIC)).toEqual(CELLS.map((cell) => HOUSES.findIndex((cells, i) => i >= 18 && cells.includes(cell))));
  });
  it("adds the diagonals", () => {
    expect(newPeers(0, DIAGONAL_RULES)).toEqual([30, 40, 50, 60, 70, 80]);
    expect(newPeers(8, DIAGONAL_RULES)).toEqual([32, 40, 48, 56, 64, 72]);
    expect(newPeers(1, DIAGONAL_RULES)).toEqual([]);
    expect([27, 28].map(DIAGONAL_RULES.inHouse)).toEqual([
      "on the diagonal from the top left", "on the diagonal from the top right",
    ]);
  });
  it("adds four windows that cross the boxes", () => {
    expect(WINDOWS_RULES.houses).toHaveLength(31);
    expect(WINDOWS_RULES.houses[27]).toEqual([10, 11, 12, 19, 20, 21, 28, 29, 30]);
    expect(newPeers(10, WINDOWS_RULES)).toEqual([21, 29, 30]);
    expect(WINDOWS_RULES.inHouse(30)).toBe("in the bottom-right window");
  });
  it("adds the knight's moves", () => {
    expect(newPeers(40, KNIGHT_RULES)).toEqual([21, 23, 29, 33, 47, 51, 57, 59]);
    // From a corner, both moves end inside the box.
    expect(newPeers(0, KNIGHT_RULES)).toEqual([]);
  });
  it("bends every box into a connected shape that still sits where the usual one does", () => {
    for (let seed = 1; seed <= 30; seed++) {
      jigsawRules(bendBoxes(randomFrom(seed))).houses.slice(18).forEach((shape, i) => {
        expect(shape).toHaveLength(9);
        expect(isConnected(shape)).toBe(true);
        // Tips call them "the top-left box" and so on.
        const kept = shape.filter((cell) => HOUSES[18 + i].includes(cell)).length;
        expect(kept).toBeGreaterThan(4);
        expect(kept).toBeLessThan(8);
      });
    }
  });
  it.each([DIAGONAL_RULES, WINDOWS_RULES, KNIGHT_RULES, jigsawRules(bendBoxes(randomFrom(1)))])(
    "clears a placed digit from everything the cell sees ($mode)",
    (rules) => {
      const placed = CELLS.find((cell) => newPeers(cell, rules).length)!;
      const board = Board.from(withDigits({}), undefined, rules);
      board.place(placed, 5);
      for (const cell of CELLS.filter((other) => other !== placed)) {
        const isPeer = rules.peers[placed].includes(cell);
        expect(has(board.candidates[cell], 5)).toBe(!isPeer);
        expect(board.sees(placed, cell)).toBe(isPeer);
        expect(digitsSeenBy(cell, board.values, rules)).toBe(isPeer ? bit(5) : 0);
      }
      expect(board.clone().rules).toBe(rules);
      const [clash] = newPeers(placed, rules);
      const twice = withDigits({ [placed]: 5, [clash]: 5 });
      expect(conflictsIn(twice, rules)).toEqual([placed, clash]);
      expect(conflictsIn(twice, CLASSIC)).toEqual([]);
    },
  );
});

describe("clues", () => {
  const thermo = withClues({ kind: "thermo", cells: [0, 10, 20, 30] });
  const dot = withClues({ kind: "dot", cells: [40, 41] });
  const cage = withClues({ kind: "cage", cells: [0, 1, 9], sum: 9 });

  it("leaves room for the rest of a thermometer", () => {
    expect(possible(0, {}, thermo)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(possible(30, {}, thermo)).toEqual([4, 5, 6, 7, 8, 9]);
    expect(possible(20, { 10: 5 }, thermo)).toEqual([6, 7, 8]);
    expect(possible(0, { 20: 4 }, thermo)).toEqual([1, 2]);
  });
  it("keeps the digits beside a dot one apart", () => {
    expect(possible(41, { 40: 5 }, dot)).toEqual([4, 6]);
    expect(possible(41, { 40: 9 }, dot)).toEqual([8]);
    expect(possible(41, {}, dot)).toHaveLength(9);
  });
  it("only allows digits that can still add up to a cage's sum", () => {
    expect(possible(0, {}, cage)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(possible(0, { 1: 5 }, cage)).toEqual([1, 3]);
    expect(possible(9, { 0: 2, 1: 4 }, cage)).toEqual([3]);
  });
  it("never repeats a digit in a cage that crosses a box", () => {
    const rules = withClues({ kind: "cage", cells: [2, 3, 11, 12], sum: 20 });
    expect(sight(rules)[2][12]).toBe(1);
    expect(possible(12, { 2: 7 }, rules)).not.toContain(7);
  });
  it("allows even digits only in shaded cells", () => {
    const rules = withClues({ kind: "even", cells: [4] }, { kind: "even", cells: [60] });
    expect(possible(60, {}, rules)).toEqual([2, 4, 6, 8]);
    expect(possible(4, { 5: 2 }, rules)).toEqual([4, 6, 8]);
    // An odd digit in one of them changes nothing for the other.
    expect(possible(60, { 4: 1 }, rules)).toEqual([2, 4, 6, 8]);
    expect(conflictsIn(withDigits({ 4: 1, 60: 2 }), rules)).toEqual([4]);
  });
  it("narrows the other cells of a clue when a digit is placed", () => {
    const board = Board.from(withDigits({}), undefined, thermo);
    board.place(10, 5);
    expect([0, 20, 30].map((cell) => digitsIn(board.candidates[cell]))).toEqual([[1, 2, 3, 4], [6, 7, 8], [7, 8, 9]]);
  });
  it("blames the digits that break a clue, and nothing while it can still be met", () => {
    const [line] = thermo.clues;
    expect(clueConflicts(line, withDigits({ 0: 2, 20: 7 }))).toEqual([]);
    expect(clueConflicts(line, withDigits({ 0: 2, 10: 3, 20: 1 }))).toEqual([20]);
    expect(clueConflicts(line, withDigits({ 10: 6, 20: 5 }))).toEqual([10, 20]);
    // Changing just one of these can't mend it.
    expect(clueConflicts(line, withDigits({ 0: 8, 10: 5, 20: 2 }))).toEqual([0, 10, 20]);
    expect(conflictsIn(withDigits({ 40: 3, 41: 7 }), dot)).toEqual([40, 41]);
    expect(conflictsIn(withDigits({ 0: 1, 1: 2, 9: 3 }), cage)).toEqual([0, 1, 9]);
    expect(conflictsIn(withDigits({ 0: 1, 1: 2, 9: 7 }), cage)).toEqual([9]);
  });
  it("never blames a printed digit", () => {
    // Only a 9 in place of the 2 could bring this cage to 17, but the 2 is printed.
    const heavy = withClues({ kind: "cage", cells: [0, 1, 9], sum: 17 });
    const digits = withDigits({ 0: 2, 1: 3, 9: 5 });
    expect(conflictsIn(digits, heavy)).toEqual([0]);
    expect(conflictsIn(digits, heavy, withDigits({ 0: 2 }))).toEqual([1, 9]);
    expect(conflictsIn(withDigits({ 0: 5, 80: 7, 72: 5 }), CLASSIC, withDigits({ 0: 5 }))).toEqual([72]);
  });
});
