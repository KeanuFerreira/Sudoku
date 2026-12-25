import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { fillNotes, newGame, place } from "../src/game/game";
import type { Game } from "../src/game/game";
import { samplePuzzle } from "../tests/helpers";
import { open, savedIn } from "./open";

const hardPuzzle = { ...samplePuzzle, id: "hard", difficulty: "hard" as const };

/** A game with 24 of its 51 empty cells filled, 12:34 in. */
function unfinishedGame(): Game {
  const start = fillNotes(newGame(hardPuzzle));
  const toFill = start.values.flatMap((value, cell) => (value ? [] : [cell])).slice(0, 24);
  const game = toFill.reduce((next, cell) => place(next, cell, start.solution[cell], true), start);
  return { ...game, elapsed: 754_000 };
}

const savedGame = async (page: Page) => (await savedIn(page)).game?.puzzle.id;

test.describe("home", () => {
  test.use({ serviceWorkers: "block" });

  test("continues the unfinished game", async ({ page }) => {
    await open(page, "#/", { game: unfinishedGame() });
    const card = page.getByRole("link", { name: /Hard.*Continue/ });
    await expect(card).toContainText("47% filled, 12:34");
    await card.click();
    await expect(page).toHaveURL(/#\/play$/);
  });

  test("starts a puzzle that is ready without a busy look", async ({ page }) => {
    await open(page, "#/", { stock: { easy: samplePuzzle }, records: { easy: { solved: 2, best: 272_000 } } });
    const easy = page.getByRole("button", { name: /^Easy/ });
    await expect(easy).toContainText("Best 4:32");
    await easy.click();
    await expect(page).toHaveURL(/#\/play$/);
    expect(await savedGame(page)).toBe("sample");
  });

  test("asks before it replaces the unfinished game", async ({ page }) => {
    await open(page, "#/", { game: unfinishedGame(), stock: { easy: samplePuzzle } });
    const easy = page.getByRole("button", { name: /^Easy/ });
    const dialog = page.getByRole("dialog", { name: "Start a new Easy game?" });

    await easy.click();
    await expect(dialog).toContainText("Your Hard game is 47% done.");
    await dialog.getByRole("button", { name: "Keep my game" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("link", { name: /Hard.*Continue/ })).toBeVisible();
    expect(await savedGame(page)).toBe("hard");

    await easy.click();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await savedGame(page)).toBe("hard");

    await easy.click();
    await dialog.getByRole("button", { name: "Start new game" }).click();
    await expect(page).toHaveURL(/#\/play$/);
    expect(await savedGame(page)).toBe("sample");
  });

  test("cancels a puzzle that is still being made", async ({ page }) => {
    await page.route(/generate\.worker/, () => {}); // Never answers.
    await open(page, "#/");
    await page.getByRole("button", { name: /^Master/ }).click();
    await expect(page.getByText("Making a puzzle", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByText("Making a puzzle", { exact: true })).toBeHidden();
    await expect(page.getByRole("button", { name: "Try again" })).toBeHidden();
    await expect(page).toHaveURL(/#\/$/);
  });

  test("offers to try again when making a puzzle fails", async ({ page }) => {
    await page.route(/generate\.worker/, (route) => route.abort());
    await open(page, "#/");
    await page.getByRole("button", { name: /^Master/ }).click();
    await expect(page.getByRole("button", { name: /Could not make a puzzle/ })).toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: /Could not make a puzzle/ })).toBeVisible();
  });

  test("the install card can be dismissed for good", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, "platform", { value: "MacIntel" }));
    await page.addInitScript(() => Object.defineProperty(navigator, "maxTouchPoints", { value: 5 }));
    await open(page, "#/");
    const card = page.getByRole("region", { name: "Add Sudoku to your Home Screen" });
    await expect(card).toContainText("Tap Share");
    await card.getByRole("button", { name: "Hide this" }).click();
    await expect(card).toBeHidden();
    await page.reload();
    await expect(page.getByRole("button", { name: /^Easy/ })).toBeVisible();
    await expect(card).toBeHidden();
  });

  test("the install button uses the browser's own offer", async ({ page }) => {
    await open(page, "#/settings");
    await page.evaluate(() => {
      const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => void (document.title = "Offered"),
      });
      window.dispatchEvent(offer);
    });
    await page.getByRole("link", { name: "Home" }).click();
    await page.getByRole("button", { name: "Install", exact: true }).click();
    await expect(page).toHaveTitle("Offered");
    await expect(page.getByRole("region", { name: "Install Sudoku" })).toBeHidden();
  });
});

test.describe("between the home page and the game", () => {
  test.use({ serviceWorkers: "block" });

  // Everything that moves stops as soon as it starts, and is counted.
  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      const counted = Object.assign(window, { movements: 0 });
      const { animate } = Element.prototype;
      Element.prototype.animate = function (...effect) {
        counted.movements++;
        const movement = animate.apply(this, effect);
        movement.pause();
        movement.currentTime = 0;
        return movement;
      };
    }));
  const movements = (page: Page) => page.evaluate(() => (window as unknown as { movements: number }).movements);
  const goOnTo = (page: Page, time: number) =>
    page.evaluate((to) => document.getAnimations().forEach((movement) => (movement.currentTime = to)), time);
  const finish = (page: Page) => page.evaluate(() => document.getAnimations().forEach((movement) => movement.finish()));

  const placeOf = async (board: Locator) => (await board.boundingBox())!;
  async function expectAt(board: Locator, { x, y, width }: { x: number; y: number; width: number }) {
    const now = await placeOf(board);
    expect(Math.max(Math.abs(now.x - x), Math.abs(now.y - y), Math.abs(now.width - width))).toBeLessThan(1);
  }

  test("the board grows out of its card and shrinks back into it, and can be used on the way", async ({ page }) => {
    await open(page, "#/", { game: unfinishedGame() });
    const card = page.getByRole("link", { name: /Hard.*Continue/ });
    const board = page.locator(".play-board");
    const small = await placeOf(page.locator(".home-picture .board"));
    await card.click();
    await expect(board).toBeVisible();
    await expectAt(board, small);

    await goOnTo(page, 80);
    const between = await placeOf(board);
    expect(between.width).toBeGreaterThan(small.width + 20);
    for (const name of [/^row 9, column 8:/i, /^row 2, column 1:/i]) {
      await page.getByRole("gridcell", { name }).click();
      await expect(page.getByRole("gridcell", { name })).toHaveAttribute("aria-selected", "true");
    }
    // A finger that rests means one cell, although others pass by under it.
    const cell = page.getByRole("gridcell", { name: /^row 9, column 8:/i });
    const { x, y, width, height } = await placeOf(cell);
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await goOnTo(page, 160);
    await page.mouse.move(x + width / 2 + 1, y + height / 2);
    await page.mouse.up();
    await expect(cell).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("[aria-selected=true]")).toHaveCount(1);
    await finish(page);
    const large = await placeOf(board);
    expect(large.width).toBeGreaterThan(between.width + 20);

    // It hasn't left its place yet when the player already goes back to it.
    const home = page.getByRole("link", { name: "Home" });
    await home.click();
    await expect(card).toBeInViewport();
    await expectAt(board, large);
    await card.click();
    await expect(home).toBeVisible();
    await expect(board).toHaveCount(1);
    await expectAt(board, small);
    await finish(page);

    await home.click();
    await expect(card).toBeInViewport();
    await goOnTo(page, 319);
    await expectAt(board, small);
    await finish(page);
    await expect(board).toHaveCount(0);
  });

  test("nothing moves on any other way there, or for a player who wants less motion", async ({ page }) => {
    await open(page, "#/", { game: unfinishedGame(), stock: { easy: samplePuzzle } });
    const home = page.getByRole("link", { name: "Home" });
    const card = page.getByRole("link", { name: /Continue/ });
    // Opened in another tab, or it would be if the test let it.
    await page.evaluate(() => addEventListener("click", (event) => event.preventDefault(), { once: true }));
    await card.click({ modifiers: ["ControlOrMeta"] });
    await page.getByRole("button", { name: /^Easy/ }).click();
    await page.getByRole("button", { name: "Start new game" }).click();
    await expect(home).toBeVisible();
    await page.goBack();
    await expect(card).toContainText("Easy");
    await page.goForward();
    await expect(home).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await home.click();
    await card.click();
    await expect(home).toBeVisible();
    expect(await movements(page)).toBe(0);
  });
});

test.describe("settings", () => {
  test.use({ serviceWorkers: "block" });

  test("a change survives a reload", async ({ page }) => {
    await open(page, "#/settings");
    await page.getByRole("radio", { name: /^Show repeats only/ }).check();
    await page.getByRole("switch", { name: /^Show timer/ }).uncheck();
    await page.reload();
    await expect(page.getByRole("radio", { name: /^Show repeats only/ })).toBeChecked();
    await expect(page.getByRole("switch", { name: /^Show timer/ })).not.toBeChecked();
    await expect(page.getByRole("switch", { name: /^Clear notes/ })).toBeChecked();
  });

  test("the back link leads to where the player came from", async ({ page }) => {
    await open(page, "#/settings", { game: unfinishedGame() });
    await page.getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL(/#\/$/);

    await page.getByRole("link", { name: "Continue" }).click();
    await expect(page).toHaveURL(/#\/play$/);
    await page.evaluate(() => void (location.hash = "#/settings"));
    await page.getByRole("link", { name: "Game" }).click();
    await expect(page).toHaveURL(/#\/play$/);
  });
});

test.describe("the back link of the settings", () => {
  test.use({ serviceWorkers: "block" });
  const back = (page: Page) => page.locator(".settings-back");

  test("leads home after coming back to an app that opened on the settings", async ({ page }) => {
    await open(page, "#/settings");
    await back(page).click();
    await expect(page).toHaveURL(/#\/$/);
    await page.goBack();
    await back(page).click();
    await expect(page.getByRole("button", { name: /^Easy/ })).toBeVisible();
    await expect(page).toHaveURL(/#\/$/);
  });

  test("still names the game after a reload", async ({ page }) => {
    await open(page, "#/play", { game: unfinishedGame() });
    await page.evaluate(() => void (location.hash = "#/settings"));
    await expect(back(page)).toHaveText("Game");
    await page.reload();
    await expect(back(page)).toHaveText("Game");
    await back(page).click();
    await expect(page).toHaveURL(/#\/play$/);
  });
});

test("large text shows the whole name", async ({ page }) => {
  await open(page, "#/");
  const name = page.locator(".home-name");
  for (const [width, text] of [[320, 150], [320, 200], [393, 200]]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate((size) => void (document.documentElement.style.fontSize = `${size}%`), text);
    expect(await name.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test("a tab from the first visit reloads when another tab has updated the app", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright supports service workers in Chromium only");
  await open(page, "#/");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.evaluate(() => Object.assign(window, { isOld: true }));
  await page.evaluate(() => void navigator.serviceWorker.dispatchEvent(new Event("controllerchange")));
  await page.waitForFunction(() => !("isOld" in window));
});

test("opens again without a connection", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "Playwright supports service workers in Chromium only");
  await open(page, "#/settings", { game: unfinishedGame() });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto("./#/");
  await page.reload();
  await expect(page.getByRole("link", { name: /Hard.*Continue/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sudoku", exact: true })).toBeVisible();
});
