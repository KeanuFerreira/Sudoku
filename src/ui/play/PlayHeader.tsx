import { useEffect, useReducer } from "react";
import { elapsedAt } from "../../game/session";
import type { Session } from "../../game/session";
import { pickUpBoard } from "../board/carry";
import { hrefFor } from "../router";
import { useApp } from "../store";
import { GameTitle } from "./GameTitle";
import { BackIcon } from "./icons";
import { MoreMenu } from "./MoreMenu";
import { formatTime } from "../formatTime";
import { say } from "../../language";

export function PlayHeader({ session }: { session: Session }) {
  const showTimer = useApp((state) => state.settings.showTimer);
  return (
    <header className="play-header">
      <a className="play-header-button" href={hrefFor({ page: "home" })} aria-label={say("Home", "Start")} onClick={pickUpBoard}><BackIcon /></a>
      <div className="play-heading">
        <GameTitle puzzle={session.game.puzzle} />
        {showTimer && <Timer session={session} />}
      </div>
      <MoreMenu game={session.game} />
    </header>
  );
}

function Timer({ session }: { session: Session }) {
  const [, tick] = useReducer((ticks: number) => ticks + 1, 0);
  const elapsed = elapsedAt(session, Date.now());
  const isRunning = session.runningSince !== null;
  useEffect(() => {
    if (!isRunning) return;
    const timer = setTimeout(tick, 1000 - (elapsed % 1000));
    return () => clearTimeout(timer);
  });
  return <span className="play-timer" role="timer" aria-label={say("Time", "Zeit")}>{formatTime(elapsed)}</span>;
}
