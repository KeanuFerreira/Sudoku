import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { columnOf, rowOf } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { generateTwist } from "../src/engine/modes/generate";
import type { Twist } from "../src/engine/modes/rulesFor";
import { Cage } from "../src/ui/modes/Cage";
import { describeMark } from "../src/ui/modes/describeMark";
import { isBeside, randomFrom } from "./helpers";

describe("what a screen reader says about a mark", () => {
  const regions = Array.from({ length: 81 }, (_, cell) => 3 * Math.floor(rowOf(cell) / 3) + Math.floor(columnOf(cell) / 3)).join("");
  const dot = (...cells: Cell[]) => ({ kind: "dot", cells }) as const;
  const cage = (...cells: Cell[]) => ({ kind: "cage", cells, sum: 12 }) as const;

  it.each<[Twist, Cell, string]>([
    [{ mode: "diagonal" }, 0, "on a diagonal"],
    [{ mode: "diagonal" }, 40, "on both diagonals"],
    [{ mode: "diagonal" }, 1, ""],
    [{ mode: "windows" }, 10, "in the top-left window"],
    [{ mode: "windows" }, 0, ""],
    [{ mode: "jigsaw", regions }, 80, "in the bottom-right box"],
    [{ mode: "knight" }, 40, ""],
    [{ mode: "even", clues: [{ kind: "even", cells: [40] }] }, 40, "shaded, even"],
    [{ mode: "even", clues: [{ kind: "even", cells: [40] }] }, 41, ""],
    [{ mode: "thermo", clues: [{ kind: "thermo", cells: [0, 10, 11] }] }, 10, "thermometer 1, step 2 of 3"],
    [{ mode: "dots", clues: [dot(40, 41)] }, 40, "dot to the right"],
    [{ mode: "dots", clues: [dot(31, 40), dot(39, 40), dot(40, 49)] }, 40, "dots above, to the left and below"],
    [{ mode: "cages", clues: [cage(0, 1, 9), cage(2, 3)] }, 9, "cage 1 with 3 cells adding up to 12"],
    [{ mode: "cages", clues: [cage(0, 1, 9), cage(2, 3)] }, 2, "cage 2 with 2 cells adding up to 12"],
  ])("%o at cell %i: %s", (twist, cell, expected) => {
    expect(describeMark(cell, twist)).toBe(expected);
  });
});

describe("the outline of a cage", () => {
  const cages = [1, 2, 3].flatMap((seed) => generateTwist("cages", "easy", randomFrom(seed)).clues!);

  it("goes once around all of its cells, a little inside them", () => {
    for (const { cells, sum } of cages.map((clue) => ({ sum: 0, ...clue }))) {
      const markup = renderToStaticMarkup(createElement(Cage, { cells, sum }));
      const points = /points="([^"]+)"/.exec(markup)![1].split(" ").map((point) => point.split(",").map(Number));
      const [first, last] = [points[0], points[points.length - 1]];
      // The outline leaves out the corner with the sum. This closes it.
      const outline = [[last[0], first[1]], ...points];
      const area = outline.reduce((total, [x, y], i) => {
        const [nextX, nextY] = outline[(i + 1) % outline.length];
        return total + (x * nextY - nextX * y) / 2;
      }, 0);
      const sides = cells.reduce((count, cell) => count + 4 - cells.filter((other) => isBeside(cell, other)).length, 0);
      const inset = last[0] - columnOf(Math.min(...cells));
      expect(inset).toBeGreaterThan(0);
      expect(area).toBeCloseTo(cells.length - inset * sides + 4 * inset * inset, 9);
    }
  });
});
