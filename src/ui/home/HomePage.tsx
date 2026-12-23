import { useEffect } from "react";
import { levelOf } from "../../engine/level";
import { isSolved, progress } from "../../game/game";
import type { AppState } from "../../game/store";
import { hrefFor } from "../router";
import { store, useApp } from "../store";
import { ContinueCard } from "./ContinueCard";
import "./Home.css";
import { InstallCard } from "./InstallCard";
import { NewGame } from "./NewGame";
import { UpdateRow } from "./updates";

const unfinishedSession = ({ session }: AppState) => (session && !isSolved(session.game) ? session : null);

export function HomePage() {
  const session = useApp(unfinishedSession);
  useStock();
  return (
    <main className={`home${session ? " has-game" : ""}`}>
      <header className="home-header">
        <h1 className="home-name">
          <span className="visually-hidden">Sudoku</span>
          {[..."SUDOKU"].map((letter, i) => (
            <span key={i} className="home-letter" aria-hidden="true">{letter}</span>
          ))}
        </h1>
        <nav className="home-links" aria-label="More">
          <a href={hrefFor({ page: "guide" })}>Guide</a>
          <a href={hrefFor({ page: "settings" })}>Settings</a>
        </nav>
      </header>
      <UpdateRow />
      {session && <ContinueCard session={session} />}
      <NewGame unfinished={session && { level: levelOf(session.game.puzzle), share: progress(session.game) }} />
      <InstallCard />
    </main>
  );
}

/** Makes puzzles ahead of time, once the page has settled. */
function useStock() {
  useEffect(() => void setTimeout(store.stockUp, 1000), []);
}
