import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { cellName } from "../src/engine/grid";
import { newGame, place } from "../src/game/game";
import type { Game } from "../src/game/game";
import { samplePuzzle } from "../tests/helpers";

const start = newGame(samplePuzzle);
const solvedBut = (...open: number[]): Game =>
  start.values.reduce<Game>((game, value, cell) => (value || open.includes(cell) ? game : place(game, cell, start.solution[cell], true)), start);

/** Opens a saved game. Puts nothing back on a reload. */
async function open(page: Page, game: Game = start) {
  const saved = JSON.stringify({ version: 1, game, settings: {}, records: {}, stock: { easy: { ...samplePuzzle, id: "next" } } });
  await page.addInitScript((value) => {
    if (localStorage.getItem("sudoku") === null) localStorage.setItem("sudoku", value);
  }, saved);
  await page.goto("./#/play");
  await expect(page.getByRole("grid")).toBeVisible();
}

const cell = (page: Page, index: number) => page.getByRole("gridcell", { name: `${cellName(index)}:` });
const key = (page: Page, digit: number) => page.getByRole("button", { name: new RegExp(`^${digit}, `) });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const reads = (page: Page, index: number, text: string) =>
  expect(cell(page, index)).toHaveAccessibleName(`${cellName(index)}: ${text}`);

async function centerOf(target: Locator) {
  const { x, y, width, height } = (await target.boundingBox())!;
  return [x + width / 2, y + height / 2] as const;
}
async function longPress(page: Page, target: Locator) {
  await page.mouse.move(...(await centerOf(target)));
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
}
async function drag(page: Page, from: Locator, to: Locator) {
  await page.mouse.move(...(await centerOf(from)));
  await page.mouse.down();
  await page.mouse.move(...(await centerOf(to)), { steps: 5 });
  await page.mouse.up();
}

test.use({ serviceWorkers: "block" });

test("a tap that slips over the edge of a cell still picks just that cell", async ({ page }) => {
  await open(page);
  const { x, y, width, height } = (await cell(page, 2).boundingBox())!;
  await page.mouse.move(x + width * 0.9, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 1.15, y + height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByRole("gridcell", { selected: true })).toHaveCount(1);
  await key(page, 4).tap();
  await reads(page, 2, "4");
});

test("a tap on the board counts while the other thumb still rests on a key", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can send two touches at once");
  await open(page);
  const devtools = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchEnd", points: (readonly [number, number])[]) =>
    devtools.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await cell(page, 2).tap();
  const [thumb, tap] = [await centerOf(key(page, 4)), await centerOf(cell(page, 3))];
  await touch("touchStart", [thumb]);
  await touch("touchStart", [thumb, tap]);
  await touch("touchEnd", [thumb]);
  await touch("touchEnd", []);
  await expect(cell(page, 3)).toHaveAttribute("aria-selected", "true");
});

test("goes home when there is no game", async ({ page }) => {
  await page.goto("./#/play");
  await expect(page).toHaveURL(/#\/$/);
});

test("places a digit by touch, and undoes and redoes it", async ({ page }) => {
  await open(page);
  await cell(page, 2).tap();
  await key(page, 4).tap();
  await reads(page, 2, "4");
  await button(page, "Undo").tap();
  await reads(page, 2, "empty");
  await button(page, "Redo").tap();
  await reads(page, 2, "4");
});

test("writes notes in notes mode", async ({ page }) => {
  await open(page);
  await button(page, "Notes").click();
  await cell(page, 2).click();
  await key(page, 1).click();
  await key(page, 4).click();
  await reads(page, 2, "notes 1 4");
  await expect(key(page, 4)).toHaveAttribute("aria-pressed", "true");
  await key(page, 1).click();
  await reads(page, 2, "notes 4");
  await key(page, 5).click();
  await expect(page.getByText("There is already a 5 in line with this cell.")).toBeVisible();
});

test("writes one note with a long press and stays in digit mode", async ({ page }) => {
  await open(page);
  await cell(page, 2).click();
  await longPress(page, key(page, 4));
  await reads(page, 2, "notes 4");
  await expect(button(page, "Digits")).toHaveAttribute("aria-pressed", "true");
});

test("does nothing when the finger slides off a key", async ({ page }) => {
  await open(page);
  await cell(page, 2).click();
  await drag(page, key(page, 4), key(page, 1));
  await page.waitForTimeout(500);
  await reads(page, 2, "empty");
});

test("notes a digit in several cells at once", async ({ page }) => {
  await open(page);
  await drag(page, cell(page, 11), cell(page, 9));
  await expect(page.getByText("2 cells selected. Digits go in as notes.")).toBeVisible();
  await key(page, 2).click();
  await reads(page, 10, "notes 2");
  await reads(page, 11, "notes 2");
  await reads(page, 9, "6, given");
});

test("takes a digit in hand to place it or to note it in many cells", async ({ page }) => {
  await open(page);
  await key(page, 4).click();
  await expect(page.getByText("4 in hand. Tap cells to place it.")).toBeVisible();
  await cell(page, 2).click();
  await reads(page, 2, "4");

  await button(page, "Notes").click();
  await key(page, 2).click();
  await drag(page, cell(page, 10), cell(page, 11));
  await reads(page, 10, "notes 2");
  await reads(page, 11, "notes 2");
  await button(page, "Undo").click();
  await reads(page, 10, "empty");
  await reads(page, 11, "empty");
});

test("shows a tip step by step and carries it out", async ({ page }) => {
  await open(page, solvedBut(2, 40));
  const board = page.getByRole("grid");
  const before = await board.boundingBox();
  await button(page, "Tip").click();
  await expect(page.getByRole("heading", { name: "Last Cell" })).toBeVisible();
  await expect(page.getByRole("link", { name: "How this works" })).toBeHidden();
  await button(page, "Show me").click();
  expect(await board.boundingBox()).toEqual(before);

  await page.getByRole("link", { name: "How this works" }).click();
  await expect(page).toHaveURL(/#\/guide\/full-house$/);
  await page.goBack();
  await page.getByRole("button", { name: /^Place the/ }).click();
  await expect(page.getByRole("heading", { name: "Last Cell" })).toBeHidden();
  await expect(page.getByRole("gridcell", { name: /empty$/ })).toHaveCount(1);
});

test("plays from a keyboard", async ({ page }) => {
  await open(page);
  const { keyboard } = page;
  await cell(page, 0).click();
  await keyboard.press("ArrowRight");
  await keyboard.press("ArrowRight");
  await expect(cell(page, 2)).toBeFocused();
  await keyboard.press("Digit4");
  await reads(page, 2, "4");
  await keyboard.press("Backspace");
  await keyboard.press("Shift+Digit4");
  await reads(page, 2, "notes 4");
  await keyboard.press("n");
  await keyboard.press("Numpad1");
  await reads(page, 2, "notes 1 4");
  await keyboard.press("Control+z");
  await reads(page, 2, "notes 4");
  await keyboard.press("Control+Shift+z");
  await reads(page, 2, "notes 1 4");
  await keyboard.press("Shift+ArrowRight");
  await expect(page.getByRole("gridcell", { selected: true })).toHaveCount(2);

  await keyboard.press("h");
  await keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "How this works" })).toBeVisible();
  await keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "How this works" })).toBeHidden();
  await expect(button(page, "Tip")).toBeVisible();
});

test("shows the result after the last digit and starts the next game", async ({ page }) => {
  await open(page, solvedBut(40));
  await cell(page, 40).click();
  await key(page, 5).click();
  const result = page.getByRole("dialog", { name: "Solved" });
  await expect(result).toContainText("Best time");
  await expect(result).toContainText("Tips used0");
  await result.getByRole("button", { name: "New Easy game" }).click();
  await expect(result).toBeHidden();
  await reads(page, 40, "empty");
  await expect(page.getByRole("timer")).toHaveText("0:01");
});

test("keeps the game through a reload", async ({ page }) => {
  await open(page, { ...start, elapsed: 65_000 });
  await cell(page, 2).click();
  await key(page, 4).click();
  await page.reload();
  await reads(page, 2, "4");
  await expect(page.getByRole("timer")).toHaveText(/^1:0\d$/);
  await button(page, "Undo").click();
  await reads(page, 2, "empty");
});

test("asks before it restarts the puzzle", async ({ page }) => {
  await open(page, solvedBut(2, 40));
  await button(page, "More").click();
  await button(page, "Restart puzzle").click();
  await button(page, "Keep playing").click();
  await reads(page, 3, "6");
  await button(page, "More").click();
  await button(page, "Restart puzzle").click();
  await button(page, "Restart").click();
  await reads(page, 3, "empty");
});
