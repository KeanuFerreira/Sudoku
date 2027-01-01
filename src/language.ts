/** The languages of the app. */
export type Language = "en" | "de";

/** The first of the player's languages that the app speaks, or else English. "de-AT" is German too. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const [language] = tag.toLowerCase().split("-");
    if (language === "en" || language === "de") return language;
  }
  return "en";
}

/** Where the choice is kept. Apart from the rest of what is saved, because the words are needed before anything else. */
export const LANGUAGE_KEY = "sudoku-language";

/** What the player has chosen in the settings. Null follows the device. */
function readChoice(): Language | null {
  try {
    const saved = self.localStorage?.getItem(LANGUAGE_KEY); // The thread that makes puzzles has no storage.
    return saved === "en" || saved === "de" ? saved : null;
  } catch {
    return null; // The browser blocks storage.
  }
}

const isOutside = typeof self === "undefined";
export const chosenLanguage = isOutside ? null : readChoice();

/** The chosen language, or else the device's. It stays the same for as long as the page is open. Outside a browser, as in the tests, it is English. */
export const language: Language = isOutside ? "en" : chosenLanguage ?? pickLanguage(self.navigator.languages);

/** Keeps the choice. True when the page has to load anew to show it. */
export function chooseLanguage(choice: Language | null): boolean {
  try {
    if (choice) self.localStorage.setItem(LANGUAGE_KEY, choice);
    else self.localStorage.removeItem(LANGUAGE_KEY);
  } catch {
    return false; // Storage is full or blocked, so a new page wouldn't know of the choice.
  }
  return (choice ?? pickLanguage(self.navigator.languages)) !== language;
}

/** Picks the words for the app's language. The two stand side by side, so that a change to one is not forgotten in the other. */
export const say = <T>(english: T, german: T): T => (language === "de" ? german : english);
