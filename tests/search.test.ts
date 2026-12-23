import { describe, expect, it } from "vitest";
import { formatGrid, parseGrid } from "../src/engine/grid";
import { findSolutions, hasUniqueSolution } from "../src/engine/search";
import { GIVENS, SOLUTION } from "./helpers";

describe("search", () => {
  it("solves a known puzzle and proves it unique", () => {
    expect(findSolutions(parseGrid(GIVENS)).map(formatGrid)).toEqual([SOLUTION]);
    expect(hasUniqueSolution(parseGrid(GIVENS))).toBe(true);
  });
  it("stops at the limit when there are many solutions", () => {
    expect(findSolutions(new Array(81).fill(0), 5)).toHaveLength(5);
  });
  it("finds nothing when the givens break the rules", () => {
    const broken = parseGrid(GIVENS);
    broken[2] = 5;
    expect(findSolutions(broken)).toEqual([]);
  });
});
