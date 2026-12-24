import type { CellDigit } from "../../engine/board";
import { bit, CELLS, digitsIn, maskOf } from "../../engine/grid";
import type { Cell, Mask } from "../../engine/grid";
import type { Line, Stage } from "../../engine/learn/explain/stage";
import { isRuledOutBy } from "../../engine/learn/ways";
import type { Way } from "../../engine/learn/ways";
import { plainLook } from "../../game/session";
import type { CellLook } from "../../game/session";
import { inputOf, searchOf, stageOf } from "../../game/study";
import type { Study } from "../../game/study";

/** What the board of a lesson shows: the looks of its cells, and what is drawn on it. */
export interface Picture {
  looks: CellLook[];
  /** Whether notes fade that don't matter now. Those that do are the `focusNotes`, and the colored ones. */
  hasLens: boolean;
  /** Whether the notes that matter light up in blue, as they do in a game. */
  isLit: boolean;
  /** Digits that are taken to be right for now, circled in the color of their notes. */
  supposed: (CellDigit & { isGreen: boolean })[];
  /** Whether each of those follows from the one before. */
  isChain: boolean;
  lines: readonly Line[];
  /** Notes that can't be if those digits are right. */
  passing: readonly CellDigit[];
}

export function pictureOf(study: Study): Picture {
  const { counter, verdict, crossed, exercise: { board, answer } } = study;
  const stage = stageOf(study);
  const shown = stage?.cases[study.case];
  const picture: Picture = {
    looks: CELLS.map((cell) => plainLook(board.values[cell], board.values[cell] !== 0, board.candidates[cell])),
    hasLens: false, isLit: false, supposed: [], isChain: false, lines: [], passing: [],
  };
  const wrong = verdict?.kind === "wrong" ? verdict.note : null;
  // The proof that one note can stay is about that note only.
  if (counter && wrong) {
    picture.hasLens = picture.isLit = true;
    picture.looks[wrong.cell].focusNotes = bit(wrong.digit);
    suppose(picture, study, counter, bit(wrong.digit));
    return picture;
  }
  // The digits to look out for in a case. Where it writes over the notes that can go, there is nothing to look out for.
  const digits = shown && answer.some((note) => !isIn(shown.right, note.cell)) ? digitsOf(answer) : 0;
  if (stage) color(picture, study, stage, digits);
  if (searchOf(study)) reveal(picture, study);
  if (inputOf(study)) pick(picture, study);
  if (shown) suppose(picture, study, shown.right, digits, shown.isChain);
  for (const { cell, digit } of crossed) picture.looks[cell].tipRemoved |= bit(digit);
  if (wrong) picture.looks[wrong.cell].background = "blocker";
  if (verdict?.kind === "not-it") for (const cell of verdict.objection.cells) picture.looks[cell].background = "blocker";
  // A note has one color at a time.
  for (const look of picture.looks) look.focusNotes &= ~(look.tipKey | look.tipOther | look.tipRemoved);
  return picture;
}

/** The colors of a stage. */
function color(picture: Picture, { exercise: { board } }: Study, stage: Stage, digits: Mask) {
  const { looks } = picture;
  const { focus, key, other, houses, area, cases, lines, beat } = stage;
  const isShaded = (cell: Cell) => area.includes(cell) || houses.some((house) => board.houses[house].includes(cell));
  for (const { cell, digit } of key) looks[cell].tipKey |= bit(digit);
  for (const { cell, digit } of other) looks[cell].tipOther |= bit(digit);
  for (const [cell, look] of looks.entries()) {
    const isColored = (look.tipKey | look.tipOther) !== 0;
    if (isColored && !cases.length) look.background = "tip-pattern";
    else if (isColored || isShaded(cell)) look.background = "tip-area";
    else if (focus && beat === "look" && look.digit === focus) look.background = "same";
    look.focusNotes = look.notes & (focus ? bit(focus) : look.background === "plain" ? digits : ~0);
  }
  picture.hasLens = focus !== null || looks.some(({ background }) => background !== "plain");
  picture.isLit = focus !== null && beat === "look";
  picture.lines = cases.length ? [] : lines;
}

/** What the player has found, in the colors and with the lines that the next stage gives it. */
function reveal(picture: Picture, study: Study) {
  const { stage, found, exercise: { explanation: { stages } } } = study;
  const [{ key, other }, next] = [stages[stage - 1], stages[stage]];
  const cells = new Set(found.flatMap((i) => searchOf(study)!.targets[i]));
  for (const cell of cells) picture.looks[cell].background = "tip-area";
  for (const [part, notes] of [["tipKey", next.key], ["tipOther", next.other]] as const) {
    for (const { cell, digit } of notes.filter((note) => cells.has(note.cell))) {
      picture.looks[cell][part] |= bit(digit);
      picture.looks[cell].background = "tip-pattern";
    }
  }
  const isShown = ({ cell }: CellDigit) => cells.has(cell) || isIn([...key, ...other], cell);
  picture.lines = next.lines.filter(({ from, to }) => isShown(from) && isShown(to));
}

/** The digit in hand and the picked cell look as in a game. */
function pick(picture: Picture, { held, selected, exercise: { board } }: Study) {
  if (held) picture.isLit = true;
  for (const [cell, look] of picture.looks.entries()) {
    if (held) look.focusNotes = look.notes & bit(held);
    if (selected === cell) look.background = "selected";
    else if (held && look.digit === held) look.background = "same";
    else if (selected !== null && look.background === "plain" && board.sees(selected, cell)) look.background = "peer";
  }
}

/** Writes the digits of a case on the board, and finds the notes of the other digits that they rule out. */
function suppose(picture: Picture, { crossed, exercise: { board, explanation } }: Study, right: Way, digits: Mask, isChain = false) {
  picture.supposed = right.map((note) => ({ ...note, isGreen: includes(explanation.result.other, note) }));
  picture.isChain = isChain;
  picture.passing = CELLS.flatMap((cell) => digitsIn(board.candidates[cell] & digits).map((digit) => ({ cell, digit })))
    .filter((note) => !isIn(right, note.cell) && isRuledOutBy(right, note, board) && !includes(crossed, note));
  // They fade under their stroke. Otherwise a thin stroke would be hard to tell from none.
  for (const { cell, digit } of picture.passing) picture.looks[cell].focusNotes &= ~bit(digit);
  for (const { cell, digit } of right) Object.assign(picture.looks[cell], { digit, notes: 0 });
}

const isIn = (notes: readonly CellDigit[], cell: Cell) => notes.some((note) => note.cell === cell);
const digitsOf = (notes: readonly CellDigit[]) => maskOf(notes.map(({ digit }) => digit));
const includes = (notes: readonly CellDigit[], { cell, digit }: CellDigit) => notes.some((note) => note.cell === cell && note.digit === digit);
