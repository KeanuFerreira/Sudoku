/** The languages of the app. */
type Language = "en" | "de";

/** The first of the player's languages that the app speaks, or else English. "de-AT" is German too. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const [language] = tag.toLowerCase().split("-");
    if (language === "en" || language === "de") return language;
  }
  return "en";
}

/** The device's language. It stays the same for as long as the page is open. Outside a browser, as in the tests, it is English. */
export const language: Language = typeof self === "undefined" ? "en" : pickLanguage(self.navigator.languages);

/** Picks the words for the device's language. The two stand side by side, so that a change to one is not forgotten in the other. */
export const say = <T>(english: T, german: T): T => (language === "de" ? german : english);
