import { useEffect } from "react";
import { CLASSIC_TECHNIQUES, DIFFICULTIES, DIFFICULTY_INFO, TECHNIQUES, TWIST_TECHNIQUES } from "../../engine/difficulty";
import type { Technique } from "../../engine/difficulty";
import { MODE_INFO, TWIST_MODES } from "../../engine/modes/modes";
import { MODE_ADVICE } from "../modes/content";
import { ModePicture } from "../modes/ModePicture";
import { hrefFor, previousRoute } from "../router";
import { TECHNIQUE_TEXTS } from "./content";
import { Chevron, GuideBar } from "./GuideBar";
import { ColorsPicture, DragPicture, PaintPicture, PlacingPicture } from "./NotesPictures";
import "./guide.css";

export function GuidePage() {
  useEffect(returnToLastTechnique, []);
  return (
    <main className="guide">
      <GuideBar backTo="home" />
      <h1 className="guide-title">Guide</h1>
      <div className="guide-columns">
        <div>
          <HowToPlay />
          <SeeingADigit />
          <WritingNotes />
          <ColoringCells />
          <AskingForTips />
          <GameModes />
          <Shortcuts />
        </div>
        <Techniques />
      </div>
    </main>
  );
}

/** Keeps the player's place in the list after reading about a technique. */
function returnToLastTechnique() {
  const last = previousRoute();
  if (last?.page !== "technique") return;
  // The app scrolls each new page to the top in an effect that runs after this one.
  queueMicrotask(() => {
    const row = document.querySelector<HTMLElement>(`.guide-technique[href="${hrefFor(last)}"]`);
    row?.scrollIntoView({ block: "center" });
    row?.focus({ preventScroll: true });
  });
}

const HowToPlay = () => (
  <section className="guide-section">
    <h2>How to play</h2>
    <p>
      Fill the board so that every row, every column and every 3 by 3 box has the digits 1 to 9, once each.
      The printed digits are your start and never change. You never have to guess: there is only one solution,
      and you can reason your way to it.
    </p>
  </section>
);

const SeeingADigit = () => (
  <section className="guide-section">
    <h2>Seeing where a digit is</h2>
    <p>
      Hold a digit, on its key or on the board. Every one of it lights up, and so does every note of it. That lasts
      until your next move and changes nothing.
    </p>
  </section>
);

const WritingNotes = () => (
  <section className="guide-section">
    <h2>Writing notes</h2>
    <p>
      Notes are small digits that remind you what could go in a cell. Turn on Notes, pick a cell and press digits
      to add them or take them out. There are quicker ways too.
    </p>
    <ul className="guide-ways">
      <li className="has-picture">
        <DragPicture />
        <div>
          <h3>Note several cells at once</h3>
          <p>Drag across the cells, then press digits. Each one is noted in every cell where it can go.</p>
        </div>
      </li>
      <li className="has-picture">
        <PaintPicture />
        <div>
          <h3>Take a digit in hand</h3>
          <p>
            Tap a selected cell again to let go of it. With no cell selected, press a digit. Then tap cells to write it,
            or turn on Notes and drag to note it as you go.
          </p>
        </div>
      </li>
      <li>
        <h3>Fill notes</h3>
        <p>Writes every possible digit in every empty cell, ready for you to cross off. What you have crossed off already stays off.</p>
      </li>
      <li>
        <h3>Let notes tidy themselves</h3>
        <p>Place a digit and the notes it rules out go away. Erase it and they come back, along with the cell's own.</p>
        <PlacingPicture />
      </li>
      <li>
        <h3>Finish</h3>
        <p>
          Turn on "Offer to finish" in the settings. Once 80% is filled and the cells with one note settle all the
          others, Finish takes the place of Fill notes and writes the rest. If a digit is wrong, it isn't there.
        </p>
      </li>
      <li>
        <h3>Undo anything</h3>
        <p>Undo takes back any of this, one step at a time.</p>
      </li>
    </ul>
  </section>
);

const ColoringCells = () => (
  <section className="guide-section">
    <h2>Coloring cells</h2>
    <p>
      Colors show you which cells belong together and change nothing else. Turn on Colors, pick one and tap cells or
      drag over them. The same color again takes it off.
    </p>
    <ul className="guide-ways">
      <li className="has-picture">
        <ColorsPicture />
        <div>
          <h3>Follow one digit</h3>
          <p>
            With no cell selected, press the digit, then turn on Colors. Its notes stay lit while you color the places
            where it can go.{" "}
            <a href={hrefFor({ page: "technique", technique: "simple-coloring" })}>{TECHNIQUES["simple-coloring"].name}</a>{" "}
            shows what that tells you.
          </p>
        </div>
      </li>
    </ul>
  </section>
);

const AskingForTips = () => (
  <section className="guide-section">
    <h2>Asking for a tip</h2>
    <p>A tip finds the easiest next step and gives away only as much as you want.</p>
    <ol className="guide-stages">
      <li><mark>A nudge</mark> names the technique and where to look.</li>
      <li><mark>Show me</mark> marks the pattern on the board and explains why it works.</li>
      <li><mark>The last button</mark> makes the move for you: it places the digit or removes the notes.</li>
    </ol>
    <p>If a digit on the board is wrong, the tip says so first.</p>
  </section>
);

const GameModes = () => (
  <section className="guide-section">
    <h2>Game modes</h2>
    <p>
      Each one is classic sudoku with a single rule added or bent, and tips know that rule. The techniques all work
      there too, except for Unique Rectangle and BUG+1.
    </p>
    <ul className="guide-modes">
      {TWIST_MODES.map((mode) => (
        <li key={mode}>
          <ModePicture mode={mode} />
          <div>
            <h3>{MODE_INFO[mode].name}</h3>
            <p>{MODE_INFO[mode].rule} {MODE_ADVICE[mode]}</p>
          </div>
        </li>
      ))}
    </ul>
  </section>
);

const SHORTCUTS: [keys: string[], action: string][] = [
  [["1", "to", "9"], "Write a digit"],
  [["Shift", "1", "to", "9"], "Note a digit"],
  [["N"], "Turn Notes on or off"],
  [["C"], "Turn Colors on or off"],
  [["1", "to", "4"], "Color a cell, with Colors on"],
  [["Arrows"], "Move to another cell"],
  [["Shift", "Arrows"], "Select more cells"],
  [["Backspace"], "Erase"],
  [[/Mac|iP/.test(navigator.platform) ? "Cmd" : "Ctrl", "Z"], "Undo"],
  [["H"], "Ask for a tip"],
];

const Shortcuts = () => (
  <section className="guide-section guide-shortcuts">
    <h2>Keyboard shortcuts</h2>
    <dl>
      {SHORTCUTS.map(([keys, action]) => (
        <div key={action}>
          <dt>{keys.map((key) => (key === "to" ? " to " : <kbd key={key}>{key}</kbd>))}</dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  </section>
);

const Techniques = () => (
  <section className="guide-section">
    <h2>Techniques</h2>
    <p>
      Each one comes with an example to try, and you can practice the harder ones
      under <a href={hrefFor({ page: "learn" })}>Learn</a>. Two cells <em>see</em> each other when they share a row,
      column or box. Some game modes add another way, such as a diagonal.
    </p>
    {DIFFICULTIES.map((difficulty) => (
      <TechniqueGroup
        key={difficulty}
        name={DIFFICULTY_INFO[difficulty].name}
        techniques={CLASSIC_TECHNIQUES.filter((id) => TECHNIQUES[id].difficulty === difficulty)}
      />
    ))}
    <TechniqueGroup name="Game modes" techniques={TWIST_TECHNIQUES} />
  </section>
);

const TechniqueGroup = ({ name, techniques }: { name: string; techniques: readonly Technique[] }) => (
  <>
    <h3 className="guide-group">{name}</h3>
    <ul className="guide-list">
      {techniques.map((id) => (
        <li key={id}>
          <a className="guide-technique" href={hrefFor({ page: "technique", technique: id })}>
            <span>
              <strong>{TECHNIQUES[id].name}</strong>
              <span>{TECHNIQUE_TEXTS[id].summary}</span>
            </span>
            <Chevron direction="right" />
          </a>
        </li>
      ))}
    </ul>
  </>
);
