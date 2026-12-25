import { expect, test } from "vitest";
import { percent } from "../src/ui/home/percent";

test("a share of the cells is rounded down, but never by a whole percent too much", () => {
  for (let cells = 1; cells <= 81; cells++) {
    for (let filled = 0; filled <= cells; filled++) expect(percent(filled / cells)).toBe(`${Math.floor((100 * filled) / cells)}%`);
  }
});
