import { useEffect, useState } from "react";
import { DIFFICULTY_INFO } from "../../engine/difficulty";
import { levelName, levelsOf, parseLevel } from "../../engine/level";
import type { Level } from "../../engine/level";
import type { Mode } from "../../engine/modes/modes";
import type { Tally } from "../../game/store";
import { ModePicker } from "../modes/ModePicker";
import { store, useApp } from "../store";
import { formatTime } from "../formatTime";
import { ReplaceDialog } from "./ReplaceDialog";
import type { UnfinishedGame } from "./ReplaceDialog";
import { useStartGame } from "./useStartGame";
import { say } from "../../language";

const FAILED = say("Could not make a puzzle", "Rätsel ließ sich nicht erstellen");

export function NewGame({ unfinished }: { unfinished: UnfinishedGame | null }) {
  const mode = useApp((state) => state.mode);
  const making = useApp((state) => state.making);
  const records = useApp((state) => state.records);
  const { failed, start, cancel } = useStartGame();
  const [asking, setAsking] = useState<Level | null>(null);

  const chooseMode = (next: Mode) => {
    cancel();
    store.chooseMode(next);
  };
  const choose = (level: Level) => {
    if (level === making) return;
    cancel();
    if (unfinished) setAsking(level);
    else void start(level);
  };
  const answer = (replaces: boolean) => {
    setAsking(null);
    if (replaces && asking) void start(asking);
  };

  return (
    <section className="home-new" aria-labelledby="home-new-title">
      <h2 id="home-new-title">{say("New game", "Neues Spiel")}</h2>
      <ModePicker value={mode} onChange={chooseMode} />
      <ul className="home-levels">
        {levelsOf(mode).map((level) => (
          <LevelRow
            key={level}
            level={level}
            tally={records[level]}
            isMaking={making === level}
            hasFailed={failed === level}
            onChoose={() => choose(level)}
            onRetry={() => void start(level)}
            onCancel={cancel}
          />
        ))}
      </ul>
      <p className="visually-hidden" role="status">
        {failed ? FAILED : making ? say(
          `Making a puzzle, ${levelName(making)}`,
          `Rätsel wird erstellt, ${levelName(making)}`,
        ) : ""}
      </p>
      {asking && unfinished && <ReplaceDialog level={asking} unfinished={unfinished} onAnswer={answer} />}
    </section>
  );
}

interface LevelRowProps {
  level: Level;
  tally?: Tally;
  isMaking: boolean;
  hasFailed: boolean;
  onChoose: () => void;
  onRetry: () => void;
  onCancel: () => void;
}

function LevelRow({ level, tally, isMaking, hasFailed, onChoose, onRetry, onCancel }: LevelRowProps) {
  const { name, summary } = DIFFICULTY_INFO[parseLevel(level).difficulty];
  const isBusy = useStillTrue(isMaking);
  return (
    <li className={`home-level${isBusy ? " is-busy" : ""}`}>
      <button className="home-level-start" onClick={onChoose}>
        <span className="home-level-name">{name}</span>
        {tally && !isBusy && !hasFailed && <span className="home-quiet">{describeTally(tally)}</span>}
        <span className={`home-level-summary ${hasFailed ? "home-failed" : "home-quiet"}`}>
          {hasFailed ? FAILED : isBusy ? say("Making a puzzle", "Rätsel wird erstellt") : summary}
        </span>
      </button>
      {isBusy && <button className="home-level-action" onClick={onCancel}>{say("Cancel", "Abbrechen")}</button>}
      {hasFailed && <button className="home-level-action" onClick={onRetry}>{say("Try again", "Nochmal versuchen")}</button>}
    </li>
  );
}

const describeTally = ({ solved, best }: Tally) => (best === null ? `${solved} ${say("solved", "gelöst")}` : `${say("Best", "Bestzeit")} ${formatTime(best)}`);

/** True once `value` has stayed true for a moment, so that quick work never flashes a busy look. */
function useStillTrue(value: boolean) {
  const [isStill, setStill] = useState(false);
  useEffect(() => {
    if (!value) return;
    const timer = setTimeout(() => setStill(true), 200);
    return () => {
      clearTimeout(timer);
      setStill(false);
    };
  }, [value]);
  return value && isStill;
}
