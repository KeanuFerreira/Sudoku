import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { language } from "./language";
import { App } from "./ui/App";
import { UpdateProvider } from "./ui/home/updates";
import "./ui/tokens.css";

// Screen readers choose their voice by this, and browsers offer to translate a page by it.
document.documentElement.lang = language;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <UpdateProvider>
      <App />
    </UpdateProvider>
  </StrictMode>,
);
