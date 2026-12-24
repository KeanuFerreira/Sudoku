import type { CellDigit } from "../engine/board";
import { cellAt, columnOf, digitsIn, has, rowOf, sizeOf } from "../engine/grid";
import type { Cell, Digit } from "../engine/grid";
import { canGo, counterTo } from "../engine/learn/exercise";
import type { Exercise } from "../engine/learn/exercise";
import { digitsOf } from "../engine/learn/explain/stage";
import type { Objection, Search, Stage } from "../engine/learn/explain/stage";
import { includes, worksWith } from "../engine/learn/ways";
import type { Way } from "../engine/learn/ways";

/** What the app says to the last touch. */
export type Verdict =
  /** Everything is crossed out. `isShown` when the app did it. */
  | { kind: "done"; isShown: boolean }
  | { kind: "right"; left: number }
  /** The note stays, as the pattern doesn't rule it out. */
  | { kind: "wrong"; note: CellDigit }
  /** A part of the pattern that the player was asked to find, and how many more there are. */
  | { kind: "found"; left: number }
  | { kind: "not-it"; objection: Objection };

/**
 * One exercise on screen. "led" goes from stage to stage of the explanation, up to the player's turn, and lets the player
 * search for the pattern on the way. "alone" starts with the bare board, and the stages are tips. "review" shows the stages
 * once more after the answer.
 *
 * To cross a note out, take its digit in hand and tap its cell. Each one is judged at once, so only right ones are ever
 * crossed out. Looking is always safe: a digit lights up its notes, and a cell without a digit in hand shows what it sees.
 */
export interface Study {
  readonly exercise: Exercise;
  readonly mode: "led" | "alone" | "review";
  /** Whether the player may know the name of the technique. */
  readonly isNamed: boolean;
  /** 0 for the bare board, then the stages of the explanation, then one more for the player's turn. */
  readonly stage: number;
  /** Which case of the stage is on the board. */
  readonly case: number;
  /** Which targets of the search on this stage are found, in that order. */
  readonly found: readonly number[];
  /** The digit in hand. */
  readonly held: Digit | null;
  /** The cell that shows what it sees. The keyboard also needs it to tap. */
  readonly selected: Cell | null;
  readonly crossed: readonly CellDigit[];
  /** How many right answers it took to cross those out. */
  readonly answers: number;
  readonly verdict: Verdict | null;
  /** The way in which a note from a wrong answer stays possible, while the player looks at it. */
  readonly counter: Way | null;
  /** The wrong answers. A second tap on the same note is no second mistake. */
  readonly refused: readonly CellDigit[];
  /** Whether the player has asked for a tip, for the answer, or why a note stays. Each of them shows the pattern. */
  readonly hadTip: boolean;
}

export type Direction = "up" | "down" | "left" | "right";
export type StudyAction =
  /** To the next stage, which is a tip for a player who goes alone, and back to the one before. */
  | { type: "next" | "back" }
  | { type: "choose-case"; index: number }
  | { type: "tap"; cell: Cell }
  | { type: "press"; digit: Digit }
  /** From the cell with the keyboard focus, or else the selected one. */
  | { type: "move"; direction: Direction; from?: Cell }
  | { type: "let-go" }
  /** Asks why a note stays, and goes back to the board. */
  | { type: "ask-why" | "resume" }
  /** Gives the answer away. */
  | { type: "show" }
  | { type: "review" };

/** So many right answers show that the player has understood. The rest then crosses itself out. */
const ENOUGH = 3;
/** The same for a search. No pattern of four parts is shown before it is complete. */
const ENOUGH_FOUND = 4;

export function newStudy(exercise: Exercise, { mode = "alone", isNamed = true }: Partial<Pick<Study, "mode" | "isNamed">> = {}): Study {
  const study: Study = {
    exercise, mode, isNamed,
    stage: 0, case: 0, found: [], held: null, selected: null, crossed: [], answers: 0, verdict: null, counter: null, refused: [], hadTip: false,
  };
  return mode === "led" ? openStage(study, 1) : study;
}

export const isDone = ({ verdict }: Study) => verdict?.kind === "done";
/** Whether the explanation has come to where the pattern is. */
export const isPatternShown = ({ exercise: { explanation: { stages } }, stage }: Study) => stage > stages.findIndex(({ beat }) => beat === "pattern");
/** Whether the player has the answer, and is at most looking at the reasons for it. */
export const isOver = (study: Study) => isDone(study) || study.mode === "review";
/** Whether the player has found it alone. One slip doesn't matter. */
export const isOwnFind = (study: Study) => isDone(study) && study.mode === "alone" && !study.hadTip && study.refused.length < 2;
/** Whether all of the explanation is open and only the answer is left. */
export const isTurn = ({ exercise, stage }: Study) => stage > exercise.explanation.stages.length;

/** The part of the explanation that is on the board. */
export function stageOf(study: Study): Stage | null {
  const { stages, turn, result } = study.exercise.explanation;
  if (isDone(study)) return result;
  return isTurn(study) ? turn : stages[study.stage - 1] ?? null;
}

/** What the player is asked to find now. */
export const searchOf = (study: Study): Search | null => (study.mode === "led" && !isDone(study) ? stageOf(study)?.search ?? null : null);

/**
 * What the board takes from the player now. "digits": everything a game does. "cells": taps on cells, as the cases that
 * are on the board show which notes are meant. "search": taps on the parts of the pattern.
 */
export function inputOf(study: Study): "digits" | "cells" | "search" | null {
  const { mode, counter, exercise: { explanation: { turn } } } = study;
  if (searchOf(study)) return "search";
  if (isOver(study) || counter || (mode === "led" && !isTurn(study))) return null;
  const cases = stageOf(study)?.cases ?? [];
  if (!cases.length) return "digits";
  return cases === turn.cases ? "cells" : null;
}

/** Whether there is nothing left to explain before the answer. */
export const isLastStage = (study: Study) =>
  study.mode === "review" ? study.stage === study.exercise.explanation.stages.length : isTurn(study) || inputOf(study) === "cells";

export function reduceStudy(study: Study, action: StudyAction): Study {
  switch (action.type) {
    case "next":
      return isDone(study) || isLastStage(study) ? study : openNext(study);
    case "back":
      return isDone(study) || study.stage <= 1 ? study : openStage(study, study.stage - 1);
    case "choose-case":
      return { ...study, case: action.index, verdict: null };
    case "resume":
      return { ...study, counter: null, verdict: null };
    case "review":
      return isDone(study) ? openStage({ ...study, mode: "review" }, study.exercise.explanation.stages.length) : study;
  }
  const input = inputOf(study);
  if (!input) return study;
  const idle: Study = { ...study, verdict: null };
  switch (action.type) {
    case "tap":
      return input === "search" ? look(idle, action.cell) : input === "cells" ? tapCase(idle, action.cell) : tap(idle, action.cell);
    case "press":
      return input === "digits" ? hold(idle, action.digit) : study;
    case "move": {
      const from = action.from ?? study.selected;
      return { ...idle, selected: from === null ? 40 : neighbor(from, action.direction) };
    }
    case "let-go":
      return { ...idle, held: null, selected: null };
    case "ask-why":
      return input === "digits" && study.verdict?.kind === "wrong"
        ? { ...study, counter: counterTo(study.exercise, study.verdict.note), hadTip: true }
        : study;
    case "show":
      return finish({ ...study, hadTip: true }, true);
  }
}

/** In a mix, the first tip only gives the name. */
function openNext(study: Study): Study {
  const tipped: Study = study.mode === "alone" ? { ...study, hadTip: true } : study;
  return study.isNamed ? openStage(tipped, study.stage + 1) : { ...tipped, isNamed: true, verdict: null };
}

function openStage(study: Study, stage: number): Study {
  const next: Study = { ...study, stage, case: 0, found: [], verdict: null, counter: null };
  if (inputOf(next) !== "digits") return { ...next, held: null, selected: null };
  // The digit that the text speaks of comes to hand, ready to cross out. One that has to stay only shows its notes.
  const answer = digitsOf(next.exercise.answer);
  const focus = stageOf(next)?.focus ?? null;
  const digit = focus && has(answer, focus) ? focus : isTurn(next) && sizeOf(answer) === 1 ? digitsIn(answer)[0] : null;
  return { ...next, held: digit, selected: null };
}

/** Checks whether a cell is a part of what the player is looking for. With the last part, the next stage opens. */
function look(study: Study, cell: Cell): Study {
  const { found, exercise: { board } } = study;
  const { targets, objection: objectionTo } = searchOf(study)!;
  if (targets[0].length === 1 && board.values[cell] !== 0) return study;
  const index = targets.findIndex((cells, i) => !found.includes(i) && cells.includes(cell));
  const isKnown = index < 0 && found.some((i) => targets[i].includes(cell));
  const objection = isKnown ? null : objectionTo(cell, found);
  if (objection) return { ...study, verdict: { kind: "not-it", objection } };
  const next: Study = isKnown ? study : { ...study, found: [...found, index] };
  const left = targets.length - next.found.length;
  if (left && next.found.length < ENOUGH_FOUND) return { ...next, verdict: { kind: "found", left } };
  return { ...openStage(next, study.stage + 1), verdict: { kind: "found", left: 0 } };
}

function tap(study: Study, cell: Cell): Study {
  const { held, selected, exercise: { board } } = study;
  // A digit on the board works like its key.
  if (board.values[cell]) return hold(study, board.values[cell]);
  const isSame = selected === cell;
  if (held === null) return { ...study, selected: isSame ? null : cell };
  return judge({ ...study, selected: isSame ? cell : null }, { cell, digit: held });
}

/** Takes a digit in hand, or lets go of it. One that is noted nowhere has nothing to cross out. */
function hold(study: Study, digit: Digit): Study {
  if (!study.exercise.board.candidates.some((notes) => has(notes, digit))) return study;
  return { ...study, held: study.held === digit ? null : digit };
}

/** With cases on the board, a tap on a cell means every note in it that is out. */
function tapCase(study: Study, cell: Cell): Study {
  const { exercise } = study;
  const digits = exercise.board.candidates[cell] & digitsOf(exercise.answer);
  const notes = digitsIn(digits).map((digit) => ({ cell, digit }));
  const found = notes.filter((note) => canGo(exercise, note));
  if (found.length) return crossOut(study, found);
  return notes.length ? refuse(study, notes[0]) : study;
}

function judge(study: Study, note: CellDigit): Study {
  const { exercise } = study;
  if (!exercise.board.allows(note.cell, note.digit)) return study;
  return canGo(exercise, note) ? crossOut(study, [note]) : refuse(study, note);
}

function crossOut(study: Study, notes: readonly CellDigit[]): Study {
  const fresh = notes.filter((note) => !includes(study.crossed, note));
  // Many tap twice. What was right the first time still is, but counts once.
  const next: Study = { ...study, crossed: [...study.crossed, ...fresh], answers: study.answers + Number(fresh.length > 0) };
  const left = missing(next).length;
  return !left || next.answers >= ENOUGH ? finish(next, false) : { ...next, verdict: { kind: "right", left } };
}

/** With cases on the board, the best answer to a wrong note is a case in which it can stay. */
function refuse(study: Study, note: CellDigit): Study {
  const { board } = study.exercise;
  const refused = includes(study.refused, note) ? study.refused : [...study.refused, note];
  const next: Study = { ...study, refused, verdict: { kind: "wrong", note } };
  const cases = stageOf(study)?.cases ?? [];
  if (!cases.length || worksWith(cases[study.case].right, note, board)) return next;
  const counter = counterTo({ ways: cases.map(({ right }) => right), board }, note);
  return { ...next, case: cases.findIndex(({ right }) => right === counter) };
}

const finish = (study: Study, isShown: boolean): Study => ({
  ...study,
  crossed: [...study.crossed, ...missing(study)],
  held: null, selected: null, counter: null, isNamed: true, verdict: { kind: "done", isShown },
});

const missing = ({ exercise, crossed }: Study) => exercise.answer.filter((note) => !includes(crossed, note));

function neighbor(cell: Cell, direction: Direction): Cell {
  const [row, column] = [rowOf(cell), columnOf(cell)];
  switch (direction) {
    case "up": return cellAt(Math.max(0, row - 1), column);
    case "down": return cellAt(Math.min(8, row + 1), column);
    case "left": return cellAt(row, Math.max(0, column - 1));
    case "right": return cellAt(row, Math.min(8, column + 1));
  }
}
