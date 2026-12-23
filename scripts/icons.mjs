// Draws the app icon and writes every size the app needs into public/. Run: node scripts/icons.mjs
import { writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const PAPER = "#ffffff";
const INK = "#15191c";
const PEN = "#2b45c4";
const PENCIL = "#5d646b";
const MARKER = "#ffe066";
const RULE = "#b4bbb7";

/** Digit outlines from Atkinson Hyperlegible Next, 1000 units to the em, standing on y = 0. */
const OUTLINES = {
  1: { left: 41, width: 285, path: "M204 0V-472H41V-571Q91 -571 129 -577Q167 -583 194 -604Q220 -625 236 -668H326V0Z" },
  3: { left: 38, width: 500, path: "M284 12Q223 12 173 -7Q123 -25 89 -60Q55 -95 38 -145L152 -183Q164 -133 200 -108Q236 -82 287 -82Q324 -82 352 -95Q380 -108 395 -132Q411 -156 411 -190Q411 -223 397 -244Q383 -266 359 -278Q335 -290 304 -296Q273 -301 240 -301H215V-394H240Q285 -394 321 -405Q357 -417 377 -439Q398 -462 398 -496Q398 -526 382 -546Q367 -566 341 -576Q314 -586 283 -586Q235 -586 202 -562Q169 -538 159 -491L46 -529Q63 -579 98 -613Q133 -646 182 -663Q231 -680 289 -680Q334 -680 375 -670Q417 -659 450 -638Q483 -617 503 -584Q523 -550 523 -504Q523 -450 492 -411Q462 -372 409 -352Q477 -332 507 -287Q538 -243 538 -192Q538 -123 502 -78Q466 -33 408 -11Q350 12 284 12Z" },
  5: { left: 44, width: 514, path: "M294 12Q234 12 185 -6Q135 -24 100 -58Q64 -93 44 -141L167 -185Q181 -135 213 -114Q245 -93 287 -93Q323 -93 352 -108Q381 -123 397 -151Q414 -179 414 -221Q414 -264 396 -293Q378 -321 350 -334Q322 -348 290 -348Q264 -348 242 -340Q220 -331 203 -316Q187 -302 176 -281L51 -326L93 -668H528V-552H208L191 -415Q215 -434 253 -444Q290 -453 326 -453Q386 -453 439 -427Q492 -401 525 -349Q558 -298 558 -221Q558 -145 521 -93Q484 -41 424 -14Q364 12 294 12Z" },
  6: { left: 57, width: 507, path: "M315 12Q228 12 170 -29Q113 -70 85 -143Q57 -215 57 -311Q57 -384 72 -451Q87 -518 120 -569Q152 -620 205 -650Q258 -680 333 -680Q414 -680 461 -650Q509 -619 534 -572L421 -531Q410 -557 384 -571Q358 -585 324 -585Q282 -585 251 -560Q219 -535 202 -489Q185 -443 184 -378Q207 -408 247 -428Q287 -449 344 -449Q406 -449 456 -420Q506 -392 535 -341Q564 -290 564 -224Q564 -157 533 -103Q501 -50 445 -19Q389 12 315 12ZM315 -84Q371 -84 404 -121Q437 -158 437 -218Q437 -277 404 -314Q371 -352 314 -352Q258 -352 224 -315Q190 -278 190 -218Q190 -158 224 -121Q258 -84 315 -84Z" },
  7: { left: 15, width: 483, path: "M90 0 367 -563H15V-668H498V-563L232 0Z" },
};
const DIGIT_HEIGHT = 668;

/** A digit centered on a point. */
function digit(value, x, y, height, color) {
  const { left, width, path } = OUTLINES[value];
  const scale = height / DIGIT_HEIGHT;
  return `<path fill="${color}" transform="translate(${x} ${y + height / 2}) scale(${scale}) translate(${-left - width / 2} 0)" d="${path}"/>`;
}

const [START, CELL, THICK, THIN] = [58, 204, 22, 8];
const middle = (index) => START + (index + 0.5) * CELL;

/** The corner of a printed grid: a given, a digit in pen, and notes. It runs off the page to the right and below. */
function drawing() {
  const line = (index, thickness, color) => {
    const at = START + index * CELL - thickness / 2;
    const [from, length] = [START - THICK / 2, 700];
    return `<path fill="${color}" d="M${at} ${from}h${thickness}v${length}h${-thickness}zM${from} ${at}h${length}v${thickness}h${-length}z"/>`;
  };
  const note = (value, column, row) =>
    digit(value, middle(1) + (column - 1) * 58, middle(0) + (row - 1) * 58, 46, PENCIL);
  return [
    `<rect x="${START + CELL}" y="${START + CELL}" width="${CELL}" height="${CELL}" fill="${MARKER}"/>`,
    line(1, THIN, RULE),
    line(2, THIN, RULE),
    line(0, THICK, INK),
    digit(5, middle(0), middle(0), 138, INK),
    note(1, 0, 0),
    note(6, 2, 1),
    note(7, 0, 2),
    digit(3, middle(1), middle(1), 138, PEN),
  ].join("\n  ");
}

const icon = ({ corner = 0, scale = 1 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <clipPath id="page"><rect width="512" height="512" rx="${corner}"/></clipPath>
  <g clip-path="url(#page)">
  <rect width="512" height="512" fill="${PAPER}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
  ${drawing()}
  </g>
  </g>
</svg>
`;

const target = (name) => new URL(`../public/${name}`, import.meta.url);

const browser = await chromium.launch();
async function writePng(name, size, svg) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body { margin: 0 } svg { display: block; width: 100vw }</style>${svg}`);
  await writeFile(target(name), await page.screenshot());
  await page.close();
}

await writeFile(target("favicon.svg"), icon({ corner: 96 }));
await writePng("apple-touch-icon.png", 180, icon());
await writePng("icon-192.png", 192, icon());
await writePng("icon-512.png", 512, icon());
await writePng("icon-maskable-512.png", 512, icon({ scale: 0.8 }));
await browser.close();
