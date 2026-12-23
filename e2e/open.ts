import type { Page } from "@playwright/test";
import { KEY } from "../src/game/store";

/** Opens the app as if it had been used before. Puts nothing back on a reload. */
export async function open(page: Page, hash: string, saved: object = {}) {
  const text = JSON.stringify({ version: 1, game: null, settings: {}, records: {}, stock: {}, ...saved });
  await page.addInitScript(([key, value]) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }, [KEY, text]);
  await page.goto(`./${hash}`);
}

/** What the app has saved so far. */
export const savedIn = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), KEY);
