import { useState } from "react";
import type { Step } from "../../engine/board";
import type { Example } from "../../engine/examples";
import { CELLS } from "../../engine/grid";
import { MODE_INFO } from "../../engine/modes/modes";
import { rulesFor } from "../../engine/modes/rulesFor";
import { decorateWithTip, plainLook } from "../../game/session";
import { Board } from "../board/Board";
import { TECHNIQUE_TEXTS } from "./content";
import { say } from "../../language";

/** A real position to try. It opens with only a nudge, like a tip in a game. */
export function ExampleBoard({ example: { values, candidates, step, twist } }: { example: Example }) {
  const [isShown, setIsShown] = useState(false);
  // Singles have no pattern in the notes, and are easier to look for without them.
  const needsNotes = step.key.length + step.eliminations.length > 0;
  const looks = decorateWithTip(
    CELLS.map((cell) => plainLook(values[cell], values[cell] !== 0, needsNotes ? candidates[cell] : 0)),
    { tip: { kind: "step", step, candidates }, stage: isShown ? "full" : "nudge" },
    twist && rulesFor(twist),
  );
  return (
    <>
      <div className="technique-board"><Board looks={looks} twist={twist} /></div>
      <section className="technique-try" aria-labelledby="technique-try-title">
        <h2 id="technique-try-title">{say(
          isShown ? "The pattern" : "Try to find it",
          isShown ? "Das Muster" : "Versuch es zu finden",
        )}</h2>
        {twist?.mode && <p className="technique-rule"><strong>{MODE_INFO[twist.mode].name}:</strong> {MODE_INFO[twist.mode].rule}</p>}
        <p aria-live="polite">{isShown ? step.explanation : step.nudge}</p>
        {isShown && needsNotes && <Legend step={step} />}
        <button
          type="button"
          className={`technique-toggle${isShown ? " is-shown" : ""}`}
          onClick={() => setIsShown(!isShown)}
        >
          {say(isShown ? "Hide the pattern" : "Show the pattern", isShown ? "Muster ausblenden" : "Muster zeigen")}
        </button>
      </section>
    </>
  );
}

/** Explains only the colors that this example uses. */
function Legend({ step }: { step: Step }) {
  const { yellow = say("The pattern", "Das Muster"), green } = TECHNIQUE_TEXTS[step.technique];
  const entries = [
    { look: "is-key", notes: step.key, meaning: yellow },
    { look: "is-other", notes: step.other, meaning: green },
    { look: "is-removed", notes: step.eliminations, meaning: say("Can be removed", "Fällt weg") },
  ].filter(({ notes }) => notes.length > 0);
  return (
    <ul className="technique-legend">
      {entries.map(({ look, notes, meaning }) => (
        <li key={look}><span className={`note ${look}`} aria-hidden="true">{notes[0].digit}</span>{meaning}</li>
      ))}
    </ul>
  );
}
