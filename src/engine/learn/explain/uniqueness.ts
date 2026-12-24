import { ALL_DIGITS, CELLS, digitsIn } from "../../grid";
import type { Digit } from "../../grid";
import { candidatesIn } from "../../techniques/subsets";
import { capitalize, listDigits } from "../../techniques/words";
import { waysOf } from "../ways";
import type { Way } from "../ways";
import { cellsIn, digitsOf, inTurn, line, oneGreenIsRight, searchFor, stage, why } from "./stage";
import type { Explainer, Stage } from "./stage";

export const uniqueRectangle: Explainer = (step, board) => {
  const { key, other, houses, eliminations } = step;
  const pair = digitsOf(key);
  const [x, y] = digitsIn(pair);
  // The corners in reading order. The first and the last are opposite, so they would have the same digit.
  const open = cellsIn(other.length ? other : eliminations);
  const corners = [...new Set([...cellsIn(key), ...open])].sort((a, b) => a - b);
  const filled = (outer: Digit, inner: Digit): Way => corners.map((cell, i) => ({ cell, digit: i === 0 || i === 3 ? outer : inner }));
  /** What would happen if all four corners came down to the pair. */
  const twoSolutions = (condition: string, shown: Partial<Stage>) => {
    const text = `Say ${condition}. Then the ${x}s and ${y}s could trade places, and the puzzle would have two solutions.`;
    return why([
      { name: "One solution", text, right: filled(x, y), isChain: false },
      { name: "Another one", text, right: filled(y, x), isChain: false },
    ], shown);
  };
  const clue = other.length
    ? `Two cells with only ${x} and ${y} are corners of a rectangle in two boxes. The other two have both digits, too.`
    : `Three cells with only ${x} and ${y} are corners of a rectangle that lies in two boxes.`;
  const look = [
    stage("look", "Look for cells with the same two notes that are corners of a rectangle."),
    stage("look", clue, {
      area: CELLS.filter((cell) => board.candidates[cell] === pair),
      search: searchFor(
        `${clue} ${open.length > 1 ? "Tap them." : "Where is the fourth corner? Tap it."}`,
        open.map((cell) => [cell]),
        (cell) => ({
          text: (board.candidates[cell] & pair) === pair
            ? "That doesn't complete a rectangle in two boxes."
            : `This cell doesn't have both ${x} and ${y}.`,
          cells: [cell],
        }),
      ),
    }),
  ];
  const task = "A puzzle has only one solution. Cross out what would allow two.";

  if (!other.length) {
    const shown = { key, area: open };
    return {
      stages: [
        ...look,
        stage("pattern", "The yellow cells are three corners of a rectangle in two rows, two columns and two boxes. The fourth has other notes, too.", shown),
        twoSolutions(`the fourth corner is ${x} or ${y} too`, shown),
      ],
      task,
      result: stage("result", `The puzzle has only one solution, so the fourth corner can't be ${listDigits(digitsOf(eliminations), "or")}.`, {
        ...shown, eliminations,
      }),
    };
  }
  const { digit } = other[0];
  const shown = { key, other };
  if (!houses.length) {
    const reason = `The puzzle has only one solution, so at least one green ${digit} is right.`;
    return {
      stages: [
        ...look,
        stage("pattern", `Two cells have only ${x} and ${y}. The other two corners have one more note: ${digit}.`, shown),
        twoSolutions(`neither green ${digit} is right`, shown),
        why(inTurn(waysOf(step, board), reason), shown),
      ],
      result: oneGreenIsRight(step, shown),
    };
  }
  const loose = eliminations[0].digit;
  return {
    stages: [
      ...look,
      stage(
        "pattern",
        `${capitalize(board.inHouse(houses[0]))}, the ${digit} only fits in these two corners. So one of the green ${digit}s is right.`,
        { ...shown, houses, lines: [line("one", other[0], other[1])] },
      ),
      twoSolutions(`the other green cell is ${loose}`, shown),
    ],
    task,
    result: stage("result", `The puzzle has only one solution, so neither green cell can be ${loose}.`, { ...shown, eliminations }),
  };
};

export const bugPlusOne: Explainer = (step, board) => {
  const { placements: [placement], key: places, houses } = step;
  const { cell, digit } = placement;
  const three = candidatesIn(board, [cell], ALL_DIGITS);
  const clue = "Here every empty cell has two notes, except one.";
  return {
    stages: [
      stage("look", "Near the end of a puzzle, look at how many notes each empty cell has."),
      stage("look", clue, {
        search: searchFor(`${clue} Which one? Tap it.`, [[cell]], (other) => ({ text: "This cell has two notes.", cells: [other] })),
      }),
      stage("pattern", "This cell has three.", { key: three }),
      stage(
        "why",
        `${capitalize(board.inHouse(houses[0]))}, the ${digit} still has three places. Every other missing digit has two.`,
        { focus: digit, houses, key: places },
      ),
      stage(
        "why",
        `Without this ${digit}, every digit would have exactly two places wherever it is missing. A board like that never has just one solution.`,
        { key: [placement] },
      ),
    ],
    task: `This cell is ${digit}. Cross out its other two notes.`,
    result: stage("result", `The ${digit} goes here, and that crosses out the other two notes.`, {
      key: [placement],
      eliminations: three.filter((note) => note.digit !== digit),
    }),
  };
};
