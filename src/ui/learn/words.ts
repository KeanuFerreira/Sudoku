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
import { foundText } from "./ProgressBoxes";
import { say } from "../../language";

/** "One X-Wing here rules something out." Most boards have others that don't, so there being one wouldn't be enough. */
function oneWorks(technique: Lesson) {
  const { name } = TECHNIQUES[technique];
  const inGerman = `„${name}“ schließt hier an einer Stelle etwas aus.`;
  if (technique === "pointing" || technique === "claiming") return say(`${name} rule something out here.`, inGerman);
  if (technique === "simple-coloring") return say(`${name} rules something out here.`, inGerman);
  return say(`One ${name} here rules something out.`, inGerman);
}

const RIGHT = say("Right", "Richtig");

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
    return isSame ? { text, reply: { mark: RIGHT, text: say(`${capitalize(word(verdict.left))} more.`, `Noch ${verdict.left === 1 ? "eins" : word(verdict.left)}.`) } } : { mark: RIGHT, text };
  }
  switch (verdict?.kind) {
    case "found":
      return { mark: RIGHT, text: stage!.text };
    case "done":
      return { mark: verdict.isShown ? say("Here it is", "Hier ist es") : say("That's it", "Genau"), text: explanation.result.text };
    case "right":
      return { mark: RIGHT, text: say(
        `${capitalize(word(verdict.left))} more to cross out.`,
        `Noch ${verdict.left === 1 ? "eine" : word(verdict.left)} zu streichen.`,
      ) };
    case "wrong":
      return { text: refusal(study, verdict.note) };
  }
  // A mix also says where to look, and a small phone has no room for more than that.
  if (!stage) return { text: isNamed
      ? `${oneWorks(technique)} ${say("What can you cross out?", "Was kannst du streichen?")}`
      : say("What can you cross out here?", "Was kannst du hier streichen?") };
  return isTurn(study) ? { mark: say("Your turn", "Du bist dran"), text: stage.text } : { text: stage.cases[study.case]?.text ?? stage.text };
}

/** Why a note stays. */
function refusal(study: Study, note: CellDigit) {
  const { counter, isNamed, exercise: { board, ways, explanation: { stages } } } = study;
  const it = say(`this ${note.digit}`, `diese ${note.digit}`);
  const way = counter ?? stageOf(study)?.cases[study.case]?.right;
  if (way) {
    // Something else may go wrong this way. Then the note isn't possible either, only it isn't the pattern that rules it out.
    const state = includes(way, note)
      ? say("right", "richtig")
      : worksWith(way, note, board) ? say("still possible", "noch möglich") : null;
    if (!counter) {
      return state
        ? say(`This way, ${it} is ${state}.`, `In diesem Fall ist ${it} ${state}.`)
        : say(`This way alone doesn't rule out ${it}.`, `Dieser Fall allein schließt ${it} nicht aus.`);
    }
    const start = say(
      ways.length > 1 ? "Say it goes this way." : "This is how it goes.",
      ways.length > 1 ? "Angenommen, es kommt so." : "So kommt es.",
    );
    return `${start} ${state
      ? say(`Then ${it} is ${state}.`, `Dann ist ${it} ${state}.`)
      : say(`That alone doesn't rule out ${it}.`, `Das allein schließt ${it} nicht aus.`)}`;
  }
  if (!isNamed) return say(
    `The pattern you are looking for doesn't rule out ${it}.`,
    `Das gesuchte Muster schließt ${it} nicht aus.`,
  );
  // The same words for every note, until the pattern is on the board. Any others would show where it is.
  const isPart = isPatternShown(study) && stages.some(({ key, other }) => includes(key, note) || includes(other, note));
  if (isPart && ways.every((way) => includes(way, note))) return say(
    `This ${note.digit} is the one that goes here.`,
    `Genau diese ${note.digit} gehört hierher.`,
  );
  return isPart
    ? say(
      `This ${note.digit} belongs to the pattern, which doesn't rule it out.`,
      `Diese ${note.digit} gehört zum Muster, und das schließt sie nicht aus.`,
    )
    : say(`The pattern doesn't rule out ${it}.`, `Das Muster schließt ${it} nicht aus.`);
}

/** What helps with the next touch, in a smaller line of its own. Tips need the room, and after the first answer it is clear. */
export function hintOf(study: Study, learned: Learned): string | null {
  const { mode, stage, held, selected, crossed, refused, exercise: { technique, index, explanation: { stages, turn } } } = study;
  const input = inputOf(study);
  if (mode === "led" && stage === 1) {
    if (index) return say(
      "It starts the same way, but this is another rule.",
      "Es beginnt genauso, ist aber eine andere Regel.",
    );
    if (stages[1].focus) return say(
      "In a game, hold a digit to light up every note of it.",
      "Halte im Spiel eine Ziffer, und alle ihre Notizen leuchten auf.",
    );
    if (TECHNIQUE_TEXTS[technique].limit) return say(
      "Only use it in classic sudoku, not in the other modes.",
      "Nutze es nur im klassischen Sudoku, nicht in den anderen Modi.",
    );
    return say(/\b(sees?|in sight)\b/, /\b(sieht|sehen|in Sicht)\b/).test(stages[0].text)
      ? say("A cell sees all the others in its row, column and box.", "Ein Feld sieht alle anderen in seiner Zeile, seiner Spalte und seinem Block.")
      : null;
  }
  if (mode === "led" && technique === "simple-coloring" && stageOf(study)?.beat === "pattern") return say(
    "In a game, you can mark them with Colors.",
    "Im Spiel kannst du sie mit Farben markieren.",
  );
  if (input === "cells") return mode === "led" ? null : say(
      `Tap what is crossed out ${turn.cases.length === 2 ? "both ways" : "all three ways"}.`,
      `Tippe an, was in ${turn.cases.length === 2 ? "beiden" : "allen drei"} Fällen gestrichen ist.`,
    );
  if (input !== "digits" || (stage && !isTurn(study)) || crossed.length || refused.length) return null;
  if (!study.isNamed) return routineFor(mixIn(learned));
  if (held !== null) return say(`Tap a cell to cross out its ${held}.`, `Tippe ein Feld an, um seine ${held} zu streichen.`);
  if (selected !== null) return say(
    "It sees these cells. Press a digit first.",
    "Es sieht diese Felder. Drück zuerst eine Ziffer.",
  );
  return say(
    "Press a digit, then tap a cell to cross it out.",
    "Drück eine Ziffer, dann ein Feld zum Streichen.",
  );
}

const WITH_ONE_DIGIT: readonly Lesson[] = ["pointing", "claiming", "x-wing", "skyscraper", "two-string-kite", "simple-coloring", "swordfish", "jellyfish"];
const WITH_TWO_NOTES: readonly Lesson[] = ["naked-pair", "xy-wing", "xyz-wing", "w-wing", "xy-chain", "unique-rectangle"];

/** Where to look when nothing says what works, which is the way through a game that is stuck. */
function routineFor(mix: readonly Lesson[]) {
  const [digits, cells] = [WITH_ONE_DIGIT, WITH_TWO_NOTES].map((kind) => mix.some((lesson) => kind.includes(lesson)));
  if (digits && cells) return say(
    "Start with the digits missing most, then the cells with two notes.",
    "Beginne mit den Ziffern, die am meisten fehlen, dann mit den Feldern mit zwei Notizen.",
  );
  return digits
    ? say("Start with the digits missing most.", "Beginne mit den Ziffern, die am meisten fehlen.")
    : cells ? say("Start with the cells that have two notes.", "Beginne mit den Feldern mit zwei Notizen.") : null;
}

/** What the board shows without words, for players who listen to the lesson. */
export function describePicture(study: Study, { looks, supposed, isChain, passing }: Picture) {
  const colored = (part: "tipKey" | "tipOther") => looks.flatMap((look, cell) => (look[part] ? `${listDigits(look[part])} in ${cellName(cell)}` : []));
  const listed = (notes: readonly CellDigit[]) => notes.map(({ cell, digit }) => `${digit} in ${cellName(cell)}`);
  // While a question is about cells that are shaded and nothing more.
  const asked = searchOf(study) && stageOf(study)!;
  const shaded = asked && !asked.key.length && !asked.other.length ? asked.area : [];
  const parts = [
    [say("Colored cells", "Gefärbte Felder"), shaded.map(cellName).join("; ")],
    [say("Yellow", "Gelb"), colored("tipKey").join("; ")],
    [say("Green", "Grün"), colored("tipOther").join("; ")],
    [say("Right in this case", "Richtig in diesem Fall"), listed(supposed).join(isChain ? say(", so ", ", also ") : "; ")],
    [say("Crossed out in this case", "Gestrichen in diesem Fall"), listed(passing).join("; ")],
  ];
  return parts.filter(([, places]) => places);
}

/** What a finished exercise means for learning the technique. */
export function progressText({ mode, hadTip, refused, exercise: { technique } }: Study, state: LearningState) {
  const { found } = progressIn(state, technique);
  const isMix = state.course === "mix";
  if (mode === "led") return say("Now find one on your own.", "Finde jetzt selbst eins.");
  if (state.isNews && isMix) return say(
    "Found without its name. That makes all three.",
    "Ohne den Namen gefunden. Damit sind es alle drei.",
  );
  if (found >= GOAL) return state.isNews ? say("That makes three without help.", "Damit sind es drei ohne Hilfe.") : null;
  if (!isMix && isReady(state, technique)) {
    if (!hasMix(state)) return say(
      "The third one comes in mixed practice. Learn one more technique, and it opens.",
      "Das dritte kommt in der gemischten Übung. Lern noch eine Technik, und sie öffnet sich.",
    );
    return say(
      `The third one waits in mixed practice${state.isNews ? ", where nothing tells you its name" : ""}.`,
      `Das dritte wartet in der gemischten Übung${state.isNews ? ", wo dir nichts den Namen verrät" : ""}.`,
    );
  }
  if (!hadTip && refused.length > 1) return say(
    `One wrong note is fine, but not two. Still ${found} of ${GOAL}.`,
    `Eine falsche Notiz ist in Ordnung, zwei nicht. Weiter ${found} von ${GOAL}.`,
  );
  return `${foundText(found)}.`;
}
