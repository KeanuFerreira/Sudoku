import { useEffect, useRef } from "react";
import { DIFFICULTY_INFO, TECHNIQUE_IDS, TECHNIQUES } from "../../engine/difficulty";
import type { Technique } from "../../engine/difficulty";
import { exampleFor } from "../../engine/examples";
import { hrefFor } from "../router";
import { TECHNIQUE_TEXTS } from "./content";
import { ExampleBoard } from "./ExampleBoard";
import { Chevron, GuideBar } from "./GuideBar";
import "./guide.css";

export function TechniquePage({ technique }: { technique: Technique }) {
  const { name, difficulty } = TECHNIQUES[technique];
  const { idea, spot } = TECHNIQUE_TEXTS[technique];
  const example = exampleFor(technique);
  const heading = useRef<HTMLHeadingElement>(null);

  // Going to the next technique removes the link that had the focus.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <main className="guide">
      <GuideBar backTo="guide" />
      <div className="technique">
        <div className="technique-text">
          <h1 className="guide-title" ref={heading} tabIndex={-1}>{name}</h1>
          <p className="technique-difficulty">{DIFFICULTY_INFO[difficulty].name}</p>
          <h2>The idea</h2>
          <p>{idea}</p>
          <h2>How to spot it</h2>
          <p>{spot}</p>
        </div>
        {example && <ExampleBoard example={example} />}
      </div>
      <Neighbors technique={technique} />
    </main>
  );
}

function Neighbors({ technique }: { technique: Technique }) {
  const index = TECHNIQUE_IDS.indexOf(technique);
  const [previous, next] = [TECHNIQUE_IDS[index - 1], TECHNIQUE_IDS[index + 1]];
  return (
    <nav className="technique-neighbors" aria-label="More techniques">
      {previous && (
        <a className="is-previous" href={hrefFor({ page: "technique", technique: previous })}>
          <Chevron direction="left" />
          <span><small>Previous</small>{TECHNIQUES[previous].name}</span>
        </a>
      )}
      {next && (
        <a className="is-next" href={hrefFor({ page: "technique", technique: next })}>
          <span><small>Next</small>{TECHNIQUES[next].name}</span>
          <Chevron direction="right" />
        </a>
      )}
    </nav>
  );
}
