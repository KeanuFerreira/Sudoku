import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { cellAt, cellName } from "../src/engine/grid";
import type { Cell } from "../src/engine/grid";
import { generateTwist } from "../src/engine/modes/generate";
import { MODE_INFO, MODES } from "../src/engine/modes/modes";
import { fillNotes, newGame } from "../src/game/game";
import { MODE_ADVICE, TWIST_MODES } from "../src/ui/modes/content";
import { randomFrom } from "../tests/helpers";
import { open } from "./open";

const knight = generateTwist("knight", "easy", randomFrom(1));
const tile = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const pick = (page: Page, name: string) => page.locator(".mode-tile", { hasText: name }).click();
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const cell = (page: Page, index: Cell) => page.getByRole("gridcell", { name: `${cellName(index)}:` });
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("sudoku")!));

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
  expect((await saved(page)).game.puzzle).toEqual(knight);

  await page.reload();
  await expect(title(page)).toHaveText("Easy Knight");
  await page.getByRole("link", { name: "Home" }).click();
  await expect(page.getByRole("link", { name: /Easy Knight.*Continue/ })).toBeVisible();
  await expect(tile(page, "Knight")).toBeChecked();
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
    await expect(page.locator(".mode-tile.is-chosen")).toBeInViewport({ ratio: 1 });
    await expect(page.getByText(MODE_INFO[mode].rule)).toBeVisible();
  }
});

test("a puzzle for the mode is made on the spot when none is ready", async ({ page }) => {
  await open(page, "#/", { mode: "cages" });
  await page.getByRole("button", { name: /^Easy/ }).click();
  await expect(title(page)).toHaveText("Easy Cages");
  const { game } = await saved(page);
  expect(game.puzzle).toMatchObject({ mode: "cages", difficulty: "easy" });
  await expect(page.getByRole("gridcell", { name: /cage of/ }).first()).toBeVisible();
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
    const axe = new AxeBuilder({ page })
      // It reads a cell's notes as one number, "235", and misses that in the label "notes 2 3 5".
      .disableRules("label-content-name-mismatch");
    expect((await axe.analyze()).violations).toEqual([]);
  }
}

for (const mode of TWIST_MODES) {
  const { name } = MODE_INFO[mode];
  test(`the board of ${name} is accessible`, async ({ page }) => {
    await open(page, "#/play", { game: fillNotes(newGame(generateTwist(mode, "easy", randomFrom(1)))) });
    await expect(page.getByRole("grid")).toBeVisible();
    await expectAccessible(page);
  });
}

test("the home page with a twist to continue and the rule dialog are accessible", async ({ page }) => {
  await open(page, "#/", { mode: "knight", game: newGame(knight) });
  await expect(tile(page, "Knight")).toBeChecked();
  await expectAccessible(page);
  await page.getByRole("link", { name: /Continue/ }).click();
  await page.getByRole("button", { name: "Easy Knight" }).click();
  await expect(page.getByRole("dialog", { name: "Knight" })).toBeVisible();
  await expectAccessible(page);
});
