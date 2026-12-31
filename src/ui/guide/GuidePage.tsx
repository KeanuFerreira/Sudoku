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
import { say } from "../../language";

export function GuidePage() {
  useEffect(returnToLastTechnique, []);
  return (
    <main className="guide">
      <GuideBar backTo="home" />
      <h1 className="guide-title">{say("Guide", "Anleitung")}</h1>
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
    <h2>{say("How to play", "So wird gespielt")}</h2>
    {say(
      <p>
      Fill the board so that every row, every column and every 3 by 3 box has the digits 1 to 9, once each.
      The printed digits are your start and never change. You never have to guess: there is only one solution,
      and you can reason your way to it.
      </p>,
      <p>
      Fülle das Brett so, dass jede Zeile, jede Spalte und jeder Block aus 3 mal 3 Feldern die Ziffern 1 bis 9 je
      einmal enthält. Die gedruckten Ziffern sind dein Anfang und ändern sich nie. Du musst nie raten: Es gibt nur
      eine Lösung, und du kannst sie durch Nachdenken finden.
      </p>,
    )}
  </section>
);

const SeeingADigit = () => (
  <section className="guide-section">
    <h2>{say("Seeing where a digit is", "Sehen, wo eine Ziffer ist")}</h2>
    {say(
      <p>
      Hold a digit, on its key or on the board. Every one of it lights up, and so does every note of it. That lasts
      until your next move and changes nothing.
      </p>,
      <p>
      Halte eine Ziffer gedrückt, auf ihrer Taste oder auf dem Brett. Alle gleichen Ziffern leuchten auf und alle
      Notizen mit ihr auch. Das hält bis zu deinem nächsten Zug und ändert nichts.
      </p>,
    )}
  </section>
);

const WritingNotes = () => (
  <section className="guide-section">
    <h2>{say("Writing notes", "Notizen schreiben")}</h2>
    {say(
      <p>
      Notes are small digits that remind you what could go in a cell. Turn on Notes, pick a cell and press digits
      to add them or take them out. There are quicker ways too.
      </p>,
      <p>
      Notizen sind kleine Ziffern, die dich daran erinnern, was in ein Feld passen könnte. Schalte „Notiz“ ein, wähle
      ein Feld und drück Ziffern, um sie hinzuzufügen oder wegzunehmen. Es geht auch schneller.
      </p>,
    )}
    <ul className="guide-ways">
      <li className="has-picture">
        <DragPicture />
        <div>
          <h3>{say("Note several cells at once", "In mehreren Feldern zugleich notieren")}</h3>
          <p>{say("Drag across the cells, then press digits. Each one is noted in every cell where it can go.", "Zieh über die Felder und drück dann Ziffern. Jede wird in allen Feldern notiert, in die sie passt.")}</p>
        </div>
      </li>
      <li className="has-picture">
        <PaintPicture />
        <div>
          <h3>{say("Take a digit in hand", "Eine Ziffer in die Hand nehmen")}</h3>
          {say(
            <p>
            Tap a selected cell again to let go of it. With no cell selected, press a digit. Then tap cells to write it,
            or turn on Notes and drag to note it as you go.
            </p>,
            <p>
            Tippe ein ausgewähltes Feld noch einmal an, um es loszulassen. Drück eine Ziffer, wenn kein Feld ausgewählt
            ist. Tippe dann Felder an, um sie einzutragen, oder schalte „Notiz“ ein und zieh, um sie nebenbei zu notieren.
            </p>,
          )}
        </div>
      </li>
      <li>
        <h3>{say("Fill notes", "Autonotiz")}</h3>
        <p>{say("Writes every possible digit in every empty cell, ready for you to cross off. What you have crossed off already stays off.", "Schreibt jede mögliche Ziffer in jedes leere Feld, bereit zum Streichen. Was du schon gestrichen hast, bleibt gestrichen.")}</p>
      </li>
      <li>
        <h3>{say("Let notes tidy themselves", "Notizen räumen sich selbst auf")}</h3>
        <p>{say("Place a digit and the notes it rules out go away. Erase it and they come back, along with the cell's own.", "Trag eine Ziffer ein, und die Notizen, die sie ausschließt, verschwinden. Lösch sie, und sie kommen zurück, auch die des Felds selbst.")}</p>
        <PlacingPicture />
      </li>
      <li>
        <h3>{say("Finish", "Ausfüllen")}</h3>
        {say(
          <p>
          Turn on "Offer to finish" in the settings. Once 80% is filled and the cells with one note settle all the
          others, Finish takes the place of Fill notes and writes the rest. If a digit is wrong, it isn't there.
          </p>,
          <p>
          Schalte in den Einstellungen „Ausfüllen anbieten“ ein. Sobald 80 % gefüllt sind und die Felder mit einer Notiz
          alle anderen festlegen, ersetzt „Ausfüllen“ die Taste „Autonotiz“ und trägt den Rest ein. Ist eine Ziffer
          falsch, erscheint es nicht.
          </p>,
        )}
      </li>
      <li>
        <h3>{say("Undo anything", "Alles rückgängig machen")}</h3>
        <p>{say("Undo takes back any of this, one step at a time.", "Mit „Zurück“ machst du all das Schritt für Schritt rückgängig.")}</p>
      </li>
    </ul>
  </section>
);

const ColoringCells = () => (
  <section className="guide-section">
    <h2>{say("Coloring cells", "Felder färben")}</h2>
    {say(
      <p>
      Colors show you which cells belong together and change nothing else. Turn on Colors, pick one and tap cells or
      drag over them. The same color again takes it off.
      </p>,
      <p>
      Farben zeigen dir, welche Felder zusammengehören, und ändern sonst nichts. Schalte „Farbe“ ein, wähle eine und
      tippe Felder an oder zieh darüber. Dieselbe Farbe noch einmal nimmt sie wieder weg.
      </p>,
    )}
    <ul className="guide-ways">
      <li className="has-picture">
        <ColorsPicture />
        <div>
          <h3>{say("Follow one digit", "Eine Ziffer verfolgen")}</h3>
          {say(
            <p>
            With no cell selected, press the digit, then turn on Colors. Its notes stay lit while you color the places
            where it can go.{" "}
            <a href={hrefFor({ page: "technique", technique: "simple-coloring" })}>{TECHNIQUES["simple-coloring"].name}</a>{" "}
            shows what that tells you.
            </p>,
            <p>
            Drück die Ziffer, während kein Feld ausgewählt ist, und schalte dann „Farbe“ ein. Ihre Notizen leuchten weiter,
            während du ihre möglichen Plätze färbst.{" "}
            <a href={hrefFor({ page: "technique", technique: "simple-coloring" })}>{TECHNIQUES["simple-coloring"].name}</a>{" "}
            zeigt, was dir das verrät.
            </p>,
          )}
        </div>
      </li>
    </ul>
  </section>
);

const AskingForTips = () => (
  <section className="guide-section">
    <h2>{say("Asking for a tip", "Nach einem Tipp fragen")}</h2>
    <p>{say("A tip finds the easiest next step and gives away only as much as you want.", "Ein Tipp findet den leichtesten nächsten Schritt und verrät nur so viel, wie du willst.")}</p>
    <ol className="guide-stages">
      {say(
        <li><mark>A nudge</mark> names the technique and where to look.</li>,
        <li><mark>Ein Hinweis</mark> nennt die Technik und wo du suchen sollst.</li>,
      )}
      {say(
        <li><mark>Show me</mark> marks the pattern on the board and explains why it works.</li>,
        <li><mark>Zeig es mir</mark> markiert das Muster auf dem Brett und erklärt, warum es funktioniert.</li>,
      )}
      {say(
        <li><mark>The last button</mark> makes the move for you: it places the digit or removes the notes.</li>,
        <li><mark>Die letzte Taste</mark> macht den Zug für dich: Sie trägt die Ziffer ein oder streicht die Notizen.</li>,
      )}
    </ol>
    <p>{say("If a digit on the board is wrong, the tip says so first.", "Ist eine Ziffer auf dem Brett falsch, sagt der Tipp das zuerst.")}</p>
  </section>
);

const GameModes = () => (
  <section className="guide-section">
    <h2>{say("Game modes", "Spielmodi")}</h2>
    {say(
      <p>
      Each one is classic sudoku with a single rule added or bent, and tips know that rule. The techniques all work
      there too, except for Unique Rectangle and BUG+1.
      </p>,
      <p>
      Jeder ist klassisches Sudoku mit einer einzigen neuen oder geänderten Regel, und die Tipps kennen sie. Auch die
      Techniken funktionieren dort alle, außer Eindeutiges Rechteck und BUG+1.
      </p>,
    )}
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

const SHIFT = say("Shift", "Umschalt");
const ARROWS = say("Arrows", "Pfeile");
const SHORTCUTS: [keys: string[], action: string][] = [
  [["1", "to", "9"], say("Write a digit", "Eine Ziffer eintragen")],
  [[SHIFT, "1", "to", "9"], say("Note a digit", "Eine Ziffer notieren")],
  [["N"], say("Turn Notes on or off", "„Notiz“ ein- oder ausschalten")],
  [["C"], say("Turn Colors on or off", "„Farbe“ ein- oder ausschalten")],
  [["1", "to", "4"], say("Color a cell, with Colors on", "Ein Feld färben, wenn „Farbe“ an ist")],
  [[ARROWS], say("Move to another cell", "Zu einem anderen Feld gehen")],
  [[SHIFT, ARROWS], say("Select more cells", "Mehr Felder auswählen")],
  [[say("Backspace", "Rücktaste")], say("Erase", "Löschen")],
  [[/Mac|iP/.test(navigator.platform) ? "Cmd" : say("Ctrl", "Strg"), "Z"], say("Undo", "Rückgängig machen")],
  [["H"], say("Ask for a tip", "Nach einem Tipp fragen")],
];

const Shortcuts = () => (
  <section className="guide-section guide-shortcuts">
    <h2>{say("Keyboard shortcuts", "Tastenkürzel")}</h2>
    <dl>
      {SHORTCUTS.map(([keys, action]) => (
        <div key={action}>
          <dt>{keys.map((key) => (key === "to" ? say(" to ", " bis ") : <kbd key={key}>{key}</kbd>))}</dt>
          <dd>{action}</dd>
        </div>
      ))}
    </dl>
  </section>
);

const Techniques = () => (
  <section className="guide-section">
    <h2>{say("Techniques", "Techniken")}</h2>
    {say(
      <p>
      Each one comes with an example to try, and you can practice the harder ones
      under <a href={hrefFor({ page: "learn" })}>Learn</a>. Two cells <em>see</em> each other when they share a row,
      column or box. Some game modes add another way, such as a diagonal.
      </p>,
      <p>
      Zu jeder gibt es ein Beispiel zum Ausprobieren, und die schwereren kannst du
      unter <a href={hrefFor({ page: "learn" })}>Lernen</a> üben. Zwei Felder <em>sehen</em> sich, wenn sie eine Zeile,
      eine Spalte oder einen Block teilen. Manche Spielmodi ergänzen einen weiteren Weg, zum Beispiel eine Diagonale.
      </p>,
    )}
    {DIFFICULTIES.map((difficulty) => (
      <TechniqueGroup
        key={difficulty}
        name={DIFFICULTY_INFO[difficulty].name}
        techniques={CLASSIC_TECHNIQUES.filter((id) => TECHNIQUES[id].difficulty === difficulty)}
      />
    ))}
    <TechniqueGroup name={say("Game modes", "Spielmodi")} techniques={TWIST_TECHNIQUES} />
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
