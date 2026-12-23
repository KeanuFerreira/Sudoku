import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { fillNotes, newGame, place } from "../src/game/game";
import type { Game } from "../src/game/game";
import { samplePuzzle } from "../tests/helpers";

const hardPuzzle = { ...samplePuzzle, id: "hard", difficulty: "hard" as const };

/** A game with 24 of its 51 empty cells filled, 12:34 in. */
function unfinishedGame(): Game {
  const start = fillNotes(newGame(hardPuzzle));
  const toFill = start.values.flatMap((value, cell) => (value ? [] : [cell])).slice(0, 24);
  const game = toFill.reduce((next, cell) => place(next, cell, start.solution[cell], true), start);
  return { ...game, elapsed: 754_000 };
}

interface Seed {
  game?: Game;
  stock?: object;
  records?: object;
}

/** Opens the app as if it had been used before. Puts nothing back on a reload. */
async function open(page: Page, hash: string, { game, stock = {}, records = {} }: Seed = {}) {
  const saved = JSON.stringify({ version: 1, game: game ?? null, settings: {}, records, stock });
  await page.addInitScript((value) => {
    if (localStorage.getItem("sudoku") === null) localStorage.setItem("sudoku", value);
  }, saved);
  await page.goto(`./${hash}`);
}

const savedGame = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("sudoku")!).game?.puzzle.id);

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
