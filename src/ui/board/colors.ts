import { say } from "../../language";

/** What the colors of the color pen are called in the styles. The first one is no color. */
export const COLOR_NAMES = ["", "orange", "teal", "pink", "purple"] as const;
/** The same for people. */
export const COLOR_WORDS = say<readonly string[]>(COLOR_NAMES, ["", "orange", "türkis", "rosa", "lila"]);
