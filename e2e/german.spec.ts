import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { CELLS, digitsIn } from "../src/engine/grid";
import { LESSONS } from "../src/engine/learn/chapters";
import { canGo, exerciseFor } from "../src/engine/learn/exercise";
import type { Exercise } from "../src/engine/learn/exercise";
import type { Search } from "../src/engine/learn/explain/stage";
import { TWIST_MODES } from "../src/engine/modes/modes";
import { generateTwist } from "../src/engine/modes/generate";
import { randomFrom } from "../tests/helpers";
import { newGame } from "../src/game/game";
import { LEARNING_KEY } from "../src/game/learning";
import { open } from "./open";

// The browser is German here, but the tests themselves run in English. So they find things by what they are, not by what they say.
test.use({ locale: "de-DE", serviceWorkers: "block" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);

/** What sticks out of the screen, or out of what it is on. */
const sticksOut = (page: Page) => page.evaluate(() => {
  const parts = [...document.querySelectorAll("button, h1, .play-status, header a, nav a")].filter((element) => {
    const letters = document.createRange();
    letters.selectNodeContents(element);
    const [inner, outer] = [letters.getBoundingClientRect(), element.getBoundingClientRect()];
    if (!outer.width || element.closest(".mode-tiles, [hidden]")) return false;
    // The keys above the digits have nothing around them, so a long word may use the room beside its short neighbors.
    if (element.matches(".play-action")) {
      return [...element.parentElement!.children].some((other) => {
        if (other === element) return false;
        letters.selectNodeContents(other);
        const next = letters.getBoundingClientRect();
        const isBeside = next.top < inner.bottom && next.bottom > inner.top;
        return isBeside && next.left < inner.right + 2 && next.right > inner.left - 2;
      });
    }
    return element.scrollWidth > element.clientWidth + 1 || inner.width > outer.width + 1;
  }).map((element) => element.textContent!);
  return document.documentElement.scrollWidth > innerWidth ? [...parts, "the page"] : parts;
});

test("a German device gets the app in German", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, "#/");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await page.evaluate(() => document.fonts.ready);
  for (const [hash, text] of [["#/", "Leicht"], ["#/settings", "Einstellungen"], ["#/learn", "Lernen"], ["#/guide", "Anleitung"]]) {
    await page.goto(`./${hash}`);
    await expect(page.getByText(text).first()).toBeVisible();
    expect(await sticksOut(page), hash).toEqual([]);
  }
});

test("the settings switch the language, and back to the device's", async ({ page }) => {
  const choose = (name: string) => page.getByRole("radio", { name }).click();
  const html = page.locator("html");
  const game = newGame(generateTwist("knight", "easy", randomFrom(1)));
  await open(page, "#/play", { game });
  await page.evaluate(() => void (location.hash = "#/settings"));
  await expect(page.getByRole("radio", { name: "Wie das Gerät" })).toBeChecked();

  await choose("English");
  await expect(html).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "English", exact: true })).toBeChecked();
  await page.reload();
  await expect(html).toHaveAttribute("lang", "en");
  // The game and the way back to it are still there.
  await page.locator(".settings-back", { hasText: "Game" }).click();
  await expect(page.locator(".board")).toHaveAttribute("data-mode", "knight");
  await expect(button(page, "More")).toBeVisible();

  await page.evaluate(() => void (location.hash = "#/settings"));
  await choose("Same as device");
  await expect(html).toHaveAttribute("lang", "de");
  await expect(page.getByRole("radio", { name: "Wie das Gerät" })).toBeChecked();
});

test.describe("in another language", () => {
  test.use({ locale: "fr-FR" });
  test("the app is in English", async ({ page }) => {
    await open(page, "#/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("button", { name: /^Easy/ })).toBeVisible();
  });
});

test("every twist fits on small phones", async ({ page }) => {
  await open(page, "#/");
  for (const mode of TWIST_MODES) {
    const puzzle = generateTwist(mode, "medium", randomFrom(1));
    await page.evaluate((game) => {
      const key = Object.keys(localStorage)[0];
      localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), game }));
    }, { ...newGame(puzzle), elapsed: 3_845_000 });
    await page.goto("about:blank");
    await page.goto("./#/play");
    await expect(page.locator(".board")).toHaveAttribute("data-mode", mode);
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[320, 568], [360, 780], [667, 375]]) {
      await page.setViewportSize({ width, height });
      expect(await sticksOut(page), `${mode} on ${width}`).toEqual([]);
      const [name, clock, more] = await Promise.all(
        [page.locator(".play-title"), page.getByRole("timer"), button(page, "Mehr")].map(async (part) => (await part.boundingBox())!),
      );
      expect(name.height, `${mode} on ${width}`).toBe(44);
      expect(clock.x + clock.width).toBeLessThanOrEqual(more.x);
      expect(name.x + name.width).toBeLessThanOrEqual(more.x);
    }
  }
});

test("Ziffer, Notiz and Farbe fit beside each other, also in large text", async ({ page }) => {
  await open(page, "#/play", { game: newGame(generateTwist("knight", "easy", randomFrom(1))) });
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [375, 667], [568, 320], [667, 375], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    for (const text of [100, 200]) {
      await page.evaluate((size) => void (document.documentElement.style.fontSize = `${size}%`), text);
      for (const name of ["Ziffer", "Notiz", "Farbe"]) {
        await button(page, name).click();
        const room = await button(page, name).evaluate((element) => {
          const letters = document.createRange();
          letters.selectNodeContents(element);
          return element.clientWidth - letters.getBoundingClientRect().width;
        });
        expect.soft(room, `${name} on ${width} by ${height} with text at ${text}%`).toBeGreaterThanOrEqual(0);
      }
    }
  }
});

test.describe("lessons on a small screen", () => {
  test.skip(({ viewport }) => viewport!.width > 600, "These set the size themselves, so one device is enough");

  /** A cell that brings a search further, or, for a wrong tap, one that has a note but isn't it. */
  const cellFor = (search: Search, { board }: Exercise, found: number[], isWrong = false) => CELLS.find((cell) => {
    if (board.values[cell]) return false;
    return isWrong
      ? !!search.objection(cell, found)
      : search.targets.some((cells, i) => !found.includes(i) && cells.includes(cell)) && !search.objection(cell, found);
  })!;

  /** Nothing in a lesson scrolls, whatever it says. */
  async function expectToFit(page: Page, where: string) {
    const [over, text] = await page.evaluate(() => {
      const words = document.querySelector<HTMLElement>(".lesson-words")!;
      const { scrollHeight, scrollWidth } = document.documentElement;
      return [Math.max(words.scrollHeight - words.clientHeight, scrollHeight - innerHeight, scrollWidth - innerWidth), words.innerText] as const;
    });
    expect.soft(over, `${where}: ${text}`).toBeLessThanOrEqual(0);
    expect.soft(await sticksOut(page), where).toEqual([]);
  }

  /** The buttons rest for a moment after a press, an answer or a new page. */
  async function pressAfterRest(page: Page, name: string) {
    await page.waitForTimeout(420);
    await button(page, name).tap();
  }

  for (const [i, part] of [LESSONS.slice(0, 7), LESSONS.slice(7, 14), LESSONS.slice(14)].entries()) {
    test(`every walkthrough can be followed and fits (part ${i + 1})`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await open(page, "#/learn");
      for (const lesson of part) {
        await page.goto(`./#/learn/${lesson}`);
        const exercise = exerciseFor(lesson, 0);
        const { stages } = exercise.explanation;
        const place = page.locator(".lesson-place");
        for (const [i, { search, cases }] of stages.entries()) {
          const at = `${i + 1} von ${stages.length + 1}`;
          await expect(place).toHaveText(at);
          await expectToFit(page, `${lesson} ${at}`);
          if (!search) {
            for (let nth = 1; nth < Math.min(cases.length, 3); nth++) {
              const others = page.locator(".lesson-cases button");
              await (cases.length > 3 ? page.locator(".lesson-cases.is-many") : others.nth(nth)).tap();
              await expectToFit(page, `${lesson} ${at}, case ${nth + 1}`);
            }
            await pressAfterRest(page, "Weiter");
            continue;
          }
          await cell(page, cellFor(search, exercise, [], true)).tap();
          await expect(page.locator(".lesson-reply")).toBeVisible();
          await expectToFit(page, `${lesson} ${at}, wrong`);
          const found: number[] = [];
          while ((await place.textContent()) === at) {
            const next = cellFor(search, exercise, found);
            await cell(page, next).tap();
            found.push(search.targets.findIndex((cells, i) => !found.includes(i) && cells.includes(next)));
          }
        }
        await expectToFit(page, `${lesson} question`);
        await pressAfterRest(page, "Zeig es mir");
        await expectToFit(page, `${lesson} answer`);
      }
    });
  }

  test("practice fits an iPhone SE in Safari, whatever it says", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 553 });
    for (const lesson of ["x-wing", "simple-coloring", "xy-chain", "unique-rectangle"] as const) {
      await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [
        LEARNING_KEY,
        JSON.stringify({ version: 1, progress: { [lesson]: { seen: 9, found: 2 } }, last: null }),
      ]);
      await page.goto("about:blank");
      await page.goto(`./#/learn/${lesson}`);
      const exercise = exerciseFor(lesson, 9);
      await expectToFit(page, lesson);
      const stay = CELLS.flatMap((index) => digitsIn(exercise.board.candidates[index]).map((digit) => ({ cell: index, digit })))
        .find((note) => !canGo(exercise, note))!;
      await page.locator(".lesson-key").nth(stay.digit - 1).tap();
      await cell(page, stay.cell).tap();
      await expectToFit(page, `${lesson}, wrong`);
      while (await button(page, "Tipp").isVisible()) {
        await pressAfterRest(page, "Tipp");
        await expectToFit(page, `${lesson}, tip`);
      }
      await pressAfterRest(page, "Zeig es mir");
      await expectToFit(page, `${lesson}, answer`);
    }
  });
});
