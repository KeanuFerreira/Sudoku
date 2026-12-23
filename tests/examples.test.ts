import { describe, expect, it } from "vitest";
import { TECHNIQUE_IDS } from "../src/engine/difficulty";
import { exampleFor } from "../src/engine/examples";
import { formatGrid, has } from "../src/engine/grid";
import { rulesFor } from "../src/engine/modes/rulesFor";
import { searchWithRules } from "../src/engine/modes/search";

describe.each(TECHNIQUE_IDS)("the example for %s", (technique) => {
  const { values, candidates, step, twist = {} } = exampleFor(technique);

  it("is a position with one solution, and its step agrees with it", () => {
    const [solution, ...others] = searchWithRules(values, rulesFor(twist)).solutions;
    expect(others).toEqual([]);
    expect(step.placements.filter(({ cell, digit }) => solution[cell] !== digit)).toEqual([]);
    expect(step.eliminations.filter(({ cell, digit }) => solution[cell] === digit)).toEqual([]);
  });
  it("shows the technique at work on notes that are on the board", () => {
    expect(step.technique).toBe(technique);
    expect(step.placements.length + step.eliminations.length).toBeGreaterThan(0);
    const mentioned = [...step.placements, ...step.eliminations, ...step.key, ...step.other];
    expect(mentioned.filter(({ cell, digit }) => !has(candidates[cell], digit))).toEqual([]);
  });
});

it("uses a different position for each technique", () => {
  const grids = TECHNIQUE_IDS.map((technique) => formatGrid(exampleFor(technique).values));
  expect(new Set(grids).size).toBe(TECHNIQUE_IDS.length);
});
