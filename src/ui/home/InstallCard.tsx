import { dismissInstall, useInstallWay } from "./install";
import { say } from "../../language";

/** Explains how to keep the app on the Home Screen, where the browser allows it. */
export function InstallCard() {
  const way = useInstallWay();
  if (!way) return null;
  return (
    <section className="home-install" aria-labelledby="home-install-title">
      <h2 id="home-install-title">{say(
        way.kind === "button" ? "Install Sudoku" : "Add Sudoku to your Home Screen",
        way.kind === "button" ? "Sudoku installieren" : "Sudoku zum Home-Bildschirm hinzufügen",
      )}</h2>
      <p>
        {way.kind === "button"
          ? say(
            "It opens full screen, works offline and keeps your games safe.",
            "Es öffnet sich im Vollbild, läuft offline und bewahrt deine Spiele sicher auf.",
          )
          : say(
            "It opens full screen and works offline. It starts fresh: games and best times from the browser stay here.",
            "Es öffnet sich im Vollbild und läuft offline. Es fängt neu an: Spiele und Bestzeiten aus dem Browser bleiben hier.",
          )}
      </p>
      {way.kind === "button" ? (
        <button className="home-button" onClick={way.install}>{say("Install", "Installieren")}</button>
      ) : (
        <ol>
          <li>{say(
            <>Tap Share <ShareSymbol /> in the browser. It may be in the <b>···</b> menu.</>,
            <>Tippe im Browser auf Teilen <ShareSymbol />. Es kann im Menü <b>···</b> stecken.</>,
          )}</li>
          <li>{say("Choose Add to Home Screen.", "Wähle „Zum Home-Bildschirm“.")}</li>
        </ol>
      )}
      <button className="home-install-close" aria-label={say("Hide this", "Ausblenden")} onClick={dismissInstall}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </section>
  );
}

const ShareSymbol = () => (
  <svg className="home-share" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 15V3M8 7l4-4 4 4M8 10H5.5v11h13V10H16" />
  </svg>
);
