import { expect, test } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";
import { cellName } from "../src/engine/grid";
import { newGame, place } from "../src/game/game";
import type { Game } from "../src/game/game";
import type { Settings } from "../src/game/session";
import { samplePuzzle } from "../tests/helpers";
import { open as openApp } from "./open";

const start = newGame(samplePuzzle);
const solvedBut = (...open: number[]): Game =>
  start.values.reduce<Game>((game, value, cell) => (value || open.includes(cell) ? game : place(game, cell, start.solution[cell], true)), start);

async function open(page: Page, game: Game = start, settings: Partial<Settings> = {}) {
  await openApp(page, "#/play", { game, settings, stock: { easy: { ...samplePuzzle, id: "next" } } });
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

test("a tap that slips over the edge of a key still presses it", async ({ page }) => {
  await open(page);
  await cell(page, 2).tap();
  const { x, y, width, height } = (await key(page, 4).boundingBox())!;
  await page.mouse.move(x + width - 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width + 6, y + height / 2, { steps: 4 });
  await page.mouse.up();
  await reads(page, 2, "4");
});

test.describe("with two thumbs", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "Only Chromium can send two touches at once");

  /** Puts down one finger, then another, and lifts them in the same order. */
  async function overlap(page: Page, first: Locator, second: Locator) {
    const devtools = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchEnd", points: { x: number; y: number; id: number }[]) =>
      devtools.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const [one, two] = (await Promise.all([centerOf(first), centerOf(second)])).map(([x, y], id) => ({ x, y, id }));
    await touch("touchStart", [one]);
    await touch("touchStart", [one, two]);
    await touch("touchEnd", [two]);
    await touch("touchEnd", []);
  }

  test("a key still held when the next cell is tapped writes in the cell before it", async ({ page }) => {
    await open(page);
    await cell(page, 2).tap();
    await overlap(page, key(page, 4), cell(page, 3));
    await reads(page, 2, "4");
    await reads(page, 3, "empty");
    await expect(cell(page, 3)).toHaveAttribute("aria-selected", "true");
  });

  test("two cells tapped in quick turns both get the digit in hand", async ({ page }) => {
    await open(page, solvedBut(2, 16));
    await key(page, 4).tap();
    await overlap(page, cell(page, 2), cell(page, 16));
    await reads(page, 2, "4");
    await reads(page, 16, "4");
  });

  test("Notes still held when a digit is pressed counts first", async ({ page }) => {
    await open(page);
    await cell(page, 2).tap();
    await overlap(page, button(page, "Notes"), key(page, 1));
    await reads(page, 2, "notes 1");
  });

  test("a palm that lands during a drag does not stop it", async ({ page }) => {
    await open(page);
    const devtools = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: (readonly [number, number])[]) =>
      devtools.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const [from, over, to, palm] = await Promise.all([2, 3, 5, 72].map((index) => centerOf(cell(page, index))));
    await touch("touchStart", [from]);
    await touch("touchMove", [over]);
    await touch("touchStart", [over, palm]);
    await touch("touchMove", [to, palm]);
    await touch("touchEnd", []);
    await expect(page.getByRole("gridcell", { selected: true })).toHaveCount(3);
  });

  test("a view that is zoomed in can be made smaller again from the board and the keys", async ({ page }) => {
    await open(page);
    const devtools = await page.context().newCDPSession(page);
    /** Moves two fingers side by side from one distance to another. */
    async function pinch(x: number, y: number, from: number, to: number) {
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", apart?: number) => devtools.send("Input.dispatchTouchEvent", {
        type, touchPoints: apart ? [{ x: x - apart / 2, y, id: 0 }, { x: x + apart / 2, y, id: 1 }] : [],
      });
      await touch("touchStart", from);
      for (let step = 1; step <= 10; step++) await touch("touchMove", from + ((to - from) * step) / 10);
      await touch("touchEnd");
    }
    const zoom = () => page.evaluate(() => visualViewport!.scale);
    const [header, board, keys] = await Promise.all(
      [page.locator(".play-heading"), cell(page, 40), key(page, 3)].map(centerOf),
    );
    for (const place of [board, keys]) {
      await pinch(...header, 40, 160);
      await expect.poll(zoom).toBeGreaterThan(1.3);
      await page.waitForTimeout(100);
      await pinch(...place, 160, 20);
      await expect.poll(zoom).toBe(1);
      // From then on, fast thumbs don't zoom in on it.
      await pinch(...board, 40, 160);
      expect(await zoom()).toBe(1);
    }
    await cell(page, 2).tap();
    await key(page, 4).tap();
    await reads(page, 2, "4");
  });

  test("Undo works while a finger rests on the board", async ({ page }) => {
    await open(page);
    await cell(page, 2).tap();
    await key(page, 4).tap();
    await overlap(page, cell(page, 3), button(page, "Undo"));
    await reads(page, 2, "empty");
  });
});

for (const last of [50, 58, 73, 75]) {
  test(`the tap that fills ${cellName(last)} last does not press what opens under it`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, solvedBut(last));
    await key(page, start.solution[last]).tap();
    await cell(page, last).tap();
    const result = page.getByRole("dialog", { name: "Solved" });
    await expect(result).toBeVisible();
    // Long enough for a click that comes after the touch.
    await page.waitForTimeout(400);
    await expect(result).toBeVisible();
  });
}

test("the key that fills the board does not press what opens under it", async ({ page }) => {
  await open(page, { ...solvedBut(2), values: solvedBut(2).values.map((value, at) => (at === 3 ? 2 : value)) }, { mistakes: "never" });
  await cell(page, 2).tap();
  await key(page, 9).tap();
  await page.waitForTimeout(400);
  await expect(page.getByRole("button", { name: "Show where" })).toBeVisible();
});

test("a dialog opens without a button looking chosen", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "More" }).tap();
  await expect(page.getByRole("dialog")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("dialog").locator("button, a").first()).toBeFocused();
});

test("closing a tip gives back the selected cell", async ({ page }) => {
  await open(page);
  await cell(page, 2).tap();
  await button(page, "Tip").tap();
  await button(page, "Close tip").tap();
  await key(page, 4).tap();
  await reads(page, 2, "4");
});

test("two tabs keep up with each other", async ({ page, context }) => {
  await open(page);
  const other = await context.newPage();
  await other.goto("./#/play");
  await cell(other, 2).tap();
  await key(other, 4).tap();
  await reads(page, 2, "4");
  await page.close({ runBeforeUnload: true });
  await other.reload();
  await reads(other, 2, "4");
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
  await expect(page.getByText("A 5 is already in its row, column or box.")).toBeVisible();
});

const background = (page: Page, index: number) => cell(page, index).getAttribute("data-background");

test("holding a key shows that digit and its notes, and writes nothing", async ({ page }) => {
  await open(page);
  await button(page, "Fill notes").click();
  await cell(page, 2).click();
  await longPress(page, key(page, 2));
  await expect(page.getByText("Showing every 2 and every note of 2.")).toBeVisible();
  // Column 7, row 7 has a printed 2. Row 1, column 3 keeps its notes and stays selected.
  expect(await background(page, 60)).toBe("shown");
  await expect(page.locator(".note.is-focus")).toHaveText(Array(await page.locator(".note", { hasText: "2" }).count()).fill("2 "));
  await reads(page, 2, "notes 1 2 4");
  await expect(cell(page, 2)).toHaveAttribute("aria-selected", "true");
  await key(page, 4).click();
  await reads(page, 2, "4");
  expect(await background(page, 60)).not.toBe("shown");
});

test("holding a digit on the board shows the others and keeps the selection", async ({ page }) => {
  await open(page);
  await button(page, "Fill notes").click();
  await cell(page, 2).click();
  for (let time = 0; time < 2; time++) {
    await longPress(page, cell(page, 60));
    await expect(page.getByText("Showing every 2 and every note of 2.")).toBeVisible();
    expect(await background(page, 49)).toBe("shown");
    await expect(cell(page, 2)).toHaveAttribute("aria-selected", "true");
  }
  await key(page, 4).click();
  await reads(page, 2, "4");
  expect(await background(page, 49)).toBe("plain");
});

test("holding a digit on the board leaves it there with the same digit in hand", async ({ page }) => {
  await open(page);
  await key(page, 4).click();
  await cell(page, 2).click();
  await longPress(page, cell(page, 2));
  await expect(page.getByText("Showing every 4 and every note of 4.")).toBeVisible();
  await expect(key(page, 4)).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await reads(page, 2, "4");
});

test("a slow tap that fills the board wrongly leaves the explanation open", async ({ page }) => {
  await open(page, place(solvedBut(2, 3), 3, 4, true), { mistakes: "conflicts" });
  await key(page, 4).click();
  await longPress(page, cell(page, 2));
  await page.waitForTimeout(100);
  await expect(page.getByText("Something doesn't fit")).toBeVisible();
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

test("colors cells while a digit stays in view, and undoes and keeps the colors", async ({ page }) => {
  await open(page);
  await key(page, 5).click();
  await button(page, "Colors").click();
  await expect(page.getByText("Tap or drag over cells to color them.")).toBeVisible();
  await expect(button(page, "Clear all colors")).toBeDisabled();
  // Not everyone can tell the colors apart, so each has a pattern of its own.
  const patterns = await page.locator(".play-color").evaluateAll((colors) => colors.map((color) => getComputedStyle(color).backgroundImage));
  expect(patterns).not.toContain("none");
  expect(new Set(patterns).size).toBe(4);
  await drag(page, cell(page, 0), cell(page, 2));
  await button(page, "Teal").click();
  await cell(page, 2).click();
  await reads(page, 0, "5, given, orange");
  await reads(page, 2, "empty, teal");
  expect(await background(page, 14)).toBe("same");

  await button(page, "Tip").click();
  await reads(page, 2, "empty");
  await button(page, "Close tip").click();
  await reads(page, 2, "empty, teal");
  await page.reload();
  await reads(page, 2, "empty, teal");
  await button(page, "Undo").click();
  await reads(page, 2, "empty, orange");
  await button(page, "Undo").click();
  await reads(page, 0, "5, given");
  await button(page, "Redo").click();

  await button(page, "Colors").click();
  await cell(page, 0).click();
  await reads(page, 0, "5, given");
  await reads(page, 1, "3, given, orange");
  await button(page, "Clear all colors").click();
  await reads(page, 1, "3, given");
  await expect(button(page, "Clear all colors")).toBeDisabled();
});

test("a colored cell still shows that it is selected, or has the same digit as the one that is", async ({ page }) => {
  await open(page, { ...start, colors: start.colors.map(() => 1) });
  await cell(page, 0).click();
  const looks = await page.evaluate(() => [0, 14, 1].map((at) => {
    const { backgroundImage, boxShadow } = getComputedStyle(document.querySelector(`[data-cell="${at}"]`)!, "::before");
    return `${backgroundImage} ${boxShadow}`;
  }));
  expect(new Set(looks).size).toBe(3);
});

test("Digits, Notes and Colors fit beside each other on every screen, also in large text", async ({ page }) => {
  await open(page);
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[320, 568], [375, 667], [568, 320], [640, 700], [667, 375], [1024, 768], [1133, 744]]) {
    await page.setViewportSize({ width, height });
    for (const text of [100, 200]) {
      await page.evaluate((size) => void (document.documentElement.style.fontSize = `${size}%`), text);
      for (const name of ["Digits", "Notes", "Colors"]) {
        await button(page, name).click();
        // The one that is on has the widest letters.
        const room = await button(page, name).evaluate((element) => {
          const letters = document.createRange();
          letters.selectNodeContents(element);
          return element.clientWidth - letters.getBoundingClientRect().width;
        });
        expect(room, `${name} on ${width} by ${height} with text at ${text}%`).toBeGreaterThanOrEqual(0);
      }
    }
    await expect(button(page, "Clear all colors")).toBeInViewport({ ratio: 0.99 });
  }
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

test("colors from a keyboard", async ({ page }) => {
  await open(page);
  const { keyboard } = page;
  await cell(page, 2).click();
  await keyboard.press("c");
  await keyboard.press("Digit2");
  await reads(page, 2, "empty, teal");
  // There is no fifth color, and it must not become a digit.
  await keyboard.press("Digit5");
  await reads(page, 2, "empty, teal");
  await keyboard.press("Shift+ArrowRight");
  await keyboard.press("Digit4");
  await reads(page, 3, "empty, purple");
  await keyboard.press("Backspace");
  await reads(page, 2, "empty");
  await reads(page, 3, "empty");

  await keyboard.press("n");
  await expect(button(page, "Notes")).toHaveAttribute("aria-pressed", "true");
  await keyboard.press("Digit2");
  await reads(page, 2, "notes 2");
  await keyboard.press("c");
  await keyboard.press("c");
  await expect(button(page, "Notes")).toHaveAttribute("aria-pressed", "true");
});

test("a completed row ripples, also where it is colored", async ({ page }) => {
  // Stops every ripple halfway, so that there is time to look at it.
  await page.addInitScript(() => {
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...effect) {
      const ripple = animate.apply(this, effect);
      ripple.pause();
      ripple.currentTime = Number(ripple.effect!.getTiming().delay) + 200;
      return ripple;
    };
  });
  /** The cells of the ripple, in the order in which it gets to them. */
  const rippling = () =>
    page.evaluate(() =>
      document.getAnimations().filter((animation) => !(animation instanceof CSSTransition)).flatMap(({ effect }) => {
        const square = (effect as KeyframeEffect).target?.closest<HTMLElement>("[data-cell]");
        return square ? [{ cell: Number(square.dataset.cell), delay: effect!.getTiming().delay! }] : [];
      }).sort((a, b) => a.delay - b.delay).map(({ cell }) => cell));
  const plainAndColored = () =>
    page.evaluate(() => [0, 5].map((at) => {
      const square = document.querySelector<HTMLElement>(`[data-cell="${at}"]`)!;
      return getComputedStyle(square, square.dataset.color ? "::before" : null).backgroundColor;
    }));

  // Row 1 lacks one digit. Its column and its box lack another one.
  await open(page, { ...solvedBut(8, 17, 40), colors: start.colors.map((_, at) => (at === 5 ? 2 : 0)) });
  await cell(page, 8).click();
  await key(page, 2).click();
  expect(await rippling()).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
  const halfway = await plainAndColored();
  await page.evaluate(() => document.getAnimations().forEach((ripple) => (ripple.currentTime = 0)));
  const before = await plainAndColored();
  await page.evaluate(() => document.getAnimations().forEach((ripple) => ripple.finish()));
  expect(await plainAndColored()).toEqual(before);
  expect(halfway[0]).not.toBe(before[0]);
  expect(halfway[1]).not.toBe(before[1]);

  // It has had its ripple, also after a look at the guide.
  await page.evaluate(() => void (window.location.hash = "#/guide"));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Guide");
  await page.goBack();
  await reads(page, 8, "2");
  expect(await rippling()).toEqual([]);
  await button(page, "Undo").click();
  await button(page, "Redo").click();
  expect(await rippling()).toEqual([]);
  await button(page, "Undo").click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await key(page, 2).click();
  await reads(page, 8, "2");
  expect(await rippling()).toEqual([]);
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

test("offers to finish near the end once the notes settle the rest, if that is turned on", async ({ page }) => {
  // One cell short of 80%.
  const blanks = start.values.flatMap((value, index) => (value ? [] : [index])).slice(0, 11);
  await open(page, solvedBut(...blanks));
  const board = page.getByRole("grid");
  const before = await board.boundingBox();
  await button(page, "Fill notes").tap();
  await expect(button(page, "Fill notes")).toBeVisible();

  await button(page, "More").tap();
  await page.getByRole("link", { name: "Settings" }).tap();
  await page.getByRole("switch", { name: "Offer to finish" }).tap();
  await page.goBack();
  await expect(button(page, "Fill notes")).toBeVisible();
  await key(page, start.solution[blanks[0]]).tap();
  await cell(page, blanks[0]).tap();
  await expect(button(page, "Finish")).toBeVisible();
  await expect(button(page, "Fill notes")).toBeHidden();
  expect(await board.boundingBox()).toEqual(before);

  // Puts the digit in hand down again.
  await key(page, start.solution[blanks[0]]).tap();
  const line = page.locator(".play-status");
  await expect(line).toHaveText("The notes settle the rest. Finish fills it in.");
  const { width, height } = page.viewportSize()!;
  await page.evaluate(() => document.fonts.ready);
  for (const size of [{ width: 320, height: 568 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(size);
    expect(await line.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false);
  }
  await page.setViewportSize({ width, height });

  await button(page, "Finish").tap();
  const result = page.getByRole("dialog", { name: "Solved" });
  await expect(result).toContainText("Tips used0");
  await expect(result.getByText("Best time", { exact: true })).toBeVisible();
});

test("counts a tip that was only opened and closed", async ({ page }) => {
  await open(page, solvedBut(40));
  await button(page, "Tip").click();
  await button(page, "Close tip").click();
  await cell(page, 40).click();
  await key(page, 5).click();
  const result = page.getByRole("dialog", { name: "Solved" });
  await expect(result).toContainText("Tips used1");
  await expect(result.getByText("Best time", { exact: true })).toBeHidden();
  await expect(result.getByText("Best times count only without tips.")).toBeVisible();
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
