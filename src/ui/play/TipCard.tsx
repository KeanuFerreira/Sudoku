import { useEffect, useRef } from "react";
import { describeTip } from "../../game/tips";
import type { ShownTip } from "../../game/tips";
import { hrefFor } from "../router";
import { store } from "../store";
import { CloseIcon } from "./icons";
import { say } from "../../language";

export function TipCard({ shown }: { shown: ShownTip }) {
  const card = useRef<HTMLElement>(null);
  const { title, message, action } = describeTip(shown);
  const { tip, stage } = shown;

  const focusBefore = useRef<Element>(null);
  useEffect(() => {
    focusBefore.current ??= document.activeElement;
    card.current!.focus();
    return () => {
      if (focusBefore.current instanceof HTMLElement) focusBefore.current.focus();
    };
  }, []);

  return (
    <section ref={card} className="play-tip" aria-labelledby="play-tip-title" tabIndex={-1}>
      <h2 id="play-tip-title" className="play-tip-title"><mark>{title}</mark></h2>
      <button type="button" className="play-tip-close" aria-label={say("Close tip", "Tipp schließen")} onClick={() => store.play({ type: "dismiss-tip" })}>
        <CloseIcon />
      </button>
      <p key={stage} className="play-tip-message" tabIndex={0}>{message}</p>
      <div className="play-tip-actions">
        {tip.kind === "step" && stage === "full" && (
          <a className="play-tip-more" href={hrefFor({ page: "technique", technique: tip.step.technique })}>{say("How this works", "So funktioniert das")}</a>
        )}
        <button type="button" className="play-tip-action" onClick={() => store.play({ type: "advance-tip" })}>{action}</button>
      </div>
    </section>
  );
}
