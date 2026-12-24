import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { cellName, CELLS, columnOf, digitsIn, has, rowOf } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import type { Lesson } from "../src/engine/learn/chapters";
import { canGo, exerciseFor } from "../src/engine/learn/exercise";
import type { Exercise } from "../src/engine/learn/exercise";
import type { Search } from "../src/engine/learn/explain/stage";
import { newGame } from "../src/game/game";
import { Learning, LEARNING_KEY } from "../src/game/learning";
import type { Course, Learned } from "../src/game/learning";
import { samplePuzzle } from "../tests/helpers";
import { open } from "./open";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const words = (page: Page) => page.locator(".lesson-words");
/** What the lesson says, without hints and descriptions. */
const says = (page: Page) => words(page).locator("[aria-live] p").first();
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const cell = (page: Page, index: Cell) => page.getByRole("gridcell", { name: `${cellName(index)}:` });
const key = (page: Page, digit: number) => page.getByRole("button", { name: new RegExp(`^${digit}, `) });

/** Opens a page as a player who has learned something before. Puts nothing back on a reload. */
async function openAs(page: Page, hash: string, learned: Partial<Learned> = {}, saved: object = {}) {
  await page.addInitScript(([key, value]) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, [LEARNING_KEY, JSON.stringify({ version: 1, progress: {}, last: null, ...learned })]);
  await open(page, hash, saved);
}

/** The exercise that such a player gets there. */
function exerciseIn(course: Course, learned: Partial<Learned>): Exercise {
  const learning = new Learning({ getItem: () => JSON.stringify({ version: 1, ...learned }), setItem: () => {} });
  learning.open(course);
  return learning.getState().study!.exercise;
}

/** The buttons rest for a moment after an answer. */
async function pressAfterRest(page: Page, name: string) {
  await page.waitForTimeout(520);
  await button(page, name).tap();
}

/** Something to tap that brings a search further, or, for a wrong tap, a cell that has a note but isn't it. */
function cellFor(search: Search, { board }: Exercise, found: number[], isWrong = false) {
  return CELLS.find((cell) => {
    const index = search.targets.findIndex((cells, i) => !found.includes(i) && cells.includes(cell));
    const isEmpty = board.values[cell] === 0;
    return isWrong ? isEmpty && !!search.objection(cell, found) : isEmpty && index >= 0 && !search.objection(cell, found);
  })!;
}

/** Finds all that a walkthrough asks for on this stage. */
async function find(page: Page, search: Search, exercise: Exercise) {
  const place = await page.locator(".lesson-place").textContent();
  const found: number[] = [];
  while ((await page.locator(".lesson-place").textContent()) === place) {
    const next = cellFor(search, exercise, found);
    await cell(page, next).tap();
    found.push(search.targets.findIndex((cells, i) => !found.includes(i) && cells.includes(next)));
  }
}

/** Crosses out all that a practice board has to find. */
async function solve(page: Page, { answer }: Exercise) {
  let held = 0;
  for (const { cell: index, digit } of answer) {
    if (await button(page, "Next one").or(page.getByRole("button", { name: /^Next: / })).isVisible()) return;
    if (held !== digit) await key(page, digit).tap();
    held = digit;
    await cell(page, index).tap();
  }
}

test.use({ serviceWorkers: "block" });

test("a walkthrough lets the player find the pattern, see why it works and draw the conclusion", async ({ page }) => {
  await openAs(page, "#/");
  await page.getByRole("link", { name: "Learn", exact: true }).tap();
  await expect(title(page)).toHaveText("Learn");
  await page.getByRole("link", { name: /^X-Wing.*Start/ }).tap();
  await expect(title(page)).toHaveText("X-Wing");

  const exercise = exerciseFor("x-wing", 0);
  const { stages: [look, clue, pattern, why], turn, result } = exercise.explanation;
  await expect(words(page)).toContainText(look.text);
  await expect(page.locator(".lesson-place")).toHaveText("1 of 5");
  await button(page, "Next").tap();

  // A wrong tap gets a reason, and the question stays.
  await expect(words(page)).toContainText(clue.search!.ask(0));
  const wrong = cellFor(clue.search!, exercise, [], true);
  await cell(page, wrong).tap();
  await expect(words(page)).toContainText(clue.search!.objection(wrong, [])!.text);
  await expect(words(page)).toContainText(clue.search!.ask(0));
  await cell(page, cellFor(clue.search!, exercise, [])).tap();
  await expect(words(page)).toContainText("Right One more.");
  await cell(page, cellFor(clue.search!, exercise, [0])).tap();
  await expect(words(page)).toContainText(`Right ${pattern.text}`);
  await pressAfterRest(page, "Next");

  // Both ways it can go. The one that is on already leads to the other.
  await expect(words(page)).toContainText(why.cases[0].text);
  const cases = page.getByRole("group", { name: "Cases" }).getByRole("button");
  await expect(cases).toHaveCount(2);
  await expect(cases.first()).toHaveAttribute("aria-pressed", "true");
  await cases.first().tap();
  await expect(cases.last()).toHaveAttribute("aria-pressed", "true");
  await button(page, "Next").tap();

  await expect(words(page)).toContainText(`Your turn ${turn.text}`);
  const stays = CELLS.find((cell) => has(exercise.board.candidates[cell], turn.focus ?? exercise.answer[0].digit)
    && !canGo(exercise, { cell, digit: exercise.answer[0].digit }))!;
  await cell(page, stays).tap();
  await expect(says(page)).toHaveText(/^This way, this \d is (right|still possible)\.$/);
  for (const note of exercise.answer) await cell(page, note.cell).tap();
  await expect(words(page)).toContainText(`That's it ${result.text}`);
  await expect(words(page)).toContainText("Now find three of them on your own.");

  await pressAfterRest(page, "Practice");
  await expect(words(page)).toContainText("One X-Wing here rules something out. What can you cross out?");
  await expect(page.getByRole("img", { name: "0 of 3 found without help" })).toBeVisible();
});

test("three finds without help make a technique learned, and lead on to the next one", async ({ page }) => {
  const learned = { progress: { "x-wing": { seen: 1, found: 0 } }, last: "x-wing" as const };
  await openAs(page, "#/learn", learned);
  await page.getByRole("link", { name: /^X-Wing.*Go on/ }).tap();
  for (const [index, count] of [[1, "1 of 3 found without help."], [2, "2 of 3 found without help."], [3, "That makes three without help."]] as const) {
    await solve(page, exerciseFor("x-wing", index));
    await expect(words(page)).toContainText("That's it");
    await expect(words(page)).toContainText(count);
    if (index < 3) await pressAfterRest(page, "Next one");
  }
  await pressAfterRest(page, "Next: Skyscraper");
  await expect(title(page)).toHaveText("Skyscraper");
  await expect(page.locator(".lesson-place")).toHaveText("1 of 5");

  await page.reload();
  await page.getByRole("link", { name: "All lessons" }).tap();
  await expect(page.getByRole("link", { name: "X-Wing Learned", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Skyscraper.*Start/ })).toBeVisible();
});

test("a wrong answer gets a counterexample, and tips open the reasoning step by step", async ({ page }) => {
  const learned = { progress: { skyscraper: { seen: 1, found: 0 } } };
  await openAs(page, "#/learn/skyscraper", learned);
  const exercise = exerciseIn("skyscraper", learned);
  const { board, answer: [{ digit }], explanation: { stages } } = exercise;
  const stays = CELLS.find((cell) => has(board.candidates[cell], digit) && !canGo(exercise, { cell, digit }))!;
  await key(page, digit).tap();
  await expect(words(page)).toContainText(`Tap a cell to cross out its ${digit}.`);
  await cell(page, stays).tap();
  await expect(says(page)).toHaveText(/^(The pattern doesn't rule out this \d\.|This \d belongs to the pattern\. It can still be right\.)$/);
  await button(page, "See why").tap();
  await expect(says(page)).toHaveText(/^Say it goes this way\. Then this \d is (right|still possible)\.$/);
  await pressAfterRest(page, "Back to it");
  await expect(cell(page, stays)).toHaveAccessibleName(`${cellName(stays)}: notes ${digitsIn(board.candidates[stays]).join(" ")}`);

  await button(page, "Tip").tap();
  await expect(words(page)).toContainText(stages[0].text);
  await button(page, "Tip").tap();
  await expect(words(page)).toContainText(stages[1].text);
  await button(page, "Tip").tap();
  await expect(words(page)).toContainText(stages[2].text);
  await button(page, "Tip").tap();
  await expect(words(page)).toContainText("Tap what is crossed out both ways.");
  await button(page, "Show me").tap();
  await expect(words(page)).toContainText("Here it is");
  await expect(words(page)).toContainText("0 of 3 found without help.");
  await pressAfterRest(page, "See why");
  await expect(words(page)).toContainText(stages.at(-1)!.cases[0].text);
});

test("mixed practice keeps the name to itself until the player asks or finds it", async ({ page }) => {
  const progress = { "x-wing": { seen: 9, found: 3 }, "xy-wing": { seen: 9, found: 3 } };
  await openAs(page, "#/learn", { progress });
  await page.getByRole("link", { name: /^Mixed practice/ }).tap();
  await expect(title(page)).toHaveText("Mixed practice");
  await expect(words(page)).toContainText("Something you have learned works here. What can you cross out?");
  const exercise = exerciseIn("mix", { progress });
  const name = exercise.technique === "x-wing" ? "X-Wing" : "XY-Wing";
  await expect(page.locator(".lesson")).not.toContainText(name);
  await button(page, "Tip").tap();
  await expect(title(page)).toHaveText(name);
  await solve(page, exercise);
  await expect(words(page)).toContainText("That's it");
  await pressAfterRest(page, "Next one");
  await expect(title(page)).toHaveText("Mixed practice");
});

test("without two learned techniques there is nothing to mix", async ({ page }) => {
  await openAs(page, "#/learn/mix", { progress: { "x-wing": { seen: 9, found: 3 } } });
  await expect(title(page)).toHaveText("Learn");
  await expect(page).toHaveURL(/#\/learn$/);
  await expect(page.getByRole("link", { name: /^Mixed practice/ })).toHaveCount(0);
});

test("the guide leads to a lesson, and the lesson back to the game", async ({ page }) => {
  await openAs(page, "#/play", {}, { game: newGame(samplePuzzle) });
  await page.evaluate(() => void (location.hash = "#/guide/w-wing"));
  await page.getByRole("link", { name: "Practice" }).tap();
  await expect(title(page)).toHaveText("W-Wing");
  await page.getByRole("link", { name: "All lessons" }).tap();
  await expect(page.locator(".learn-row", { hasText: "W-Wing" })).toBeFocused();
  await expect(page.locator(".learn-row", { hasText: "W-Wing" })).toBeInViewport();
  await page.locator(".learn-row", { hasText: "W-Wing" }).tap();
  await page.getByRole("link", { name: "Back to your game" }).tap();
  await expect(page).toHaveURL(/#\/play$/);

  // Techniques that need no practice have no lesson.
  await page.goto("./#/guide/hidden-single");
  await expect(title(page)).toHaveText("Hidden Single");
  await expect(page.getByRole("link", { name: "Practice" })).toHaveCount(0);
});

test("a lesson works from a keyboard alone", async ({ page }) => {
  const learned = { progress: { "x-wing": { seen: 1, found: 2 } } };
  await openAs(page, "#/learn/x-wing", learned);
  const { answer } = exerciseIn("x-wing", learned);
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cell(page, 40)).toBeFocused();
  await page.keyboard.press(String(answer[0].digit));
  await expect(key(page, answer[0].digit)).toHaveAttribute("aria-pressed", "true");
  let [row, column] = [4, 4];
  await page.keyboard.press("ArrowDown"); // The first one only shows where the player is.
  for (const { cell: index } of answer) {
    for (; row > rowOf(index); row--) await page.keyboard.press("ArrowUp");
    for (; row < rowOf(index); row++) await page.keyboard.press("ArrowDown");
    for (; column > columnOf(index); column--) await page.keyboard.press("ArrowLeft");
    for (; column < columnOf(index); column++) await page.keyboard.press("ArrowRight");
    await expect(cell(page, index)).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(words(page)).toContainText("That makes three without help.");
  await expect(button(page, "Next: Skyscraper")).toBeFocused();
  await page.waitForTimeout(520);
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Skyscraper");
  await page.keyboard.press("Enter");
  await expect(page.locator(".lesson-place")).toHaveText("2 of 5");
});

test("a second tap on the last answer doesn't skip what it shows", async ({ page }) => {
  await openAs(page, "#/learn/x-wing", { progress: { "x-wing": { seen: 1, found: 0 } } });
  for (const _ of [1, 2, 3, 4]) await button(page, "Tip").tap();
  const { x, y, width, height } = (await button(page, "Show me").boundingBox())!;
  await button(page, "Show me").tap();
  await page.touchscreen.tap(x + width * 0.75, y + height / 2);
  await expect(words(page)).toContainText("Here it is");
  await page.waitForTimeout(520);
  await expect(words(page)).toContainText("Here it is");
});

/** Nothing in a lesson scrolls, whatever it says. */
async function expectToFit(page: Page) {
  const over = await page.evaluate(() => {
    const words = document.querySelector(".lesson-words")!;
    const { scrollHeight, scrollWidth } = document.documentElement;
    return [words.scrollHeight - words.clientHeight, scrollHeight - innerHeight, scrollWidth - innerWidth];
  });
  expect(Math.max(...over), await words(page).innerText()).toBeLessThanOrEqual(0);
}

for (const [i, part] of [LESSONS.slice(0, 7), LESSONS.slice(7, 14), LESSONS.slice(14)].entries()) {
  test(`every walkthrough can be followed and fits a small phone (part ${i + 1})`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openAs(page, "#/learn");
    for (const lesson of part) {
      await page.goto(`./#/learn/${lesson}`);
      const exercise = exerciseFor(lesson, 0);
      const { stages, result } = exercise.explanation;
      for (const [i, stage] of stages.entries()) {
        await expect(page.locator(".lesson-place")).toHaveText(`${i + 1} of ${stages.length + 1}`);
        await expectToFit(page);
        const { search } = stage;
        if (!search) {
          for (const { name } of stage.cases.slice(1, 3)) {
            await page.getByRole("button", { name: stage.cases.length > 3 ? /^Another way/ : name }).tap();
            await expectToFit(page);
          }
          await page.waitForTimeout(i && stages[i - 1].search ? 520 : 0);
          await button(page, "Next").tap();
          continue;
        }
        const wrong = cellFor(search, exercise, [], true);
        await cell(page, wrong).tap();
        await expect(words(page)).toContainText(search.objection(wrong, [])!.text);
        await expectToFit(page);
        await find(page, search, exercise);
      }
      await expect(words(page)).toContainText("Your turn");
      await expectToFit(page);
      await button(page, "Show me").tap();
      await expect(words(page)).toContainText(`Here it is ${result.text}`);
      await expectToFit(page);
    }
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`learning is accessible and fits a narrow screen in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 320, height: 568 });
    const isFine = async () => {
      await page.waitForFunction(() => document.getAnimations().length === 0);
      // The cast is for types only: the axe package brings its own copy of Playwright's.
      const axe = new AxeBuilder({ page })
        // It reads a cell's notes as one number, "235", and misses that in the label "notes 2 3 5".
        .disableRules("label-content-name-mismatch");
      expect((await axe.analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    };
    const progress: Partial<Record<Lesson, { seen: number; found: number }>> = { "x-wing": { seen: 9, found: 3 }, skyscraper: { seen: 9, found: 3 } };
    await openAs(page, "#/learn", { progress });
    await page.getByText("The basics").tap();
    await isFine();

    await page.goto("./#/learn/xy-wing");
    const exercise = exerciseFor("xy-wing", 0);
    await isFine();
    await button(page, "Next").tap();
    const { search } = exercise.explanation.stages[1];
    await cell(page, cellFor(search!, exercise, [], true)).tap();
    await isFine();
    await find(page, search!, exercise);
    await isFine();
    await pressAfterRest(page, "Next");
    await isFine();
    await button(page, "Next").tap();
    await button(page, "Show me").tap();
    await isFine();
    await pressAfterRest(page, "Practice");
    await key(page, exerciseFor("xy-wing", 1).answer[0].digit).tap();
    await isFine();
  });
}
