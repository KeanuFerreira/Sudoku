import { ALL_DIGITS, CELLS, digitsIn } from "../../grid";
import type { Digit } from "../../grid";
import { candidatesIn } from "../../techniques/subsets";
import { capitalize, listDigits } from "../../techniques/words";
import { waysOf } from "../ways";
import type { Way } from "../ways";
import { cellsIn, digitsOf, inTurn, line, oneGreenIsRight, searchCells, stage, why } from "./stage";
import type { Explainer, Stage } from "./stage";
import { say } from "../../../language";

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
    const text = say(
      `Say ${condition}. Then the ${x}s and ${y}s could trade places, and the puzzle would have two solutions.`,
      `Angenommen, ${condition}. Dann könnten die ${x}en und ${y}en die Plätze tauschen, und das Rätsel hätte zwei Lösungen.`,
    );
    return why([
      { name: say("One solution", "Eine Lösung"), text, right: filled(x, y), isChain: false },
      { name: say("Another one", "Eine andere"), text, right: filled(y, x), isChain: false },
    ], shown);
  };
  const clue = say(
    other.length
    ? `Two cells with only ${x} and ${y} are corners of a rectangle in two boxes. The other two have both digits, too.`
    : `Three cells with only ${x} and ${y} are corners of a rectangle that lies in two boxes.`,
    other.length
    ? `Zwei Felder mit nur ${x} und ${y} sind Ecken eines Rechtecks in zwei Blöcken. Die anderen zwei haben auch beide Ziffern.`
    : `Drei Felder mit nur ${x} und ${y} sind Ecken eines Rechtecks, das in zwei Blöcken liegt.`,
  );
  const look = [
    stage("look", say(
      "Look for cells with the same two notes that are corners of a rectangle.",
      "Suche Felder mit denselben zwei Notizen, die Ecken eines Rechtecks sind.",
    )),
    stage("look", clue, {
      area: CELLS.filter((cell) => board.candidates[cell] === pair),
      digits: pair,
      search: searchCells(`${clue} ${open.length > 1
        ? say("Tap them.", "Tippe sie an.")
        : say("Where is the fourth corner? Tap it.", "Wo ist die vierte Ecke? Tippe sie an.")}`, open, (cell) =>
        (board.candidates[cell] & pair) === pair 
          ? say("That doesn't complete a rectangle in two boxes.", "Das ergibt kein Rechteck in zwei Blöcken.")
          : say(`This cell doesn't have both ${x} and ${y}.`, `Diesem Feld fehlt die ${x} oder die ${y}.`)),
    }),
  ];
  const task = say(
    "A puzzle has only one solution. Cross out what would allow two.",
    "Ein Rätsel hat nur eine Lösung. Streiche, was zwei zulassen würde.",
  );

  if (!other.length) {
    const shown = { key, area: open };
    return {
      stages: [
        ...look,
        stage("pattern", say(
          "The yellow cells are three corners of a rectangle in two rows, two columns and two boxes. The fourth has other notes, too.",
          "Die gelben Felder sind drei Ecken eines Rechtecks in zwei Zeilen, zwei Spalten und zwei Blöcken. Die vierte hat noch andere Notizen.",
        ), shown),
        twoSolutions(say(`the fourth corner is ${x} or ${y} too`, `auch die vierte Ecke ist ${x} oder ${y}`), shown),
      ],
      task,
      result: stage("result", say(
        `The puzzle has only one solution, so the fourth corner can't be ${listDigits(digitsOf(eliminations), "or")}.`,
        `Das Rätsel hat nur eine Lösung, also kann die vierte Ecke nicht ${listDigits(digitsOf(eliminations), "or")} sein.`,
      ), {
        ...shown, eliminations,
      }),
    };
  }
  const { digit } = other[0];
  const shown = { key, other };
  if (!houses.length) {
    const reason = say(
      `The puzzle has only one solution, so at least one green ${digit} is right.`,
      `Das Rätsel hat nur eine Lösung, also stimmt mindestens eine grüne ${digit}.`,
    );
    return {
      stages: [
        ...look,
        stage("pattern", say(
          `Two corners have only ${x} and ${y}. The other two have one more note: ${digit}.`,
          `Zwei Ecken haben nur ${x} und ${y}. Die anderen zwei haben eine Notiz mehr: ${digit}.`,
        ), shown),
        twoSolutions(say(`no corner is ${digit}`, `keine Ecke ist ${digit}`), shown),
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
        say(
          `${capitalize(board.inHouse(houses[0]))}, the ${digit} only fits in these two corners. So one of the green ${digit}s is right.`,
          `${capitalize(board.inHouse(houses[0]))} passt die ${digit} nur in diese zwei Ecken. Also stimmt eine der grünen ${digit}en.`,
        ),
        { focus: digit, houses, ...shown, lines: [line("one", other[0], other[1])] },
      ),
      twoSolutions(say(
        `the other corner ${board.inHouse(houses[0])} is ${loose}`,
        `die andere Ecke ${board.inHouse(houses[0])} ist ${loose}`,
      ), shown),
    ],
    task,
    result: stage("result", say(
      `The puzzle has only one solution, so neither green cell can be ${loose}.`,
      `Das Rätsel hat nur eine Lösung, also kann keines der grünen Felder ${loose} sein.`,
    ), { ...shown, eliminations }),
  };
};

export const bugPlusOne: Explainer = (step, board) => {
  const { placements: [placement], key: places, houses } = step;
  const { cell, digit } = placement;
  const three = candidatesIn(board, [cell], ALL_DIGITS);
  const clue = say(
    "Here every empty cell has two notes, except one.",
    "Hier hat jedes leere Feld zwei Notizen, bis auf eines.",
  );
  return {
    stages: [
      stage("look", say(
        "Near the end of a puzzle, look at how many notes each empty cell has.",
        "Achte gegen Ende eines Rätsels darauf, wie viele Notizen jedes leere Feld hat.",
      )),
      stage("look", clue, {
        search: searchCells(`${clue} ${say("Which one? Tap it.", "Welches? Tippe es an.")}`, [cell], () => say(
          "This cell has two notes.",
          "Dieses Feld hat zwei Notizen.",
        )),
      }),
      stage("pattern", say("This cell has three.", "Dieses Feld hat drei."), { key: three }),
      stage(
        "why",
        say(
          `${capitalize(board.inHouse(houses[0]))}, the ${digit} still has three places. Every other missing digit has two.`,
          `${capitalize(board.inHouse(houses[0]))} hat die ${digit} noch drei Plätze. Jede andere fehlende Ziffer hat zwei.`,
        ),
        { focus: digit, houses, key: places },
      ),
      stage(
        "why",
        say(
          `Without this ${digit}, every digit would have exactly two places wherever it is missing. A board like that never has just one solution.`,
          `Ohne diese ${digit} hätte jede Ziffer überall, wo sie fehlt, genau zwei Plätze. So ein Rätsel hat nie nur eine Lösung.`,
        ),
        { key: [placement] },
      ),
    ],
    task: say(
      `This cell is ${digit}. Cross out its other two notes.`,
      `Dieses Feld ist ${digit}. Streiche seine anderen zwei Notizen.`,
    ),
    result: stage("result", say(
      `The ${digit} goes here, and that crosses out the other two notes.`,
      `Die ${digit} gehört hierher, und damit sind die anderen zwei Notizen gestrichen.`,
    ), {
      key: [placement],
      eliminations: three.filter((note) => note.digit !== digit),
    }),
  };
};
