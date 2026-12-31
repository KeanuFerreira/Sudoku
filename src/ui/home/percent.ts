import { say } from "../../language";

/** Rounded down, so that only a full board reads 100%. The little extra makes up for 29 / 50 * 100 being 57.99999999999999. */
export const percent = (share: number) => `${Math.floor(share * 100 + 1e-9)}${say("%", "\u00a0%")}`;
