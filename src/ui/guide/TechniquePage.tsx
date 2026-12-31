import { useEffect, useRef } from "react";
import { CLASSIC_TECHNIQUES, DIFFICULTY_INFO, TECHNIQUES, TWIST_TECHNIQUES } from "../../engine/difficulty";
import type { Technique } from "../../engine/difficulty";
import { exampleFor } from "../../engine/examples";
import { isLesson } from "../../engine/learn/chapters";
import { hrefFor } from "../router";
import { TECHNIQUE_TEXTS } from "./content";
import { ExampleBoard } from "./ExampleBoard";
import { Chevron, GuideBar } from "./GuideBar";
import "./guide.css";
import { say } from "../../language";

export function TechniquePage({ technique }: { technique: Technique }) {
  const { name, difficulty } = TECHNIQUES[technique];
  const { idea, limit, spot } = TECHNIQUE_TEXTS[technique];
  const heading = useRef<HTMLHeadingElement>(null);

  // Going to the next technique removes the link that had the focus.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <main className="guide">
      <GuideBar backTo="guide" />
      <div className="technique">
        <div className="technique-text">
          <header className="technique-header">
            <h1 className="guide-title" ref={heading} tabIndex={-1}>{name}</h1>
            <p className="technique-difficulty">{DIFFICULTY_INFO[difficulty].name}</p>
            {isLesson(technique) && (
              <a className="technique-practice" href={hrefFor({ page: "lesson", course: technique })}>{say("Practice", "Üben")}</a>
            )}
          </header>
          <h2>{say("The idea", "Die Idee")}</h2>
          <p>{idea}</p>
          {limit && <p>{limit}</p>}
          <h2>{say("How to spot it", "So findest du es")}</h2>
          <p>{spot}</p>
        </div>
        <ExampleBoard example={exampleFor(technique)} />
      </div>
      <Neighbors technique={technique} />
    </main>
  );
}

/** In the order of the guide. */
const ORDER = [...CLASSIC_TECHNIQUES, ...TWIST_TECHNIQUES];

function Neighbors({ technique }: { technique: Technique }) {
  const index = ORDER.indexOf(technique);
  const [previous, next] = [ORDER[index - 1], ORDER[index + 1]];
  return (
    <nav className="technique-neighbors" aria-label={say("More techniques", "Weitere Techniken")}>
      {previous && (
        <a className="is-previous" href={hrefFor({ page: "technique", technique: previous })}>
          <Chevron direction="left" />
          <span><small>{say("Previous", "Vorige")}</small>{TECHNIQUES[previous].name}</span>
        </a>
      )}
      {next && (
        <a className="is-next" href={hrefFor({ page: "technique", technique: next })}>
          <span><small>{say("Next", "Nächste")}</small>{TECHNIQUES[next].name}</span>
          <Chevron direction="right" />
        </a>
      )}
    </nav>
  );
}
