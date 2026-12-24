import type { CellDigit } from "../../engine/board";
import { TECHNIQUES } from "../../engine/difficulty";
import { bit, cellName } from "../../engine/grid";
import type { Cell, Mask } from "../../engine/grid";
import type { Lesson } from "../../engine/learn/chapters";
import { listDigits } from "../../engine/techniques/words";
import { GOAL } from "../../game/learning";
import { inputOf, isTurn, searchOf, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import type { Picture } from "./picture";

/** "One X-Wing here rules something out." Most boards have others that don't, so there being one wouldn't be enough. */
function oneWorks(technique: Lesson) {
  const { name } = TECHNIQUES[technique];
  if (technique === "pointing" || technique === "claiming") return `${name} rule something out here.`;
  if (technique === "simple-coloring") return `${name} rules something out here.`;
  return `One ${name} here rules something out.`;
}

/** `mark` goes in front of the text, in marker. */
interface Saying {
  mark?: string;
  text: string;
}

/** What the lesson says right now. While the player searches, the question stays and the reply goes below it. */
export function sayingOf(study: Study): Saying & { reply?: Saying } {
  const { exercise: { technique, explanation, ways }, isNamed, verdict } = study;
  const stage = stageOf(study);
  const search = searchOf(study);
  if (search) {
    const text = search.ask(study.found.length);
    if (verdict?.kind === "not-it") return { text, reply: { text: verdict.objection.text } };
    if (verdict?.kind !== "found") return { text };
    // A new question already tells how it goes on.
    const isSame = study.found.length > 0 && text === search.ask(0);
    return isSame ? { text, reply: { mark: "Right", text: `${numberOf(verdict.left)} more.` } } : { mark: "Right", text };
  }
  switch (verdict?.kind) {
    case "found":
      return { mark: "Right", text: stage!.text };
    case "done":
      return { mark: verdict.isShown ? "Here it is" : "That's it", text: explanation.result.text };
    case "right":
      return { mark: "Right", text: more(verdict.left) };
    case "wrong":
      if (study.counter) return { text: `${ways.length > 1 ? "Say it goes this way." : "This is how it goes."} Then ${canStay(study.counter, verdict.note)}` };
      if (stage?.cases.length) return { text: `This way, ${canStay(stage.cases[study.case].right, verdict.note)}` };
      return { text: refusal(study, verdict.note) };
  }
  if (!stage) return { text: `${isNamed ? oneWorks(technique) : "Something you have learned works here."} What can you cross out?` };
  return isTurn(study) ? { mark: "Your turn", text: stage.text } : { text: stage.cases[study.case]?.text ?? stage.text };
}

const NUMBERS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"];
const numberOf = (count: number) => NUMBERS[count] ?? String(count);
const more = (left: number) => `${numberOf(left)} more to cross out.`;

const includes = (notes: readonly CellDigit[], { cell, digit }: CellDigit) => notes.some((note) => note.cell === cell && note.digit === digit);
const canStay = (right: readonly CellDigit[], note: CellDigit) => `this ${note.digit} is ${includes(right, note) ? "right" : "still possible"}.`;

function refusal({ exercise: { explanation: { stages }, ways }, isNamed }: Study, note: CellDigit) {
  const { digit } = note;
  if (!isNamed) return `The pattern you are looking for doesn't rule out this ${digit}.`;
  if (ways.every((way) => includes(way, note))) return `This ${digit} is the one that goes here.`;
  const isPart = stages.some(({ key, other }) => includes(key, note) || includes(other, note));
  return isPart ? `This ${digit} belongs to the pattern. It can still be right.` : `The pattern doesn't rule out this ${digit}.`;
}

/** How the next touch works, in a smaller line of its own. Tips need the room, and a right answer shows that it is clear. */
export function hintOf(study: Study): string | null {
  const { mode, stage, held, selected, crossed, exercise: { explanation: { stages, turn } } } = study;
  const input = inputOf(study);
  if (mode === "led" && stage === 1 && stages[1].focus) return "In a game, hold a digit to light up every note of it.";
  if (input === "cells") return mode === "led" ? null : `Tap what is crossed out ${turn.cases.length === 2 ? "both ways" : "all three ways"}.`;
  if (input !== "digits" || stage || crossed.length) return null;
  if (held !== null) return `Tap a cell to cross out its ${held}.`;
  if (selected !== null) return "These are the cells it sees. To cross out a note, press its digit first.";
  return "Press a digit, then tap a cell to cross it out.";
}

/** Where the colors are, and what is supposed to be right, for players who listen to the lesson. */
export function describePicture({ looks, supposed, isChain }: Picture) {
  const place = (digits: Mask, cell: Cell) => `${listDigits(digits)} in ${cellName(cell)}`;
  const colored = (part: "tipKey" | "tipOther") => looks.flatMap((look, cell) => (look[part] ? place(look[part], cell) : []));
  const parts = [
    ["Yellow", colored("tipKey").join("; ")],
    ["Green", colored("tipOther").join("; ")],
    ["Right in this case", supposed.map(({ cell, digit }) => place(bit(digit), cell)).join(isChain ? ", so " : "; ")],
  ];
  return parts.filter(([, places]) => places).map(([name, places]) => `${name}: ${places}.`).join(" ");
}

/** What a finished exercise means for learning the technique. */
export function progressText({ mode }: Study, found: number, isNews: boolean, isInMix: boolean) {
  if (isNews) return `That makes three without help.${isInMix ? " You will meet it again in mixed practice." : ""}`;
  if (found >= GOAL) return null;
  if (mode !== "led") return `${found} of ${GOAL} found without help.`;
  return found ? `Now find ${numberOf(GOAL - found).toLowerCase()} more on your own.` : "Now find three of them on your own.";
}
