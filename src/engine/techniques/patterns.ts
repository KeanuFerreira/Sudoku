import { makeStep } from "../board";
import type { Board, CellDigit, Finder, Step } from "../board";
import type { Technique } from "../difficulty";
import { bit, columnHouse, DIGITS, rowHouse } from "../grid";
import type { Cell, Digit, House } from "../grid";
import { listOf } from "./words";
import { say } from "../../language";

/** The two cells left for a digit in a house, or null when there are more or fewer. */
export function twoSpots(board: Board, digit: Digit, house: House): [Cell, Cell] | null {
  const mask = bit(digit);
  let first = -1;
  let second = -1;
  for (const cell of board.houses[house]) {
    if (!(board.candidates[cell] & mask)) continue;
    if (second >= 0) return null;
    if (first < 0) first = cell;
    else second = cell;
  }
  return second < 0 ? null : [first, second];
}

/** Every candidate of the digit that sees all the given cells. */
export function notesSeeing(board: Board, digit: Digit, cells: readonly Cell[]): CellDigit[] {
  const found: CellDigit[] = [];
  for (const cell of board.peers[cells[0]]) {
    if (board.allows(cell, digit) && cells.every((other) => board.sees(cell, other))) found.push({ cell, digit });
  }
  return found;
}

export const notesOf = (digit: Digit, cells: readonly Cell[]): CellDigit[] => cells.map((cell) => ({ cell, digit }));

const ROWS_AND_COLUMNS: readonly House[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

type Pair = readonly [Cell, Cell];
/** The house that joins the near ends of two pairs, or null when the pattern does not fit. */
type JointFinder = (near: Pair, far: Pair, board: Board) => House | null;

export const skyscraper: Finder = (board) => {
  for (const digit of DIGITS) {
    const spots = ROWS_AND_COLUMNS.map((house) => twoSpots(board, digit, house));
    for (let first = 0; first < 18; first++) {
      const [lastParallel, joint] = first < 9 ? [8, sharedColumn] : [17, sharedRow];
      for (let second = first + 1; spots[first] && second <= lastParallel; second++) {
        const step = joinedPairs(board, "skyscraper", digit, spots, [first, second], joint);
        if (step) return step;
      }
    }
  }
  return null;
};

export const twoStringKite: Finder = (board) => {
  for (const digit of DIGITS) {
    const spots = ROWS_AND_COLUMNS.map((house) => twoSpots(board, digit, house));
    for (let row = 0; row < 9; row++) {
      for (let column = 9; spots[row] && column < 18; column++) {
        const step = joinedPairs(board, "two-string-kite", digit, spots, [row, column], sharedBox);
        if (step) return step;
      }
    }
  }
  return null;
};

// When the far ends line up as well, the pattern is an X-Wing.
const sharedLine = (houseOf: (cell: Cell) => House): JointFinder => (near, far) =>
  houseOf(near[0]) === houseOf(near[1]) && houseOf(far[0]) !== houseOf(far[1]) ? houseOf(near[0]) : null;
const sharedColumn = sharedLine(columnHouse);
const sharedRow = sharedLine(rowHouse);

const sharedBox: JointFinder = (near, far, board) => {
  const box = board.boxOf(near[0]);
  const isJoined = near[0] !== near[1] && board.boxOf(near[1]) === box;
  return isJoined && far.every((cell) => board.boxOf(cell) !== box) ? box : null;
};

/** Two houses with two spots each. The near ends can't both hold the digit, so one of the far ends does. */
function joinedPairs(
  board: Board, technique: Technique, digit: Digit, spots: readonly (Pair | null)[], houses: [House, House],
  jointOf: JointFinder,
): Step | null {
  const [one, two] = [spots[houses[0]], spots[houses[1]]];
  if (!one || !two) return null;
  for (const i of [0, 1]) {
    for (const j of [0, 1]) {
      const far: Pair = [one[1 - i], two[1 - j]];
      const near: Pair = [one[i], two[j]];
      const joint = jointOf(near, far, board);
      // A near end that sees the other far end only happens when one pair fits in a box: Claiming Digits.
      if (joint === null || board.sees(near[0], far[1]) || board.sees(near[1], far[0])) continue;
      const eliminations = notesSeeing(board, digit, far);
      if (!eliminations.length) continue;
      const [a, b] = houses.map(board.houseName);
      const [inA, inB] = houses.map(board.inHouse);
      return makeStep({
        technique,
        eliminations,
        key: notesOf(digit, near),
        other: notesOf(digit, far),
        houses,
        nudge: say(
          `Compare where ${digit} can go in ${a} and in ${b}.`,
          `Vergleiche, wo die ${digit} ${inA} und ${inB} hinpasst.`,
        ),
        explanation:
          say(
            `${digit} has just two spots in ${a} and two in ${b}. The yellow ${digit}s share ${board.houseName(joint)}, ` +
            `so they can't both be right, and at least one green ${digit} must be. ` +
            `Any cell that sees both green ${digit}s can't be ${digit}.`,
            `Die ${digit} hat ${inA} nur zwei Plätze und ${inB} auch. Die gelben ${digit}en liegen beide ${board.inHouse(joint)}, ` +
            `also stimmen nicht beide, und mindestens eine grüne ${digit} muss richtig sein. ` +
            `Ein Feld, das beide grünen ${digit}en sieht, kann keine ${digit} haben.`,
          ),
      });
    }
  }
  return null;
}

export const simpleColoring: Finder = (board) => {
  for (const digit of DIGITS) {
    for (const [yellow, green] of colorGroups(board, digit)) {
      const step =
        clashingColor(board, digit, yellow, green) ?? clashingColor(board, digit, green, yellow) ??
        seesBothColors(board, digit, yellow, green);
      if (step) return step;
    }
  }
  return null;
};

/**
 * Links the cells that are each other's only alternative for a digit, and splits every linked group in two:
 * either all cells of the first half hold the digit, or all cells of the second half do.
 */
function colorGroups(board: Board, digit: Digit): [Cell[], Cell[]][] {
  const links = new Map<Cell, Cell[]>();
  for (let house = 0; house < board.houses.length; house++) {
    const spots = twoSpots(board, digit, house);
    if (!spots) continue;
    for (const i of [0, 1]) links.set(spots[i], [...(links.get(spots[i]) ?? []), spots[1 - i]]);
  }
  const groups: [Cell[], Cell[]][] = [];
  const isYellow = new Map<Cell, boolean>();
  for (const start of links.keys()) {
    if (isYellow.has(start)) continue;
    isYellow.set(start, true);
    const group = [start];
    for (const cell of group) {
      for (const next of links.get(cell)!) {
        if (isYellow.has(next)) continue;
        isYellow.set(next, !isYellow.get(cell));
        group.push(next);
      }
    }
    // Smaller groups only repeat what Pointing and Claiming Digits already show.
    if (group.length >= 4) groups.push([group.filter((c) => isYellow.get(c)), group.filter((c) => !isYellow.get(c))]);
  }
  return groups;
}

const eitherColor = ({ rules }: Board, digit: Digit) =>
  say(
    `Each yellow ${digit} is linked to a green one by a ${listOf(rules.houseKinds, "or")} where ${digit} has just those two spots. ` +
    `So either every yellow ${digit} is right, or every green one is. `,
    `Jede gelbe ${digit} hängt mit einer grünen zusammen, weil die ${digit} dort in ${listOf(rules.houseKinds, "or")} nur diese zwei Plätze hat. ` +
    `Also stimmen entweder alle gelben ${digit}en oder alle grünen. `,
  );

function clashingColor(board: Board, digit: Digit, right: Cell[], wrong: Cell[]): Step | null {
  const house = board.houses.findIndex((cells) => cells.filter((cell) => wrong.includes(cell)).length > 1);
  if (house < 0) return null;
  return makeStep({
    technique: "simple-coloring",
    eliminations: notesOf(digit, wrong),
    key: notesOf(digit, right),
    other: notesOf(digit, wrong),
    houses: [house],
    nudge: coloringNudge(board, digit),
    explanation:
      say(
        `${eitherColor(board, digit)}Two green ones share ${board.houseName(house)}, which is impossible, so they are all wrong.`,
        `${eitherColor(board, digit)}Zwei grüne liegen beide ${board.inHouse(house)}. Das geht nicht, also sind alle grünen falsch.`,
      ),
  });
}

function seesBothColors(board: Board, digit: Digit, yellow: Cell[], green: Cell[]): Step | null {
  const mask = bit(digit);
  const eliminations: CellDigit[] = [];
  for (const [cell, notes] of board.candidates.entries()) {
    const isTrapped = notes & mask && yellow.some((c) => board.sees(c, cell)) && green.some((c) => board.sees(c, cell));
    if (isTrapped && !yellow.includes(cell) && !green.includes(cell)) eliminations.push({ cell, digit });
  }
  if (!eliminations.length) return null;
  return makeStep({
    technique: "simple-coloring",
    eliminations,
    key: notesOf(digit, yellow),
    other: notesOf(digit, green),
    nudge: coloringNudge(board, digit),
    explanation: say(
      `${eitherColor(board, digit)}A cell that sees both colors can't be ${digit} either way.`,
      `${eitherColor(board, digit)}Ein Feld, das beide Farben sieht, kann so oder so keine ${digit} haben.`,
    ),
  });
}

const coloringNudge = ({ rules }: Board, digit: Digit) =>
  say(
    `Find the ${listOf(rules.houseKinds.map(plural))} where ${digit} has just two spots, and see how they link up.`,
    `Finde die ${listOf(rules.houseKinds.map(plural))}, in denen die ${digit} nur zwei Plätze hat, und sieh dir an, wie sie zusammenhängen.`,
  );
const plural = (kind: string) => say(
  kind === "box" ? "boxes" : `${kind}s`,
  kind === "Block" ? "Blöcke" : kind === "Fenster" ? kind : `${kind}n`,
);
