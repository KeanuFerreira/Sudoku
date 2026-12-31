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
import { say } from "../../language";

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
        <nav className="home-links" aria-label={say("More", "Mehr")}>
          <a href={hrefFor({ page: "learn" })}>{say("Learn", "Lernen")}</a>
          <a href={hrefFor({ page: "guide" })}>{say("Guide", "Anleitung")}</a>
          <a href={hrefFor({ page: "settings" })} aria-label={say("Settings", "Einstellungen")}><Gear /></a>
        </nav>
      </header>
      <UpdateRow />
      {session && <ContinueCard session={session} />}
      <NewGame unfinished={session && { level: levelOf(session.game.puzzle), share: progress(session.game) }} />
      <InstallCard />
    </main>
  );
}

const Gear = () => (
  <svg className="home-gear" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10.5 5.6L10.5 2.8L13.5 2.8L13.5 5.6L15.4 6.4L17.5 4.5L19.5 6.5L17.6 8.6L18.4 10.5L21.2 10.5L21.2 13.5L18.4 13.5L17.6 15.4L19.5 17.5L17.5 19.5L15.4 17.6L13.5 18.4L13.5 21.2L10.5 21.2L10.5 18.4L8.6 17.6L6.5 19.5L4.5 17.5L6.4 15.4L5.6 13.5L2.8 13.5L2.8 10.5L5.6 10.5L6.4 8.6L4.5 6.5L6.5 4.5L8.6 6.4Z" />
    <circle cx="12" cy="12" r="2.6" />
  </svg>
);

/** Makes puzzles ahead of time, once the page has settled. */
function useStock() {
  useEffect(() => void setTimeout(store.stockUp, 1000), []);
}
