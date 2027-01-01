import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Step } from "../src/engine/board";
import { TECHNIQUE_IDS } from "../src/engine/difficulty";
import { CELLS } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import type { Explanation } from "../src/engine/learn/explain";
import { MODES, TWIST_MODES } from "../src/engine/modes/modes";
import type { TwistMode } from "../src/engine/modes/modes";
import { pickLanguage } from "../src/language";
import { randomFrom } from "./helpers";

// Both languages come from the same code. So the German words are checked against the English ones: they have to be about
// the same digits, rows and columns, and nothing may be left in English.

/** The parts of the app that have words, loaded anew for the language of the device. */
async function load(languages?: readonly string[]) {
  vi.resetModules();
  if (languages) vi.stubGlobal("self", { navigator: { languages } });
  const [exercise, examples, difficulty, modes, guide, advice, generate, logic, explain, board, grid, rules, level] = await Promise.all([
    import("../src/engine/learn/exercise"), import("../src/engine/examples"), import("../src/engine/difficulty"),
    import("../src/engine/modes/modes"), import("../src/ui/guide/content"), import("../src/ui/modes/content"),
    import("../src/engine/modes/generate"), import("../src/engine/logic"), import("../src/engine/modes/explain"),
    import("../src/engine/board"), import("../src/engine/grid"), import("../src/engine/modes/rulesFor"), import("../src/engine/level"),
  ]);
  vi.unstubAllGlobals();
  return { ...exercise, ...examples, ...difficulty, ...modes, ...guide, ...advice, ...generate, ...logic, ...explain, ...board, ...grid, ...rules, ...level };
}

let english: Awaited<ReturnType<typeof load>>;
let german: typeof english;
beforeAll(async () => {
  english = await load();
  german = await load(["de-DE"]);
});
afterAll(() => vi.resetModules());

const ENGLISH = /\b(the|a|and|or|of|is|are|it|this|cells?|rows?|columns?|box(es)?|notes?|digits?|places?|look|tap|both|two|three|four)\b/i;
const digitsOf = (text: string) => (text.match(/\d/g) ?? []).sort().join("");
function expectGerman(text: string, original: string) {
  expect(text).not.toMatch(ENGLISH);
  expect(text).not.toMatch(/undefined|null|NaN| {2}/);
  // Every sentence starts with a capital or a digit.
  for (const sentence of text.split(/(?<=[.?]) /)) expect(sentence).toMatch(/^[A-ZÄÖÜ\d„]/);
  expect(digitsOf(text), `${text}\n${original}`).toBe(digitsOf(original));
}

const textsOf = ({ nudge, explanation }: Step) => [nudge, explanation];
function sayingsOf({ stages, turn, result }: Explanation) {
  return [...stages, turn, result].flatMap(({ text, cases, search }) => [
    ...(text ? [text] : []),
    ...cases.map((shown) => shown.text),
    ...(search ? search.targets.map((_, found) => search.ask(found)) : []),
    ...(search ? CELLS.flatMap((cell) => search.objection(cell, [])?.text ?? []) : []),
  ]);
}

describe("the language", () => {
  it("is the first of the device's that the app speaks", () => {
    expect(pickLanguage(["de"])).toBe("de");
    expect(pickLanguage(["de-CH", "en-US"])).toBe("de");
    expect(pickLanguage(["en-GB", "de-DE"])).toBe("en");
    expect(pickLanguage(["fr-FR", "de-DE", "en"])).toBe("de");
  });

  it("is English for a device that has neither", () => {
    expect(pickLanguage(["fr-FR", "ja"])).toBe("en");
    expect(pickLanguage(["den"])).toBe("en");
    expect(pickLanguage([])).toBe("en");
  });

  it("is the one chosen in the settings, if there is one", async () => {
    const languageWith = async (saved: string | null) => {
      vi.resetModules();
      vi.stubGlobal("self", { navigator: { languages: ["de-DE"] }, localStorage: { getItem: () => saved } });
      const { language } = await import("../src/language");
      vi.unstubAllGlobals();
      return language;
    };
    expect(await languageWith("en")).toBe("en");
    expect(await languageWith("de")).toBe("de");
    expect(await languageWith(null)).toBe("de");
    expect(await languageWith("fr")).toBe("de");
  });
});

describe("German", () => {
  it.each(LESSONS)("says the same in the lesson about %s", (lesson) => {
    for (let index = 0; index < 14; index++) {
      const [said, original] = [german, english].map(({ exerciseFor }) => sayingsOf(exerciseFor(lesson, index).explanation));
      expect(said).toHaveLength(original.length);
      said.forEach((text, i) => expectGerman(text, original[i]));
    }
  });

  it("says the same about every example", () => {
    for (const id of TECHNIQUE_IDS) {
      const [said, original] = [german, english].map(({ exampleFor }) => textsOf(exampleFor(id).step));
      said.forEach((text, i) => expectGerman(text, original[i]));
    }
  });

  it.each(TWIST_MODES)("says the same in every tip of a %s game", (mode) => {
    const tipsIn = ({ generateTwist, Board, parseGrid, rulesFor, nextStep, explainTwist }: typeof english, seed: number) => {
      const puzzle = generateTwist(mode as TwistMode, "medium", randomFrom(seed));
      const board = Board.from(parseGrid(puzzle.givens), undefined, rulesFor(puzzle));
      const texts: string[] = [];
      for (let step = nextStep(board); step; step = nextStep(board)) {
        texts.push(...textsOf(explainTwist(step, board)));
        board.apply(step);
      }
      return texts;
    };
    for (const seed of [1, 2, 3]) {
      const [said, original] = [tipsIn(german, seed), tipsIn(english, seed)];
      expect(said).toHaveLength(original.length);
      said.forEach((text, i) => expectGerman(text, original[i]));
    }
  });

  it("has the whole guide", () => {
    for (const id of TECHNIQUE_IDS) {
      const [said, original] = [german.TECHNIQUE_TEXTS[id], english.TECHNIQUE_TEXTS[id]];
      expect(Object.keys(said).sort()).toEqual(Object.keys(original).sort());
      for (const [part, text] of Object.entries(said)) {
        if (part === "idea" && id === "bug-plus-one") continue; // It spells out the English name.
        expect(text).not.toMatch(ENGLISH);
        expect(digitsOf(text), text).toBe(digitsOf(original[part as "idea"]!));
      }
    }
    for (const mode of TWIST_MODES) {
      expect(german.MODE_ADVICE[mode]).not.toMatch(ENGLISH);
      expect(digitsOf(german.MODE_ADVICE[mode])).toBe(digitsOf(english.MODE_ADVICE[mode]));
    }
    for (const mode of MODES) expect(german.MODE_INFO[mode].rule).not.toBe(english.MODE_INFO[mode].rule);
  });

  it("puts names together the German way", () => {
    expect(german.levelName("knight-hard")).toBe("Springer Schwer");
    expect(german.cellName(13)).toBe("Zeile 2, Spalte 5");
    const inside = (mode: "diagonal" | "windows", house: number) => german.rulesFor({ mode }).inHouse(house);
    expect(inside("diagonal", 3)).toBe("in Zeile 4");
    expect(inside("diagonal", 18)).toBe("im Block oben links");
    expect(inside("diagonal", 27)).toBe("auf der Diagonale von links oben");
    expect(inside("windows", 30)).toBe("im Fenster unten rechts");
  });
});
