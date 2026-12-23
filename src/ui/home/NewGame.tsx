import { useEffect, useState } from "react";
import { DIFFICULTIES, DIFFICULTY_INFO } from "../../engine/difficulty";
import type { Difficulty } from "../../engine/difficulty";
import type { Tally } from "../../game/store";
import { useApp } from "../store";
import { formatTime } from "../formatTime";
import { ReplaceDialog } from "./ReplaceDialog";
import type { UnfinishedGame } from "./ReplaceDialog";
import { useStartGame } from "./useStartGame";

const FAILED = "Could not make a puzzle";

export function NewGame({ unfinished }: { unfinished: UnfinishedGame | null }) {
  const making = useApp((state) => state.making);
  const records = useApp((state) => state.records);
  const { failed, start, cancel } = useStartGame();
  const [asking, setAsking] = useState<Difficulty | null>(null);

  const choose = (difficulty: Difficulty) => {
    if (difficulty === making) return;
    cancel();
    if (unfinished) setAsking(difficulty);
    else void start(difficulty);
  };
  const answer = (replaces: boolean) => {
    setAsking(null);
    if (replaces && asking) void start(asking);
  };

  return (
    <section className="home-new" aria-labelledby="home-new-title">
      <h2 id="home-new-title">New game</h2>
      <ul className="home-levels">
        {DIFFICULTIES.map((difficulty) => (
          <LevelRow
            key={difficulty}
            difficulty={difficulty}
            tally={records[difficulty]}
            isMaking={making === difficulty}
            hasFailed={failed === difficulty}
            onChoose={() => choose(difficulty)}
            onRetry={() => void start(difficulty)}
            onCancel={cancel}
          />
        ))}
      </ul>
      <p className="visually-hidden" role="status">
        {failed ? FAILED : making ? `Making a puzzle, ${DIFFICULTY_INFO[making].name}` : ""}
      </p>
      {asking && unfinished && <ReplaceDialog difficulty={asking} unfinished={unfinished} onAnswer={answer} />}
    </section>
  );
}

interface LevelRowProps {
  difficulty: Difficulty;
  tally?: Tally;
  isMaking: boolean;
  hasFailed: boolean;
  onChoose: () => void;
  onRetry: () => void;
  onCancel: () => void;
}

function LevelRow({ difficulty, tally, isMaking, hasFailed, onChoose, onRetry, onCancel }: LevelRowProps) {
  const { name, summary } = DIFFICULTY_INFO[difficulty];
  const isBusy = useStillTrue(isMaking);
  return (
    <li className={`home-level${isBusy ? " is-busy" : ""}`}>
      <button className="home-level-start" onClick={onChoose}>
        <span className="home-level-name">{name}</span>
        {tally && !isBusy && !hasFailed && <span className="home-quiet">{describeTally(tally)}</span>}
        <span className={`home-level-summary ${hasFailed ? "home-failed" : "home-quiet"}`}>
          {hasFailed ? FAILED : isBusy ? "Making a puzzle" : summary}
        </span>
      </button>
      {isBusy && <button className="home-level-action" onClick={onCancel}>Cancel</button>}
      {hasFailed && <button className="home-level-action" onClick={onRetry}>Try again</button>}
    </li>
  );
}

const describeTally = ({ solved, best }: Tally) => (best === null ? `${solved} solved` : `Best ${formatTime(best)}`);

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
