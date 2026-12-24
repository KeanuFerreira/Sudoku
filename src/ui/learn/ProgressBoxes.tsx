import { GOAL } from "../../game/learning";

/** Three cells of a printed row, filled in by pen: one for each position found without help. */
export const ProgressBoxes = ({ found }: { found: number }) => (
  <span className="learn-boxes" role="img" aria-label={found >= GOAL ? "Learned" : `${found} of ${GOAL} found without help`}>
    {Array.from({ length: GOAL }, (_, i) => <span key={i} aria-hidden="true">{i < found ? i + 1 : ""}</span>)}
  </span>
);
