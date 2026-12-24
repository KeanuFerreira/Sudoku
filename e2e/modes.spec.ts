import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { cellAt, cellName } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { generateTwist } from "../src/engine/modes/generate";
import { MODE_INFO, MODES, TWIST_MODES } from "../src/engine/modes/modes";
import { fillNotes, newGame } from "../src/game/game";
import { MODE_ADVICE } from "../src/ui/modes/content";
import { randomFrom, samplePuzzle } from "../tests/helpers";
import { open, savedIn } from "./open";

const knight = generateTwist("knight", "easy", randomFrom(1));
const tile = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const pick = (page: Page, name: string) => page.locator(".mode-tile", { hasText: name }).click();
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const cell = (page: Page, index: Cell) => page.getByRole("gridcell", { name: `${cellName(index)}:` });

/** All of it is in view. Safari's rounding can take away a hair. */
const WHOLE = { ratio: 0.99 };

test.use({ serviceWorkers: "block" });

test("a game mode is picked, played and remembered", async ({ page }) => {
  await open(page, "#/", {
    stock: { "knight-easy": knight }, records: { easy: { solved: 1, best: null }, "knight-easy": { solved: 2, best: 272_000 } },
  });
  await expect(tile(page, "Classic")).toBeChecked();
  const easy = page.getByRole("button", { name: /^Easy/ });
  await expect(easy).toContainText("1 solved");

  await pick(page, "Knight");
  await expect(tile(page, "Knight")).toBeChecked();
  await expect(page.getByText(MODE_INFO.knight.rule)).toBeVisible();
  await expect(page.getByText(MODE_INFO.classic.rule)).toBeHidden();
  await expect(easy).toContainText("Best 4:32");

  await easy.click();
  await expect(title(page)).toHaveText("Easy Knight");
  await expect(page.getByText(MODE_INFO.knight.rule)).toBeVisible();
  expect((await savedIn(page)).game.puzzle).toEqual(knight);

  await page.reload();
  await expect(title(page)).toHaveText("Easy Knight");
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByRole("link", { name: /Easy Knight.*Continue/ })).toBeVisible();
  await expect(tile(page, "Knight")).toBeChecked();
});

test("every level is in view, also with a game to go on with", async ({ page }) => {
  await open(page, "#/", { mode: "knight", game: newGame(knight) });
  await expect(page.getByRole("link", { name: /Easy Knight.*Continue/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Master/ })).toBeInViewport(WHOLE);
});

test("the modes can be picked from a keyboard, and each comes into view", async ({ page }) => {
  await open(page, "#/");
  await tile(page, "Classic").focus();
  // To the end and back, as Safari doesn't go on from one end to the other.
  const steps = [
    ...MODES.slice(1).map((mode) => ["ArrowRight", mode] as const),
    ...MODES.slice(0, -1).reverse().map((mode) => ["ArrowLeft", mode] as const),
  ];
  for (const [key, mode] of steps) {
    await page.keyboard.press(key);
    await expect(tile(page, MODE_INFO[mode].name)).toBeChecked();
    await expect(page.locator(".mode-tile.is-chosen")).toBeInViewport(WHOLE);
    await expect(page.getByText(MODE_INFO[mode].rule)).toBeVisible();
  }
});

test("a puzzle for the mode is made on the spot when none is ready", async ({ page }) => {
  await open(page, "#/", { mode: "cages" });
  await page.getByRole("button", { name: /^Easy/ }).click();
  await expect(title(page)).toHaveText("Easy Cages");
  const { game } = await savedIn(page);
  expect(game.puzzle).toMatchObject({ mode: "cages", difficulty: "easy" });
  await expect(page.getByRole("gridcell", { name: /cage 1 with/ }).first()).toBeVisible();
});

test("picking another mode stops the puzzle being made", async ({ page }) => {
  await page.route(/generate\.worker/, () => {}); // Never answers.
  await open(page, "#/");
  await page.getByRole("button", { name: /^Master/ }).click();
  await expect(page.getByText("Making a puzzle", { exact: true })).toBeVisible();
  await pick(page, "Diagonal");
  await expect(page.getByText("Making a puzzle", { exact: true })).toBeHidden();
  await expect(page).toHaveURL(/#\/$/);
});

test("the title brings the rule back", async ({ page }) => {
  await open(page, "#/play", { game: newGame(knight) });
  await page.getByRole("button", { name: "Easy Knight" }).click();
  const dialog = page.getByRole("dialog", { name: "Knight" });
  await expect(dialog).toContainText(MODE_INFO.knight.rule);
  await expect(dialog).toContainText(MODE_ADVICE.knight);
  await dialog.getByRole("button", { name: "Keep playing" }).click();
  await expect(dialog).toBeHidden();

  // A tap beside it closes it too, unlike one on its own edge.
  await page.getByRole("button", { name: "Easy Knight" }).click();
  const { x, y } = (await dialog.boundingBox())!;
  await page.mouse.click(x + 20, y + 5);
  await expect(dialog).toBeVisible();
  await page.mouse.click(x + 20, y - 5);
  await expect(dialog).toBeHidden();
});

test("the longest title and an hour on the clock fit in every header", async ({ page }) => {
  const puzzle = generateTwist("diagonal", "medium", randomFrom(1));
  await open(page, "#/play", { game: { ...newGame(puzzle), elapsed: 3_845_000 } });
  const title = page.getByRole("button", { name: "Medium Diagonal" });
  await expect(title).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [360, 780], [375, 667], [1080, 790], [1133, 744]]) {
    await page.setViewportSize({ width, height });
    const [name, clock, more] = await Promise.all(
      [title, page.getByRole("timer"), page.getByRole("button", { name: "More" })].map(async (part) => (await part.boundingBox())!),
    );
    expect(name.height, `one line at a width of ${width}`).toBe(44);
    expect(clock.x + clock.width).toBeLessThanOrEqual(more.x);
    expect(clock.y + clock.height).toBeLessThanOrEqual(name.y + name.height);
  }
});

for (const mode of ["classic", "diagonal"] as const) {
  test(`large text and page zoom leave the buttons in the header free (${mode})`, async ({ page }) => {
    const puzzle = mode === "classic" ? samplePuzzle : generateTwist(mode, "medium", randomFrom(1));
    await open(page, "#/play", { game: { ...newGame({ ...puzzle, difficulty: "medium" }), elapsed: 3_845_000 } });
    const [home, more] = [page.getByRole("link", { name: "Home" }), page.getByRole("button", { name: "More" })];
    const parts = [home, title(page), page.getByRole("timer"), more, page.getByRole("grid")];
    const views = [[100, 240, 427], [150, 320, 568], [150, 390, 844], [200, 320, 568], [200, 390, 844]];
    // Some browsers round the width of every letter, which can add up to a few pixels.
    const slack = 4;
    await page.evaluate(() => document.fonts.ready);
    for (const [text, width, height] of views) {
      await page.setViewportSize({ width, height });
      await page.evaluate((size) => void (document.documentElement.style.fontSize = `${size}%`), text);
      await expect(more).toBeInViewport(WHOLE);
      const [left, name, clock, right, board] = await Promise.all(parts.map(async (part) => (await part.boundingBox())!));
      for (const { x, width: size } of [name, clock]) {
        expect(x, `${text}% on ${width}`).toBeGreaterThanOrEqual(left.x + left.width - slack);
        expect(x + size, `${text}% on ${width}`).toBeLessThanOrEqual(right.x + slack);
      }
      // Below the title of a twist, the clock comes close to the board.
      if (mode !== "classic") expect(clock.y + clock.height, `${text}% on ${width}`).toBeLessThanOrEqual(board.y);
    }
    // Safari can also enlarge all text whatever the styles say. Then the buttons at least stay on top.
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "";
      document.body.style.setProperty("-webkit-text-size-adjust", "200%");
    });
    await expect(more).toBeInViewport(WHOLE);
    for (const button of [home, more]) await button.click({ trial: true });
  });
}

test("every rule fits in the one line that small phones have for it", async ({ page }) => {
  await open(page, "#/play", { game: newGame(knight) });
  const line = page.locator(".play-status");
  await expect(line).toHaveText(MODE_INFO.knight.rule);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [667, 375]]) {
    await page.setViewportSize({ width, height });
    for (const mode of TWIST_MODES) {
      const { rule } = MODE_INFO[mode];
      const isCut = await line.evaluate((element, text) => {
        element.textContent = text;
        return element.scrollWidth > element.clientWidth;
      }, rule);
      expect(isCut, rule).toBe(false);
    }
  }
});

test("a note that the twist rules out points at the reason", async ({ page }) => {
  const [from, to] = [cellAt(1, 1), cellAt(3, 2)];
  const digit = knight.solution[from];
  await open(page, "#/play", { game: newGame({ ...knight, givens: digit.padStart(from + 1, ".").padEnd(81, ".") }) });
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await cell(page, to).click();
  await page.getByRole("button", { name: new RegExp(`^${digit}, `) }).click();
  await expect(page.getByText(new RegExp(`^An? ${digit} is already a knight's move away\\.$`))).toBeVisible();
  await expect(cell(page, to)).toHaveAccessibleName(`${cellName(to)}: empty`);
});

test("the guide explains every mode", async ({ page }) => {
  await page.goto("/#/guide");
  for (const mode of TWIST_MODES) {
    const { name, rule } = MODE_INFO[mode];
    const entry = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
    await expect(entry).toContainText(`${rule} ${MODE_ADVICE[mode]}`);
  }
});

/** Checks the page as it is, in light and dark. */
async function expectAccessible(page: Page) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    // Keys fade to their new color. On the way there, it can come too close to the color of their text.
    await page.evaluate(() => Promise.all(document.getAnimations().map((fade) => fade.finished)).then(() => {}));
    const axe = new AxeBuilder({ page })
      // It reads a cell's notes as one number, "235", and misses that in the label "notes 2 3 5".
      .disableRules("label-content-name-mismatch");
    expect((await axe.analyze()).violations).toEqual([]);
  }
}

for (const mode of TWIST_MODES) {
  const { name } = MODE_INFO[mode];
  test(`the board of ${name} has its marks and is accessible`, async ({ page }) => {
    const puzzle = generateTwist(mode, "easy", randomFrom(1));
    await open(page, "#/play", { game: fillNotes(newGame(puzzle)) });
    await expect(page.locator(".board")).toHaveAttribute("data-mode", mode);
    // A thermometer has a bulb and a tube, a cage an outline and a sum. A jigsaw only has other lines between its boxes.
    const perClue = { diagonal: 1, windows: 4, jigsaw: 0, knight: 0, even: 1, thermo: 2, dots: 1, cages: 2 }[mode];
    await expect(page.locator(".marks > *")).toHaveCount(perClue * (puzzle.clues?.length ?? 1));
    await expect(page.locator(".box-lines")).toBeVisible();
    await expect(page.locator(".box-lines")).not.toHaveCSS("stroke", "none");
    await expect(page.locator(".box-lines")).toHaveCSS("stroke-width", "2px");
    await expectAccessible(page);
  });
}

test("a board with every color on it and the color pen are accessible", async ({ page }) => {
  const game = fillNotes(newGame(samplePuzzle));
  await open(page, "#/play", { game: { ...game, colors: game.colors.map((_, at) => at % 5) } });
  await page.getByRole("button", { name: "Colors", exact: true }).click();
  await expect(page.getByRole("gridcell", { name: /, purple$/ })).toHaveCount(16);
  await expectAccessible(page);
});

test("the home page with a twist to continue and the rule dialog are accessible", async ({ page }) => {
  await open(page, "#/", { mode: "knight", game: newGame(knight) });
  await expect(tile(page, "Knight")).toBeChecked();
  await expectAccessible(page);
  await page.getByRole("link", { name: /Continue/ }).click();
  await page.getByRole("button", { name: "Easy Knight" }).click();
  await expect(page.getByRole("dialog", { name: "Knight" })).toBeVisible();
  await expectAccessible(page);
});
