import type { Cell } from "../../engine/grid";
import { sumCell } from "../../engine/modes/clues";
import type { Clue } from "../../engine/modes/clues";
import { DIAGONALS, WINDOWS, WINDOWS_RULES } from "../../engine/modes/layouts";
import type { Twist } from "../../engine/modes/rulesFor";
import { CLASSIC } from "../../engine/rules";
import { listOf } from "../../engine/techniques/words";
import { say } from "../../language";

/** What the marks on the board mean for one cell, for screen readers. Empty when it has none. */
export function describeMark(cell: Cell, { mode, clues = [], regions }: Twist): string {
  switch (mode) {
    case "diagonal":
      return say(["", "on a diagonal", "on both diagonals"], ["", "auf einer Diagonale", "auf beiden Diagonalen"])[DIAGONALS.filter((cells) => cells.includes(cell)).length];
    case "windows": {
      const index = WINDOWS.findIndex((cells) => cells.includes(cell));
      return index < 0 ? "" : WINDOWS_RULES.inHouse(27 + index);
    }
    case "jigsaw":
      return regions ? CLASSIC.inHouse(18 + Number(regions[cell])) : "";
    default: {
      const here = clues.filter((clue) => clue.cells.includes(cell));
      const sides = here.filter(({ kind }) => kind === "dot").map(({ cells }) => sideOf(cell, cells));
      const dots = sides.length ? [`${say(sides.length > 1 ? "dots" : "dot", sides.length > 1 ? "Punkte" : "Punkt")} ${listOf(sides)}`] : [];
      return [...here.map((clue) => describeClue(cell, clue, clues.indexOf(clue) + 1)).filter(Boolean), ...dots].join(", ");
    }
  }
}

/** The number tells clues apart that would sound alike without it. */
function describeClue(cell: Cell, clue: Clue, number: number): string {
  const { cells } = clue;
  switch (clue.kind) {
    case "even": return say("shaded, even", "schattiert, gerade");
    case "thermo": return say(
      `thermometer ${number}, step ${cells.indexOf(cell) + 1} of ${cells.length}`,
      `Thermometer ${number}, Stufe ${cells.indexOf(cell) + 1} von ${cells.length}`,
    );
    case "cage": return say(
      `cage ${number} with ${cells.length} cells adding up to ${clue.sum}`,
      `Käfig ${number} mit ${cells.length} Feldern und der Summe ${clue.sum}`,
    );
    case "dot": return "";
  }
}

/** Where the other cell of a dot is. */
function sideOf(cell: Cell, [a, b]: readonly Cell[]): string {
  const other = a === cell ? b : a;
  if (Math.abs(other - cell) === 1) return say(
    other > cell ? "to the right" : "to the left",
    other > cell ? "rechts" : "links",
  );
  return say(other > cell ? "below" : "above", other > cell ? "unten" : "oben");
}

/** True for the cell that has the sum of its cage in the corner. */
export const holdsSum = (cell: Cell, { clues = [] }: Twist) =>
  clues.some((clue) => clue.kind === "cage" && cell === sumCell(clue.cells));
