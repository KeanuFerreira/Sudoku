import { useEffect, useReducer } from "react";
import { DIFFICULTY_INFO } from "../../engine/difficulty";
import { difficultyOf } from "../../game/game";
import { elapsedAt } from "../../game/session";
import type { Session } from "../../game/session";
import { hrefFor } from "../router";
import { useApp } from "../store";
import { BackIcon } from "./icons";
import { MoreMenu } from "./MoreMenu";
import { formatTime } from "../formatTime";

export function PlayHeader({ session }: { session: Session }) {
  const showTimer = useApp((state) => state.settings.showTimer);
  return (
    <header className="play-header">
      <a className="play-header-button" href={hrefFor({ page: "home" })} aria-label="Home"><BackIcon /></a>
      <div className="play-heading">
        <h1>{DIFFICULTY_INFO[difficultyOf(session.game)].name}</h1>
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
  return <span className="play-timer" role="timer" aria-label="Time">{formatTime(elapsed)}</span>;
}
