/** Rounded down, so that only a full board reads 100%. */
export const percent = (share: number) => `${Math.floor(share * 100)}%`;
