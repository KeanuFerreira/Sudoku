import type { Page } from "@playwright/test";

/** Opens the app as if it had been used before. Puts nothing back on a reload. */
export async function open(page: Page, hash: string, saved: object = {}) {
  const text = JSON.stringify({ version: 1, game: null, settings: {}, records: {}, stock: {}, ...saved });
  await page.addInitScript((value) => {
    if (localStorage.getItem("sudoku") === null) localStorage.setItem("sudoku", value);
  }, text);
  await page.goto(`./${hash}`);
}
