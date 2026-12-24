import type { CellDigit } from "../../engine/board";
import { TECHNIQUES } from "../../engine/difficulty";
import { cellName } from "../../engine/grid";
import type { Lesson } from "../../engine/learn/chapters";
import { word } from "../../engine/learn/explain/stage";
import { includes, worksWith } from "../../engine/learn/ways";
import { capitalize, listDigits } from "../../engine/techniques/words";
import { GOAL, hasMix, isReady, mixIn, progressIn } from "../../game/learning";
import type { Learned, LearningState } from "../../game/learning";
import { inputOf, isPatternShown, isTurn, searchOf, stageOf } from "../../game/study";
import type { Study } from "../../game/study";
import { TECHNIQUE_TEXTS } from "../guide/content";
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
  const { exercise: { technique, explanation }, isNamed, verdict } = study;
  const stage = stageOf(study);
  const search = searchOf(study);
  if (search) {
    const text = search.ask(study.found.length);
    if (verdict?.kind === "not-it") return { text, reply: { text: verdict.objection.text } };
    if (verdict?.kind !== "found") return { text };
    // A new question already tells how it goes on.
    const isSame = study.found.length > 0 && text === search.ask(0);
    return isSame ? { text, reply: { mark: "Right", text: `${capitalize(word(verdict.left))} more.` } } : { mark: "Right", text };
  }
  switch (verdict?.kind) {
    case "found":
      return { mark: "Right", text: stage!.text };
    case "done":
      return { mark: verdict.isShown ? "Here it is" : "That's it", text: explanation.result.text };
    case "right":
      return { mark: "Right", text: `${capitalize(word(verdict.left))} more to cross out.` };
    case "wrong":
      return { text: refusal(study, verdict.note) };
  }
  // A mix also says where to look, and a small phone has no room for more than that.
  if (!stage) return { text: isNamed ? `${oneWorks(technique)} What can you cross out?` : "What can you cross out here?" };
  return isTurn(study) ? { mark: "Your turn", text: stage.text } : { text: stage.cases[study.case]?.text ?? stage.text };
}

/** Why a note stays. */
function refusal(study: Study, note: CellDigit) {
  const { counter, isNamed, exercise: { board, ways, explanation: { stages } } } = study;
  const it = `this ${note.digit}`;
  const way = counter ?? stageOf(study)?.cases[study.case]?.right;
  if (way) {
    // Something else may go wrong this way. Then the note isn't possible either, only it isn't the pattern that rules it out.
    const state = includes(way, note) ? "right" : worksWith(way, note, board) ? "still possible" : null;
    if (!counter) return state ? `This way, ${it} is ${state}.` : `This way alone doesn't rule out ${it}.`;
    const start = ways.length > 1 ? "Say it goes this way." : "This is how it goes.";
    return `${start} ${state ? `Then ${it} is ${state}.` : `That alone doesn't rule out ${it}.`}`;
  }
  if (!isNamed) return `The pattern you are looking for doesn't rule out ${it}.`;
  // The same words for every note, until the pattern is on the board. Any others would show where it is.
  const isPart = isPatternShown(study) && stages.some(({ key, other }) => includes(key, note) || includes(other, note));
  if (isPart && ways.every((way) => includes(way, note))) return `This ${note.digit} is the one that goes here.`;
  return isPart ? `This ${note.digit} belongs to the pattern, which doesn't rule it out.` : `The pattern doesn't rule out ${it}.`;
}

/** What helps with the next touch, in a smaller line of its own. Tips need the room, and after the first answer it is clear. */
export function hintOf(study: Study, learned: Learned): string | null {
  const { mode, stage, held, selected, crossed, refused, exercise: { technique, explanation: { stages, turn } } } = study;
  const input = inputOf(study);
  if (mode === "led" && stage === 1) {
    if (progressIn(learned, technique).seen) return "It starts the same way, but this is another rule.";
    if (stages[1].focus) return "In a game, hold a digit to light up every note of it.";
    if (TECHNIQUE_TEXTS[technique].limit) return "Only use it in classic sudoku, not in the other modes.";
    return /\b(sees?|in sight)\b/.test(stages[0].text) ? "A cell sees all the others in its row, column and box." : null;
  }
  if (mode === "led" && technique === "simple-coloring" && stageOf(study)?.beat === "pattern") return "In a game, you can mark them with Colors.";
  if (input === "cells") return mode === "led" ? null : `Tap what is crossed out ${turn.cases.length === 2 ? "both ways" : "all three ways"}.`;
  if (input !== "digits" || stage || crossed.length || refused.length) return null;
  if (!study.isNamed) return routineFor(mixIn(learned));
  if (held !== null) return `Tap a cell to cross out its ${held}.`;
  if (selected !== null) return "It sees these cells. Press a digit first.";
  return "Press a digit, then tap a cell to cross it out.";
}

const WITH_ONE_DIGIT: readonly Lesson[] = ["pointing", "claiming", "x-wing", "skyscraper", "two-string-kite", "simple-coloring", "swordfish", "jellyfish"];
const WITH_TWO_NOTES: readonly Lesson[] = ["naked-pair", "xy-wing", "xyz-wing", "w-wing", "xy-chain", "unique-rectangle"];

/** Where to look when nothing says what works, which is the way through a game that is stuck. */
function routineFor(mix: readonly Lesson[]) {
  const [digits, cells] = [WITH_ONE_DIGIT, WITH_TWO_NOTES].map((kind) => mix.some((lesson) => kind.includes(lesson)));
  if (digits && cells) return "Start with the digits missing most, then the cells with two notes.";
  return digits ? "Start with the digits missing most." : cells ? "Start with the cells that have two notes." : null;
}

/** What the board shows without words, for players who listen to the lesson. */
export function describePicture(study: Study, { looks, supposed, isChain, passing }: Picture) {
  const colored = (part: "tipKey" | "tipOther") => looks.flatMap((look, cell) => (look[part] ? `${listDigits(look[part])} in ${cellName(cell)}` : []));
  const listed = (notes: readonly CellDigit[]) => notes.map(({ cell, digit }) => `${digit} in ${cellName(cell)}`);
  // While a question is about cells that are shaded and nothing more.
  const asked = searchOf(study) && stageOf(study)!;
  const shaded = asked && !asked.key.length && !asked.other.length ? asked.area : [];
  const parts = [
    ["Colored cells", shaded.map(cellName).join("; ")],
    ["Yellow", colored("tipKey").join("; ")],
    ["Green", colored("tipOther").join("; ")],
    ["Right in this case", listed(supposed).join(isChain ? ", so " : "; ")],
    ["Crossed out in this case", listed(passing).join("; ")],
  ];
  return parts.filter(([, places]) => places);
}

/** What a finished exercise means for learning the technique. */
export function progressText({ mode, hadTip, refused, exercise: { technique } }: Study, state: LearningState) {
  const { found } = progressIn(state, technique);
  const isMix = state.course === "mix";
  if (mode === "led") return "Now find one on your own.";
  if (state.isNews && isMix) return "Found without its name. That makes all three.";
  if (found >= GOAL) return state.isNews ? "That makes three without help." : null;
  if (!isMix && isReady(state, technique)) {
    if (!hasMix(state)) return "The third one comes in mixed practice. Learn one more technique, and it opens.";
    return `The third one waits in mixed practice${state.isNews ? ", where nothing tells you its name" : ""}.`;
  }
  if (!hadTip && refused.length > 1) return `One wrong note is fine, but not two. Still ${found} of ${GOAL}.`;
  return `${found} of ${GOAL} found without help.`;
}
