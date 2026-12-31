import type { Board, CellDigit, Step } from "../../board";
import { CELLS, digitsIn, maskOf, sizeOf } from "../../grid";
import type { Cell, Digit, House, Mask } from "../../grid";
import { allOf, capitalize, listOf } from "../../techniques/words";
import type { Size } from "../../techniques/words";
import { includes } from "../ways";
import type { Way } from "../ways";
import { say } from "../../../language";

/** Two notes with something to say about each other. */
export interface Line {
  from: CellDigit;
  to: CellDigit;
  /** `one`: exactly one of the two is right. `not-both`: they see each other, so at most one is. */
  kind: "one" | "not-both";
}

/** Something to suppose, to see what it leads to. */
export interface Case {
  name: string;
  text: string;
  /** The digits that are right then. */
  right: Way;
  /** Whether each of them follows from the one before. */
  isChain: boolean;
}

/** A part of the pattern to find on the board, before the next stage shows it. */
export interface Search {
  /** The question. It can change with how much is found. */
  ask: (found: number) => string;
  /** What to tap, each a cell or a whole row, column or box. Nothing else on the board fits the question. */
  targets: readonly (readonly Cell[])[];
  /** Why a cell is no answer, or null when it is one. */
  objection: (cell: Cell, found: readonly number[]) => Objection | null;
}

export interface Objection {
  text: string;
  /** The cells it is about. */
  cells: readonly Cell[];
}

/** One part of an explanation: a sentence or two, and what the board shows with them. */
export interface Stage extends Pick<Step, "key" | "other" | "houses" | "area" | "eliminations"> {
  /** What this part is about: where to look, what to look for, why it works, what to do now, and what follows. */
  beat: "look" | "pattern" | "why" | "turn" | "result";
  /** Empty when there are cases to try, as each of those has its own. */
  text: string;
  /** The digit to follow. All of its notes light up. */
  focus: Digit | null;
  /** More digits whose notes matter, wherever they are. */
  digits: Mask;
  lines: Line[];
  cases: Case[];
  search: Search | null;
}

export type Explainer = (step: Step, board: Board) => {
  stages: Stage[];
  /** What to cross out, for when that can't be found by comparing cases. */
  task?: string;
  result: Stage;
};

export const stage = (beat: Stage["beat"], text: string, shown: Partial<Stage> = {}): Stage => ({
  beat, text, focus: null, digits: 0, lines: [], cases: [], search: null, key: [], other: [], houses: [], area: [], eliminations: [], ...shown,
});

/** Why the pattern works, shown by trying cases. */
export const why = (cases: Case[], shown: Partial<Stage>) => stage("why", "", { ...shown, cases });

export const line = (kind: Line["kind"], a: CellDigit, b: CellDigit): Line => ({ kind, from: a, to: b });
/** Joins each note that goes to the ones that rule it out. */
export const sightLines = (step: Step, causes: readonly CellDigit[]) =>
  step.eliminations.flatMap((gone) => causes.map((cause) => line("not-both", gone, cause)));

/** A question with all of its answers open from the start. */
export const searchFor = (
  question: string, targets: readonly (readonly Cell[])[], objection: (cell: Cell) => Objection,
): Search => ({
  ask: () => question,
  targets,
  objection: (cell) => (targets.some((cells) => cells.includes(cell)) ? null : objection(cell)),
});

/** The same for single cells. What there is to say about any other cell is about that cell alone. */
export const searchCells = (question: string, cells: readonly Cell[], objection: (cell: Cell) => string) =>
  searchFor(question, cells.map((cell) => [cell]), (cell) => ({ text: objection(cell), cells: [cell] }));

/** The end of every pattern in which one of two green notes has to be right. Often both are. */
export const oneGreenIsRight = (step: Step, shown: Partial<Stage>) => {
  const { digit } = step.other[0];
  return stage("result", say(
    `At least one of the green ${digit}s is right, so a cell that sees both can't be ${digit}.`,
    `Mindestens eine der grünen ${digit}en stimmt, also kann ein Feld, das beide sieht, nicht ${digit} sein.`,
  ), {
    ...shown, focus: digit, other: step.other, eliminations: step.eliminations, lines: sightLines(step, step.other),
  });
};

/** What to call the cases when there are two. */
export const TWO_WAYS = say(["One way", "The other way"], ["Der eine Fall", "Der andere"]);
/** The ways side by side, starting with two that have as little as possible in common. */
export function inTurn([first, ...rest]: readonly Way[], text: string): Case[] {
  const shared = (way: Way) => way.filter((note) => includes(first, note)).length;
  const ways = [first, ...rest.sort((a, b) => shared(a) - shared(b))];
  const names = ways.length === 2 ? TWO_WAYS : ways.map((_, i) => `${say("Way", "Fall")} ${i + 1}`);
  return ways.map((right, i) => ({ name: names[i], text, right, isChain: false }));
}

export const cellsIn = (notes: readonly CellDigit[]) => [...new Set(notes.map(({ cell }) => cell))];
export const digitsOf = (notes: readonly CellDigit[]) => maskOf(notes.map(({ digit }) => digit));
export const cellsWithNotes = (board: Board, ...sizes: number[]) => CELLS.filter((cell) => sizes.includes(sizeOf(board.candidates[cell])));

/** How to go through a board for a technique that is about one digit. */
export const ONE_DIGIT = say(
  "Follow one digit at a time, starting with one that is missing often.",
  "Verfolge eine Ziffer nach der anderen, zuerst eine, die oft fehlt.",
);

// Words. Counts are always written out, so that no one takes them for a digit of the puzzle.

const NUMBERS = say(
  ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen"],
  ["keine", "ein", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn"],
);
export const word = (count: number) => NUMBERS[count] ?? String(count);
export const all = (count: number) => allOf(count as Size);
/** "The 2 and the 7", "The 1, the 5 and the 8" */
export const theDigits = (digits: Mask) => capitalize(listOf(digitsIn(digits).map((digit) => `${say("the", "die")} ${digit}`)));
/** To tell them apart. The words for the player are put together where they are needed. */
export const kindOf = (house: House) => (["row", "column", "box"] as const)[Math.floor(house / 9)];

/** "in derselben Zeile", "im selben Block" */
export const inSameGerman = (house: House) => ({ row: "in derselben Zeile", column: "in derselben Spalte", box: "im selben Block" })[kindOf(house)];

/** Why a row, column or box is no answer when the digit is on the board there, or has too many places. */
export function placesIn(board: Board, digit: Digit, house: House, most: number): Objection | null {
  const name = capitalize(board.houseName(house));
  const places = board.cellsFor(digit, house).length;
  if (places && places <= most) return null;
  const text = places
    ? say(`${name} has ${word(places)} places for the ${digit}.`, `${name} hat ${word(places)} Plätze für die ${digit}.`)
    : say(`${name} has its ${digit} already.`, `${name} hat schon eine ${digit}.`);
  return { text, cells: board.houses[house] };
}
