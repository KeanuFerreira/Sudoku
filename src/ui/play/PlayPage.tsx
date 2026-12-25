import { useEffect, useState } from "react";
import { isSolved } from "../../game/game";
import type { Session } from "../../game/session";
import { describeTip } from "../../game/tips";
import { navigate } from "../router";
import { useApp } from "../store";
import { useIsZoomed } from "../useIsZoomed";
import { Controls } from "./Controls";
import { PlayBoard } from "./PlayBoard";
import { PlayHeader } from "./PlayHeader";
import "./PlayPage.css";
import { ResultDialog } from "./ResultDialog";
import { newsOf } from "./status";
import { TipCard } from "./TipCard";
import { useClock } from "./useClock";
import { useKeyboard } from "./useKeyboard";

export function PlayPage() {
  const session = useApp((state) => state.session);
  const hasSession = session !== null;
  useEffect(() => {
    if (!hasSession) navigate({ page: "home" }, { replace: true });
  }, [hasSession]);
  return session && <PlayScreen session={session} />;
}

function PlayScreen({ session }: { session: Session }) {
  const result = useApp((state) => state.result);
  const isZoomed = useIsZoomed();
  const isWaveOver = useWave(isSolved(session.game));
  useClock(session.game.puzzle);
  useKeyboard();
  const { tip } = session;
  return (
    <main className={`play${isZoomed ? " is-zoomed" : ""}`}>
      <div className="play-frame">
        <div className="play-layout">
          <PlayHeader session={session} />
          <PlayBoard session={session} />
          <div className="play-panel">
            <Controls session={session} isCovered={tip !== null} />
            {tip && <TipCard shown={tip} />}
          </div>
        </div>
      </div>
      <p className="visually-hidden" aria-live="polite">{tip ? describeTip(tip).message : newsOf(session)}</p>
      {result && isWaveOver && <ResultDialog result={result} />}
    </main>
  );
}

const WAVE = 1100;

/** True once the wave over a solved board has passed. */
function useWave(isSolved: boolean) {
  const [isOver, setIsOver] = useState(isSolved);
  useEffect(() => {
    if (!isSolved) return setIsOver(false);
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setIsOver(true), isStill ? 0 : WAVE);
    return () => clearTimeout(timer);
  }, [isSolved]);
  return isOver;
}
