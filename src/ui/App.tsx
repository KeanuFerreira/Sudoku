import { useEffect } from "react";
import { putDownBoard } from "./board/carry";
import { GuidePage } from "./guide/GuidePage";
import { TechniquePage } from "./guide/TechniquePage";
import { HomePage } from "./home/HomePage";
import { PlayPage } from "./play/PlayPage";
import { hrefFor, useRoute } from "./router";
import { SettingsPage } from "./settings/SettingsPage";

export function App() {
  const route = useRoute();
  const address = hrefFor(route);
  useEffect(() => {
    window.scrollTo(0, 0);
    putDownBoard();
  }, [address]);
  switch (route.page) {
    case "home": return <HomePage />;
    case "play": return <PlayPage />;
    case "guide": return <GuidePage />;
    case "technique": return <TechniquePage key={route.technique} technique={route.technique} />;
    case "settings": return <SettingsPage />;
  }
}
