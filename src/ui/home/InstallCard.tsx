import { dismissInstall, useInstallWay } from "./install";

/** Explains how to keep the app on the Home Screen, where the browser allows it. */
export function InstallCard() {
  const way = useInstallWay();
  if (!way) return null;
  return (
    <section className="home-install" aria-labelledby="home-install-title">
      <h2 id="home-install-title">{way.kind === "button" ? "Install Sudoku" : "Add Sudoku to your Home Screen"}</h2>
      <p>
        {way.kind === "button"
          ? "It opens full screen, works offline and keeps your games safe."
          : "It opens full screen and works offline. It starts fresh: games and best times from the browser stay here."}
      </p>
      {way.kind === "button" ? (
        <button className="home-button" onClick={way.install}>Install</button>
      ) : (
        <ol>
          <li>Tap Share <ShareSymbol /> in the browser. It may be in the <b>···</b> menu.</li>
          <li>Choose Add to Home Screen.</li>
        </ol>
      )}
      <button className="home-install-close" aria-label="Hide this" onClick={dismissInstall}>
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
