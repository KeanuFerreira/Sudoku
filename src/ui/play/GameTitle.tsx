import { useState } from "react";
import type { Puzzle } from "../../engine/generate";
import { levelName, levelOf } from "../../engine/level";
import { MODE_INFO } from "../../engine/modes/modes";
import type { TwistMode } from "../../engine/modes/modes";
import { MODE_ADVICE } from "../modes/content";
import { ModePicture } from "../modes/ModePicture";
import { closeDialog, closeFromOutside, Dialog } from "./Dialog";
import { InfoIcon } from "./icons";
import { say } from "../../language";

/** What is being played. With a twist, pressing it shows the rule again. */
export function GameTitle({ puzzle }: { puzzle: Puzzle }) {
  const { mode = "classic" } = puzzle;
  const [isOpen, setIsOpen] = useState(false);
  const name = levelName(levelOf(puzzle));
  if (mode === "classic") return <h1>{name}</h1>;
  return (
    <>
      <h1>
        <button type="button" className="play-title" aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
          {name}
          <InfoIcon />
        </button>
      </h1>
      {isOpen && <RuleDialog mode={mode} onClose={() => setIsOpen(false)} />}
    </>
  );
}

const RuleDialog = ({ mode, onClose }: { mode: TwistMode; onClose: () => void }) => (
  <Dialog className="play-sheet play-rule" aria-labelledby="play-rule-title" onClose={onClose} onClick={closeFromOutside}>
    <ModePicture mode={mode} />
    <h2 id="play-rule-title">{MODE_INFO[mode].name}</h2>
    <p>{MODE_INFO[mode].rule}</p>
    <p>{MODE_ADVICE[mode]}</p>
    <div className="play-sheet-actions">
      <button type="button" className="play-button is-main" onClick={closeDialog}>{say("Keep playing", "Weiterspielen")}</button>
    </div>
  </Dialog>
);
