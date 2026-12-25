import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { TECHNIQUE_IDS, TECHNIQUES } from "../src/engine/difficulty";
import { newGame } from "../src/game/game";
import { TECHNIQUE_TEXTS } from "../src/ui/guide/content";
import { samplePuzzle } from "../tests/helpers";
import { open } from "./open";

const title = (page: Page) => page.getByRole("heading", { level: 1 });
const follow = (page: Page, hash: string) => page.evaluate((to) => void (window.location.hash = to), hash);

for (const id of TECHNIQUE_IDS) {
  const { name } = TECHNIQUES[id];
  test(`${name} opens from the guide and shows its pattern`, async ({ page }) => {
    await page.goto("/#/guide");
    const row = page.getByRole("link", { name: `${name} ${TECHNIQUE_TEXTS[id].summary}`, exact: true });
    await row.click();
    await expect(title(page)).toHaveText(name);
    const { limit } = TECHNIQUE_TEXTS[id];
    if (limit) await expect(page.getByText(limit)).toBeVisible();

    const marks = page.locator('.board :is(.is-key, .is-removed, [data-background="tip-target"])');
    await expect(page.getByRole("grid")).toBeVisible();
    await expect(marks).toHaveCount(0);
    await page.getByRole("button", { name: "Show the pattern" }).click();
    await expect(marks).not.toHaveCount(0);
    await page.getByRole("button", { name: "Hide the pattern" }).click();
    await expect(marks).toHaveCount(0);

    await page.getByRole("link", { name: "Guide", exact: true }).click();
    await expect(title(page)).toHaveText("Guide");
    await expect(row).toBeInViewport();
  });
}

test("the techniques link to their neighbors", async ({ page }) => {
  await page.goto("/#/guide/full-house");
  const neighbors = page.getByRole("navigation", { name: "More techniques" });
  await expect(neighbors.getByRole("link")).toHaveCount(1);
  await neighbors.getByRole("link", { name: "Hidden Single" }).click();
  await expect(title(page)).toHaveText("Hidden Single");
  await expect(title(page)).toBeInViewport();
  await neighbors.getByRole("link", { name: "Last Cell" }).click();
  await expect(title(page)).toHaveText("Last Cell");
});

test("unknown addresses show the guide", async ({ page }) => {
  await page.goto("/#/guide/no-such-technique");
  await expect(title(page)).toHaveText("Guide");
});

test("a player who comes from a game can go straight back", async ({ page }) => {
  await open(page, "#/play", { game: newGame(samplePuzzle) });
  await follow(page, "#/guide/x-wing");
  await page.getByRole("link", { name: "Guide", exact: true }).click();
  await page.getByRole("link", { name: "Back to your game" }).click();
  await expect(page).toHaveURL(/#\/play$/);
});

test("a player who comes from the home page is not sent to a game", async ({ page }) => {
  await open(page, "#/", { game: newGame(samplePuzzle) });
  await follow(page, "#/guide");
  await expect(title(page)).toHaveText("Guide");
  await expect(page.getByRole("link", { name: "Back to your game" })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the guide is accessible and fits a narrow screen in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 320, height: 568 });
    for (const hash of ["#/guide", "#/guide/skyscraper"]) {
      await page.goto(`/${hash}`);
      if (hash !== "#/guide") await page.getByRole("button", { name: "Show the pattern" }).click();
      // The cast is for types only: the axe package brings its own copy of Playwright's.
      const axe = new AxeBuilder({ page })
        // It reads a cell's notes as one number, "235", and misses that in the label "notes 2 3 5".
        .disableRules("label-content-name-mismatch");
      expect((await axe.analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    }
  });
}

test("the picture of tidied notes is described as it is drawn", async ({ page }) => {
  await page.goto("/#/guide");
  const cells = page.getByRole("img", { name: "Before: a box where five cells have a note for 2" }).locator("[data-cell]");
  const labels = await cells.evaluateAll((all) =>
    all.filter(({ dataset }) => Number(dataset.row) < 3 && Number(dataset.column) > 5).map((cell) => cell.getAttribute("aria-label")));
  expect(labels.filter((label) => /notes .*2/.test(label!))).toHaveLength(5);
});
