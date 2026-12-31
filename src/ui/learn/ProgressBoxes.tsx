import { GOAL } from "../../game/learning";
import { say } from "../../language";

/** "2 of 3 found without help" */
export const foundText = (found: number) => say(`${found} of ${GOAL} found without help`, `${found} von ${GOAL} ohne Hilfe gefunden`);

/** Three cells of a printed row, filled in by pen: one for each position found without help. */
export const ProgressBoxes = ({ found }: { found: number }) => (
  <span className="learn-boxes" role="img" aria-label={found >= GOAL ? say("Learned", "Gelernt") : foundText(found)}>
    {Array.from({ length: GOAL }, (_, i) => <span key={i} aria-hidden="true">{i < found ? i + 1 : ""}</span>)}
  </span>
);
