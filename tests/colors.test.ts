import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const tokens = readFileSync(new URL("../src/ui/tokens.css", import.meta.url), "utf8").split("@media (prefers-color-scheme: dark)");

type Color = readonly number[];
/** How bright a color looks, from 0 to 1. */
const brightness = (color: Color) => {
  const [red, green, blue] = color.map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
/** From 1 for the same color to 21 for black on white, as the guidelines for accessible pages count it. */
const contrast = (a: Color, b: Color) => {
  const [lighter, darker] = [brightness(a), brightness(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
};

// The browser tests can't check this: their tool passes over anything as short as a single digit.
describe.each([["light", tokens[0]], ["dark", tokens[1]]])("in the %s theme", (_, theme) => {
  const valueOf = (name: string) => new RegExp(` --${name}: ([^;]+);`).exec(theme)![1];
  const colorOf = (name: string) => valueOf(name).match(/[0-9a-f]{2}/g)!.map((part) => parseInt(part, 16));
  const [red, green, blue, amount] = valueOf("paper").match(/[\d.]+/g)!.map(Number);

  describe.each(["orange", "teal", "pink", "purple"])("on a cell colored %s", (name) => {
    const color = colorOf(name);
    const withPaper = [red, green, blue].map((part, i) => part * amount + color[i] * (1 - amount));

    // Notes are small. Red is only for digits, which are large.
    it.each([["print", 4.5], ["pen", 4.5], ["red-strong", 3]])("%s is easy to read, in and between the pattern", (ink, least) => {
      for (const surface of [color, withPaper]) expect(contrast(colorOf(ink), surface)).toBeGreaterThanOrEqual(least);
    });
  });
});
