import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { cellName, CELLS, columnOf, DIGITS, digitsIn, has, rowOf } from "../src/engine/grid";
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

/** The buttons rest for a moment after a press, an answer or a new page. */
async function pressAfterRest(page: Page, name: string) {
  await page.waitForTimeout(420);
  await button(page, name).tap();
}

async function centerOf(target: Locator) {
  const { x, y, width, height } = (await target.boundingBox())!;
  return [x + width / 2, y + height / 2] as const;
}
async function doubleTap(page: Page, target: Locator) {
  const center = await centerOf(target);
  for (const _ of [1, 2]) await page.touchscreen.tap(...center);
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

/** Follows a walkthrough up to one of its stages. */
async function walkTo(page: Page, { exercise, stage }: { exercise: Exercise; stage: number }) {
  for (const { search } of exercise.explanation.stages.slice(0, stage)) {
    if (search) await find(page, search, exercise);
    else await pressAfterRest(page, "Next");
  }
}

/** Crosses out all that a practice board has to find. */
async function solve(page: Page, { answer }: Exercise) {
  let held = 0;
  for (const { cell: index, digit } of answer) {
    if (await page.getByRole("button", { name: /^(Next one|One more)$/ }).isVisible()) return;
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
  await pressAfterRest(page, "Next");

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
  await pressAfterRest(page, "Next");

  await expect(words(page)).toContainText(`Your turn ${turn.text}`);
  const stays = CELLS.find((cell) => has(exercise.board.candidates[cell], turn.focus ?? exercise.answer[0].digit)
    && !canGo(exercise, { cell, digit: exercise.answer[0].digit }))!;
  await cell(page, stays).tap();
  await expect(says(page)).toHaveText(/^This way, this \d is (right|still possible)\.$/);
  for (const note of exercise.answer) await cell(page, note.cell).tap();
  await expect(words(page)).toContainText(`That's it ${result.text}`);
  await expect(words(page)).toContainText("Now find one on your own.");

  await pressAfterRest(page, "Practice");
  await expect(words(page)).toContainText("One X-Wing here rules something out. What can you cross out?");
  await expect(page.getByRole("img", { name: "0 of 3 found without help" })).toBeVisible();
});

test("two finds in a lesson lead to mixed practice, and the third one there makes a technique learned", async ({ page }) => {
  const learned = { progress: { "x-wing": { seen: 9, found: 3 }, skyscraper: { seen: 1, found: 0 } }, last: "skyscraper" as const };
  await openAs(page, "#/learn", learned);
  await page.getByRole("link", { name: /^Skyscraper.*Go on/ }).tap();
  await solve(page, exerciseFor("skyscraper", 1));
  await expect(words(page)).toContainText("1 of 3 found without help.");
  await pressAfterRest(page, "Next one");
  await solve(page, exerciseFor("skyscraper", 2));
  await expect(words(page)).toContainText("The third one waits in mixed practice, where nothing tells you its name.");
  await pressAfterRest(page, "Mixed practice");

  const progress = { ...learned.progress, skyscraper: { seen: 3, found: 2 } };
  for (;;) {
    await expect(title(page)).toHaveText("Mixed practice");
    // No boxes either, as they would tell which technique still waits.
    await expect(page.locator(".lesson .learn-boxes")).toHaveCount(0);
    const exercise = exerciseIn("mix", { progress });
    await solve(page, exercise);
    progress[exercise.technique as keyof typeof progress].seen++;
    if (exercise.technique === "skyscraper") break;
    await pressAfterRest(page, "Next one");
  }
  await expect(words(page)).toContainText("Found without its name. That makes all three.");
  await expect(page.getByRole("img", { name: "Learned" })).toBeVisible();
  await pressAfterRest(page, "Next: Two-String Kite");
  await expect(title(page)).toHaveText("Two-String Kite");
  await expect(page.locator(".lesson-place")).toHaveText("1 of 5");

  await page.reload();
  await page.getByRole("link", { name: "All lessons" }).tap();
  await expect(page.getByRole("link", { name: "Skyscraper Learned", exact: true })).toBeVisible();
});

test("a player who knows a technique can skip its walkthrough", async ({ page }) => {
  await openAs(page, "#/learn/skyscraper");
  await pressAfterRest(page, "I know this one");
  await expect(title(page)).toHaveText("Skyscraper");
  await expect(words(page)).toContainText("One Skyscraper here rules something out.");
});

test("a further rule starts with the same words, says that it is another one, and can be skipped, too", async ({ page }) => {
  await openAs(page, "#/learn/unique-rectangle", { progress: { "unique-rectangle": { seen: 2, found: 1 } } });
  await expect(words(page)).toContainText("It starts the same way, but this is another rule.");
  await pressAfterRest(page, "I know this rule");
  await expect(words(page)).toContainText("One Unique Rectangle here rules something out.");
});

test("a double tap goes one step, not two", async ({ page }) => {
  await openAs(page, "#/learn/x-wing");
  await expect(button(page, "Next")).toBeVisible();
  await page.waitForTimeout(420);
  await doubleTap(page, button(page, "Next"));
  await expect(page.locator(".lesson-place")).toHaveText("2 of 5");
  await page.waitForTimeout(420);
  await expect(page.locator(".lesson-place")).toHaveText("2 of 5");
});

test("a double tap on the last tip doesn't give the answer away", async ({ page }) => {
  await openAs(page, "#/learn/x-wing", { progress: { "x-wing": { seen: 1, found: 0 } } });
  for (const _ of [1, 2, 3]) await pressAfterRest(page, "Tip");
  await page.waitForTimeout(420);
  await doubleTap(page, button(page, "Tip"));
  await expect(button(page, "Show me")).toBeVisible();
  await page.waitForTimeout(420);
  await expect(button(page, "Show me")).toBeVisible();
});

test("a double tap on the last cell that a question asks for doesn't answer the next one", async ({ page }) => {
  await openAs(page, "#/learn/w-wing");
  const exercise = exerciseFor("w-wing", 0);
  const [, { search }, next] = exercise.explanation.stages;
  const last = cellFor(search!, exercise, [0]);
  await pressAfterRest(page, "Next");
  await cell(page, cellFor(search!, exercise, [])).tap();
  await doubleTap(page, cell(page, last));
  await expect(words(page)).toContainText(next.search!.ask(0));
  await expect(words(page).locator(".lesson-reply")).toHaveCount(0);
  await page.waitForTimeout(420);
  await cell(page, last).tap();
  await expect(words(page).locator(".lesson-reply")).toHaveText(next.search!.objection(last, [])!.text);
});

test("a finger that slides off its cell changes nothing", async ({ page }) => {
  const learned = { progress: { "x-wing": { seen: 1, found: 0 } } };
  await openAs(page, "#/learn/x-wing", learned);
  const { board, answer: [{ cell: index, digit }] } = exerciseIn("x-wing", learned);
  await key(page, digit).tap();
  const [x, y] = await centerOf(cell(page, index));
  const elsewhere = [await centerOf(cell(page, index === 80 ? 0 : 80)), await centerOf(title(page))];
  for (const place of elsewhere) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    // It shows where it is, as long as it is there.
    await expect(cell(page, index)).toHaveAttribute("data-background", "selected");
    await page.mouse.move(...place, { steps: 3 });
    await expect(cell(page, index)).not.toHaveAttribute("data-background", "selected");
    await page.mouse.move(x, y);
    await page.mouse.up();
    await expect(cell(page, index)).toHaveAccessibleName(`${cellName(index)}: notes ${digitsIn(board.candidates[index]).join(" ")}`);
  }
  await cell(page, index).tap();
  await expect(cell(page, index)).toHaveAccessibleName(new RegExp(`${digit} crossed out$`));
});

test("a tap that rolls over the edge of its cell still counts, as in a game", async ({ page }) => {
  const learned = { progress: { "x-wing": { seen: 1, found: 0 } } };
  await openAs(page, "#/learn/x-wing", learned);
  const { answer: [{ cell: index, digit }] } = exerciseIn("x-wing", learned);
  await key(page, digit).tap();
  const { x, y, width, height } = (await cell(page, index).boundingBox())!;
  await page.mouse.move(x + width * 0.9, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 1.15, y + height / 2, { steps: 4 });
  await expect(cell(page, index)).toHaveAttribute("data-background", "selected");
  await page.mouse.up();
  await expect(cell(page, index)).toHaveAccessibleName(new RegExp(`${digit} crossed out$`));
});

test.describe("with fingers", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Only Chromium can send the touches of a finger one by one");

  interface Finger { x: number; y: number; id: number }
  /** An end lifts the fingers that it names. A cancel takes all away, as a tablet does for a gesture of its own. */
  async function fingersOn(page: Page) {
    const devtools = await page.context().newCDPSession(page);
    return (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", ...touchPoints: Finger[]) =>
      devtools.send("Input.dispatchTouchEvent", { type, touchPoints });
  }
  type Touch = Awaited<ReturnType<typeof fingersOn>>;
  const fingerOn = async (target: Locator, id = 0): Promise<Finger> => {
    const [x, y] = await centerOf(target);
    return { x, y, id };
  };
  /** The second finger lands before the first one lifts. */
  async function overlap(touch: Touch, targets: [Locator, Locator], isInOrder: boolean) {
    const [one, two] = await Promise.all(targets.map(fingerOn));
    for (const finger of [one, two]) await touch("touchStart", finger);
    for (const finger of isInOrder ? [one, two] : [two, one]) await touch("touchEnd", finger);
  }
  /** Moves two fingers on their line, so far that they end `ratio` times as far apart. */
  async function pinch(touch: Touch, fingers: [Finger, Finger], ratio: number) {
    const [mx, my] = [(fingers[0].x + fingers[1].x) / 2, (fingers[0].y + fingers[1].y) / 2];
    for (const finger of fingers) await touch("touchStart", finger);
    for (let step = 1; step <= 8; step++) {
      const scale = 1 + ((ratio - 1) * step) / 8;
      await touch("touchMove", ...fingers.map(({ x, y, id }) => ({ x: mx + (x - mx) * scale, y: my + (y - my) * scale, id })));
    }
    for (const finger of fingers) await touch("touchEnd", finger);
  }
  const zoomOf = (page: Page) => page.evaluate(() => visualViewport!.scale);

  for (const isInOrder of [true, false]) {
    test(`fast thumbs that overlap both count when the ${isInOrder ? "first" : "last"} one lifts first`, async ({ page }) => {
      const learned = { progress: { jellyfish: { seen: 1, found: 0 } } };
      await openAs(page, "#/learn/jellyfish", learned);
      const { answer: [first, second, third] } = exerciseIn("jellyfish", learned);
      const touch = await fingersOn(page);
      await overlap(touch, [key(page, first.digit), cell(page, first.cell)], isInOrder);
      await expect(cell(page, first.cell)).toHaveAccessibleName(new RegExp(`${first.digit} crossed out$`));
      // Three are enough, so both have to count.
      await overlap(touch, [cell(page, second.cell), cell(page, third.cell)], isInOrder);
      await expect(words(page)).toContainText("That's it");

      // Another digit is for the next cell, not for the one that the first finger is still on.
      await pressAfterRest(page, "Next one");
      const { board, answer: [note] } = exerciseFor("jellyfish", 2);
      const other = DIGITS.find((digit) => digit !== note.digit && board.candidates.some((notes) => has(notes, digit)))!;
      await key(page, note.digit).tap();
      await overlap(touch, [cell(page, note.cell), key(page, other)], isInOrder);
      await expect(cell(page, note.cell)).toHaveAccessibleName(new RegExp(`${note.digit} crossed out$`));
      await expect(key(page, other)).toHaveAttribute("aria-pressed", "true");

      // So is a digit on the board.
      const given = board.values.indexOf(note.digit);
      const next = exerciseFor("jellyfish", 2).answer.find((other) => other.cell !== note.cell)!;
      await overlap(touch, [cell(page, given), cell(page, next.cell)], isInOrder);
      await expect(cell(page, next.cell)).toHaveAccessibleName(new RegExp(`${note.digit} crossed out$`));
    });

    test(`thumbs that overlap on the cases both count when the ${isInOrder ? "first" : "last"} one lifts first`, async ({ page }) => {
      const touch = await fingersOn(page);
      await openAs(page, "#/learn/x-wing");
      const [few, many] = [exerciseFor("x-wing", 0), exerciseFor("naked-quad", 0)];
      const { cases } = few.explanation.stages[3];
      await walkTo(page, { exercise: few, stage: 3 });
      await overlap(touch, [button(page, cases[1].name), button(page, cases[0].name)], isInOrder);
      await expect(button(page, cases[0].name)).toHaveAttribute("aria-pressed", "true");
      await expect(words(page)).toContainText(cases[0].text);

      await page.goto("./#/learn/naked-quad");
      await walkTo(page, { exercise: many, stage: 3 });
      const another = page.getByRole("button", { name: /^Another way/ });
      await expect(another).toContainText("1 of 4");
      await overlap(touch, [another, another], isInOrder);
      await expect(another).toContainText("3 of 4");
    });

    test(`a finger that is still down when a question is answered doesn't answer the next one when the ${isInOrder ? "first" : "last"} one lifts first`, async ({ page }) => {
      await openAs(page, "#/learn/w-wing");
      const exercise = exerciseFor("w-wing", 0);
      const [, { search }, next] = exercise.explanation.stages;
      await walkTo(page, { exercise, stage: 1 });
      await cell(page, cellFor(search!, exercise, [])).tap();
      const touch = await fingersOn(page);
      await overlap(touch, [cell(page, cellFor(search!, exercise, [0])), cell(page, cellFor(next.search!, exercise, [], true))], isInOrder);
      await expect(words(page)).toContainText(next.search!.ask(0));
      await expect(words(page).locator(".lesson-reply")).toHaveCount(0);
    });
  }

  test("two fingers that move and fingers that the tablet takes away are no answer", async ({ page }) => {
    const learned = { progress: { "x-wing": { seen: 1, found: 0 } } };
    await openAs(page, "#/learn/x-wing", learned);
    const exercise = exerciseIn("x-wing", learned);
    const { board, answer: [{ digit }] } = exercise;
    const stays = CELLS.filter((index) => board.allows(index, digit) && !canGo(exercise, { cell: index, digit }));
    const [first, last] = [stays[0], stays.at(-1)!];
    const touch = await fingersOn(page);
    await key(page, digit).tap();
    const before = await words(page).innerText();
    const fingers = await Promise.all([first, last].map((index, id) => fingerOn(cell(page, index), id))) as [Finger, Finger];
    await pinch(touch, fingers, 0.7);
    // One of them can also stay in place.
    const [thumb, finger] = fingers;
    for (const down of [thumb, finger]) await touch("touchStart", down);
    await touch("touchMove", thumb, { ...finger, x: finger.x - 60, y: finger.y - 60 });
    for (const up of [thumb, finger]) await touch("touchEnd", up);
    for (const down of [thumb, finger]) await touch("touchStart", down);
    await touch("touchCancel");
    expect(await words(page).innerText()).toBe(before);
    await expect(key(page, digit)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('.lesson-board [data-background="selected"]')).toHaveCount(0);
    expect(await zoomOf(page)).toBe(1);
    // The next tap is one again.
    await cell(page, first).tap();
    await expect(says(page)).toContainText(`rule out this ${digit}`);
  });

  test("a finger that rests on the board isn't an answer when another one taps", async ({ page }) => {
    const learned = { progress: { "x-wing": { seen: 1, found: 0 } } };
    await openAs(page, "#/learn/x-wing", learned);
    const exercise = exerciseIn("x-wing", learned);
    const { board, answer: [{ cell: index, digit }] } = exercise;
    const stays = CELLS.find((other) => board.allows(other, digit) && !canGo(exercise, { cell: other, digit }))!;
    const other = DIGITS.find((other) => other !== digit && board.candidates.some((notes) => has(notes, other)))!;
    const touch = await fingersOn(page);
    const tap = async (target: Locator) => {
      const finger = await fingerOn(target, 1);
      await touch("touchStart", finger);
      await touch("touchEnd", finger);
    };
    await key(page, digit).tap();
    await touch("touchStart", await fingerOn(cell(page, stays)));
    await page.waitForTimeout(1050);
    await tap(key(page, other));
    // This line goes away with the first answer, right or wrong.
    await expect(words(page).locator(".lesson-hint")).toHaveText(`Tap a cell to cross out its ${other}.`);
    await tap(key(page, digit));
    await tap(cell(page, index));
    await expect(cell(page, index)).toHaveAccessibleName(new RegExp(`${digit} crossed out$`));
  });

  test("a finger can still slide off its cell when another one has tapped", async ({ page }) => {
    const learned = { progress: { jellyfish: { seen: 1, found: 0 } } };
    await openAs(page, "#/learn/jellyfish", learned);
    const exercise = exerciseIn("jellyfish", learned);
    const { board, answer: [{ cell: index, digit }] } = exercise;
    const stays = CELLS.find((other) => board.allows(other, digit) && !canGo(exercise, { cell: other, digit }))!;
    const touch = await fingersOn(page);
    await key(page, digit).tap();
    const [one, two] = [await fingerOn(cell(page, index)), await fingerOn(cell(page, stays), 1)];
    for (const finger of [one, two]) await touch("touchStart", finger);
    await touch("touchEnd", one);
    await expect(says(page)).toContainText("Right");
    // It shows where it is, as long as it is there.
    await expect(cell(page, stays)).toHaveAttribute("data-background", "selected");
    await touch("touchMove", { ...two, x: two.x + (two.x < 200 ? 90 : -90) });
    await touch("touchEnd", two);
    await expect(cell(page, stays)).not.toHaveAttribute("data-background", "selected");
    await expect(says(page)).toContainText("Right");
  });

  test("a view that is zoomed in can be made smaller again wherever the player is", async ({ page }) => {
    await openAs(page, "#/learn/x-wing", { progress: { "x-wing": { seen: 1, found: 0 } } });
    const touch = await fingersOn(page);
    for (const _ of [1, 2, 3, 4]) await pressAfterRest(page, "Tip");
    await pressAfterRest(page, "Show me");
    // A board that takes no taps can be looked at from close up.
    const fingers = await Promise.all([30, 50].map((index, id) => fingerOn(cell(page, index), id))) as [Finger, Finger];
    await pinch(touch, fingers, 2);
    await expect.poll(() => zoomOf(page)).toBeGreaterThan(1.3);
    await page.waitForTimeout(420);
    await button(page, "Next one").dispatchEvent("click");
    await expect(page.locator(".lesson-board")).toHaveClass(/is-open/);
    const { width, height } = page.viewportSize()!;
    const apart: [Finger, Finger] = [{ x: width * 0.1, y: height * 0.3, id: 0 }, { x: width * 0.9, y: height * 0.6, id: 1 }];
    await pinch(touch, apart, 0.2);
    await expect.poll(() => zoomOf(page)).toBe(1);
    // From then on, fast thumbs don't zoom in on it.
    await pinch(touch, fingers, 2);
    expect(await zoomOf(page)).toBe(1);
  });

  test("everything works while another finger rests on the screen", async ({ page }) => {
    await openAs(page, "#/learn/x-wing");
    const exercise = exerciseFor("x-wing", 0);
    const { stages: [, { search }, , { cases }] } = exercise.explanation;
    const touch = await fingersOn(page);
    const tap = async (target: Locator) => {
      const [x, y] = await centerOf(target);
      await touch("touchStart", { x, y, id: 1 });
      await touch("touchEnd", { x, y, id: 1 });
    };
    const press = async (name: string) => {
      await page.waitForTimeout(420);
      await tap(button(page, name));
    };
    const [x, y] = await centerOf(title(page));
    await touch("touchStart", { x, y, id: 0 });
    await press("Next");
    for (const found of [[], [0]]) await tap(cell(page, cellFor(search!, exercise, found)));
    await press("Next");
    await tap(button(page, cases[1].name));
    await expect(words(page)).toContainText(cases[1].text);
    await press("Next");
    for (const note of exercise.answer) await tap(cell(page, note.cell));
    await expect(words(page)).toContainText("That's it");
  });

  test("a key takes its press when the finger rolls on it", async ({ page }) => {
    await openAs(page, "#/learn/x-wing", { progress: { "x-wing": { seen: 1, found: 0 } } });
    const touch = await fingersOn(page);
    const [x, y] = await centerOf(key(page, 2));
    await touch("touchStart", { x, y, id: 0 });
    for (const roll of [6, 12, 18, 24]) await touch("touchMove", { x, y: y + roll, id: 0 });
    await touch("touchEnd", { x, y: y + 24, id: 0 });
    await expect(key(page, 2)).toHaveAttribute("aria-pressed", "true");
  });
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
  // The same words for a note of the pattern itself, as anything else would show where it is.
  await expect(says(page)).toHaveText(/^The pattern doesn't rule out this \d\.$/);
  await pressAfterRest(page, "See why");
  await expect(says(page)).toHaveText(/^Say it goes this way\. Then this \d is (right|still possible)\.$/);
  await pressAfterRest(page, "Back to it");
  await expect(cell(page, stays)).toHaveAccessibleName(`${cellName(stays)}: notes ${digitsIn(board.candidates[stays]).join(" ")}`);

  await pressAfterRest(page, "Tip");
  await expect(words(page)).toContainText(stages[0].text);
  await pressAfterRest(page, "Tip");
  await expect(words(page)).toContainText(stages[1].text);
  await pressAfterRest(page, "Tip");
  await expect(words(page)).toContainText(stages[2].text);
  await pressAfterRest(page, "Tip");
  await expect(words(page)).toContainText("Tap what is crossed out both ways.");
  await pressAfterRest(page, "Show me");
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
  await expect(words(page)).toContainText("What can you cross out here?");
  const exercise = exerciseIn("mix", { progress });
  const name = exercise.technique === "x-wing" ? "X-Wing" : "XY-Wing";
  await expect(page.locator(".lesson")).not.toContainText(name);
  await pressAfterRest(page, "Tip");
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
  const learned = { progress: { "x-wing": { seen: 1, found: 1 } } };
  await openAs(page, "#/learn/x-wing", learned);
  const { answer } = exerciseIn("x-wing", learned);
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cell(page, 40)).toBeFocused();
  await page.keyboard.press(String(answer[0].digit));
  await expect(key(page, answer[0].digit)).toHaveAttribute("aria-pressed", "true");
  let [row, column] = [4, 4];
  for (const { cell: index } of answer) {
    for (; row > rowOf(index); row--) await page.keyboard.press("ArrowUp");
    for (; row < rowOf(index); row++) await page.keyboard.press("ArrowDown");
    for (; column > columnOf(index); column--) await page.keyboard.press("ArrowLeft");
    for (; column < columnOf(index); column++) await page.keyboard.press("ArrowRight");
    await expect(cell(page, index)).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(words(page)).toContainText("The third one comes in mixed practice.");
  await expect(button(page, "Next: Skyscraper")).toBeFocused();
  await page.waitForTimeout(420);
  await page.keyboard.press("Enter");
  await expect(title(page)).toHaveText("Skyscraper");
  await page.waitForTimeout(420);
  await page.keyboard.press("Enter");
  await expect(page.locator(".lesson-place")).toHaveText("2 of 5");
});

test("a key that is held down goes one step", async ({ page }) => {
  await openAs(page, "#/learn/x-wing");
  await button(page, "Next").focus();
  await page.waitForTimeout(420);
  await page.keyboard.down("Enter");
  for (const _ of [1, 2]) {
    await page.waitForTimeout(420);
    await page.keyboard.down("Enter");
  }
  await page.keyboard.up("Enter");
  await expect(page.locator(".lesson-place")).toHaveText("2 of 5");
});

test("the keyboard focus moves on when what has it goes away", async ({ page }) => {
  await openAs(page, "#/learn/xy-wing");
  const press = async (name: string) => {
    await button(page, name).focus();
    await page.waitForTimeout(420);
    await page.keyboard.press("Enter");
  };
  await press("Next");
  await expect(page.locator(".lesson-place")).toHaveText("2 of 5");
  // There is nothing before the first step, so its button for that is off.
  await press("Back");
  await expect(page.locator(".lesson-place")).toHaveText("1 of 5");
  await expect(button(page, "Next")).toBeFocused();
  await press("Next");
  const exercise = exerciseFor("xy-wing", 0);
  const { stages } = exercise.explanation;
  await cell(page, 40).focus();
  await find(page, stages[1].search!, exercise);
  await expect(button(page, "Next")).toBeFocused();
  for (const _ of stages.slice(2)) await press("Next");
  await press("Show me");
  await press("Practice");

  // The digit keys go when the cases come. In between, the arrow keys go on from the same cell.
  await expect(button(page, "Practice")).toHaveCount(0);
  await cell(page, 40).focus();
  await page.keyboard.press("ArrowDown");
  await expect(cell(page, 49)).toBeFocused();
  await page.waitForTimeout(420);
  await page.keyboard.press("h");
  await expect(words(page)).toContainText("Look only at the cells with two notes.");
  await page.keyboard.press("ArrowRight");
  await expect(cell(page, 50)).toBeFocused();
  await key(page, 5).focus();
  for (const _ of stages.slice(1)) await page.keyboard.press("h");
  await expect(words(page)).toContainText("Tap what is crossed out both ways.");
  await expect(button(page, "Show me")).toBeFocused();
});

test("a second tap on the last answer doesn't skip what it shows", async ({ page }) => {
  await openAs(page, "#/learn/x-wing", { progress: { "x-wing": { seen: 1, found: 0 } } });
  for (const _ of [1, 2, 3, 4]) await pressAfterRest(page, "Tip");
  const { x, y, width, height } = (await button(page, "Show me").boundingBox())!;
  await pressAfterRest(page, "Show me");
  await page.touchscreen.tap(x + width * 0.75, y + height / 2);
  await expect(words(page)).toContainText("Here it is");
  await page.waitForTimeout(420);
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

test.describe("on a small screen", () => {
  test.skip(({ viewport }) => viewport!.width > 600, "These set the size themselves, so one device is enough");

  for (const [i, part] of [LESSONS.slice(0, 7), LESSONS.slice(7, 14), LESSONS.slice(14)].entries()) {
    test(`every walkthrough can be followed and fits (part ${i + 1})`, async ({ page }) => {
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
            await pressAfterRest(page, "Next");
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
        await pressAfterRest(page, "Show me");
        await expect(words(page)).toContainText(`Here it is ${result.text}`);
        await expectToFit(page);
      }
    });
  }

  test("practice fits an iPhone SE in Safari, whatever it says", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 553 });
    const progress = Object.fromEntries(LESSONS.map((lesson) => [lesson, { seen: 9, found: 2 }]));
    const courses: Course[] = ["mix", "x-wing", "simple-coloring", "xy-chain", "unique-rectangle"];
    await openAs(page, "#/learn", { progress, last: "x-wing" });
    for (const course of courses) {
      await page.goto(`./#/learn/${course}`);
      const exercise = exerciseIn(course, { progress, last: "x-wing" });
      const { board } = exercise;
      await expectToFit(page);
      const stay = CELLS.flatMap((index) => digitsIn(board.candidates[index]).map((digit) => ({ cell: index, digit }))).find((note) => !canGo(exercise, note))!;
      await key(page, stay.digit).tap();
      await expectToFit(page);
      await cell(page, stay.cell).tap();
      await expect(says(page)).toContainText("rule out this");
      await expectToFit(page);
      while (await button(page, "Tip").isVisible()) {
        await pressAfterRest(page, "Tip");
        await expectToFit(page);
      }
      await pressAfterRest(page, "Show me");
      await expect(words(page)).toContainText("Here it is");
      await expectToFit(page);
    }
  });

  test("large text stays within keys, buttons and header, and new words come into view", async ({ page }) => {
    /** The texts that don't fit into what they are on. */
    const tooLarge = () => page.evaluate(() => {
      const rectOf = (element: Element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect();
      };
      return [...document.querySelectorAll(".lesson-header, .lesson-key, .lesson-button, .lesson-cases button")].filter((element) => {
        const [inner, outer] = [rectOf(element), element.getBoundingClientRect()];
        // Letters have a little room above and below, which may stick out.
        return inner.top < outer.top - 2 || inner.bottom > outer.bottom + 2 || inner.left < outer.left || inner.right > outer.right;
      }).map((element) => element.textContent);
    });
    const exercise = exerciseFor("two-string-kite", 0);
    const { stages } = exercise.explanation;
    for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await openAs(page, "#/learn/two-string-kite");
      await page.evaluate(() => void (document.documentElement.style.fontSize = "200%"));
      expect(await tooLarge()).toEqual([]);
      await words(page).evaluate((element) => element.scrollTo(0, element.scrollHeight));
      await pressAfterRest(page, "Next");
      await expect(words(page)).toContainText(stages[1].search!.ask(0));
      expect(await words(page).evaluate(({ scrollTop }) => scrollTop)).toBe(0);
      await cell(page, cellFor(stages[1].search!, exercise, [], true)).tap();
      await expect(words(page).locator(".lesson-reply")).toBeInViewport({ ratio: 0.9 });
      await find(page, stages[1].search!, exercise);
      await pressAfterRest(page, "Next");
      await expect(page.locator(".lesson-cases")).toBeVisible();
      expect(await tooLarge()).toEqual([]);
      await pressAfterRest(page, "Next");
      await pressAfterRest(page, "Show me");
      await pressAfterRest(page, "Practice");
      await expect(page.locator(".lesson-key")).toHaveCount(9);
      expect(await tooLarge()).toEqual([]);
      await page.evaluate((key) => localStorage.removeItem(key), LEARNING_KEY);
      await page.goto("about:blank");
    }
  });

  test("a reply that is too long for its place in large text shows its start", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openAs(page, "#/learn/naked-triple");
    await page.evaluate(() => void (document.documentElement.style.fontSize = "200%"));
    const { board, explanation: { stages } } = exerciseFor("naked-triple", 0);
    const replyTo = (index: Cell) => stages[1].search!.objection(index, [])?.text ?? "";
    // Two cells with the same one, as a second tap makes nothing new of the words.
    const longest = CELLS.filter((index) => !board.values[index]).sort((a, b) => replyTo(b).length - replyTo(a).length).slice(0, 2);
    expect(replyTo(longest[1])).toBe(replyTo(longest[0]));
    await pressAfterRest(page, "Next");
    for (const index of longest) {
      await cell(page, index).tap();
      await expect(cell(page, index)).toHaveAttribute("data-background", "blocker");
      await expect(words(page).locator(".lesson-reply")).toHaveText(replyTo(index));
      const [reply, place] = await words(page).evaluate((element) =>
        [element.querySelector(".lesson-reply")!, element].map((part) => part.getBoundingClientRect().toJSON() as DOMRect));
      expect(reply.height).toBeGreaterThan(place.height);
      expect(Math.abs(reply.top - place.top)).toBeLessThan(1);
      await words(page).evaluate((element) => element.scrollTo(0, 0));
    }
  });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`learning is accessible and fits in ${colorScheme} mode`, async ({ page }) => {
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
      await page.getByRole("heading", { name: "The basics" }).tap();
      await isFine();

      await page.goto("./#/learn/xy-wing");
      const exercise = exerciseFor("xy-wing", 0);
      await isFine();
      await pressAfterRest(page, "Next");
      const { search } = exercise.explanation.stages[1];
      await cell(page, cellFor(search!, exercise, [], true)).tap();
      await isFine();
      await find(page, search!, exercise);
      await isFine();
      await pressAfterRest(page, "Next");
      await isFine();
      await pressAfterRest(page, "Next");
      await pressAfterRest(page, "Show me");
      await isFine();
      await pressAfterRest(page, "Practice");
      await key(page, exerciseFor("xy-wing", 1).answer[0].digit).tap();
      await isFine();
    });
  }
});
