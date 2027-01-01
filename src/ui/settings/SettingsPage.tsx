import { useState } from "react";
import type { ReactNode } from "react";
import type { Settings } from "../../game/session";
import { store, useApp } from "../store";
import { BackLink } from "./BackLink";
import "./Settings.css";
import { chooseLanguage, chosenLanguage, say } from "../../language";
import type { Language } from "../../language";

/** Each language goes by its own name, so that it can be found from the other one. */
const LANGUAGES: { value: Language | null; name: string; summary?: string }[] = [
  { value: null, name: say("Same as device", "Wie das Gerät"), summary: say("English if the device uses neither.", "Englisch, wenn das Gerät keine von beiden nutzt.") },
  { value: "en", name: "English" },
  { value: "de", name: "Deutsch" },
];

const MISTAKES: { value: Settings["mistakes"]; name: string; summary: string }[] = [
  { value: "instant", name: say("Show right away", "Sofort zeigen"), summary: say("Wrong digits turn red as you write them.", "Falsche Ziffern werden beim Eintragen rot.") },
  { value: "conflicts", name: say("Show repeats only", "Nur Wiederholungen zeigen"), summary: say("Only digits that repeat or break the rule of a game mode turn red.", "Nur Ziffern, die sich wiederholen oder die Regel eines Spielmodus brechen, werden rot.") },
  { value: "never", name: say("Do not show", "Nicht zeigen"), summary: say("Nothing turns red while you play.", "Beim Spielen wird nichts rot.") },
];

const SWITCHES: { key: "cleanNotes" | "highlightPeers" | "showTimer" | "offerFinish"; name: string; summary: string }[] = [
  { key: "cleanNotes", name: say("Clear notes automatically", "Notizen automatisch aufräumen"), summary: say("Writing a digit removes the notes it rules out.", "Eine eingetragene Ziffer entfernt die Notizen, die sie ausschließt.") },
  { key: "highlightPeers", name: say("Highlight what a cell sees", "Hervorheben, was ein Feld sieht"), summary: say("Shades its row, column and box, and what a game mode adds.", "Schattiert seine Zeile, seine Spalte, seinen Block und was ein Spielmodus ergänzt.") },
  { key: "showTimer", name: say("Show timer", "Zeit anzeigen"), summary: say("Your best times are kept either way.", "Deine Bestzeiten werden so oder so gespeichert.") },
  { key: "offerFinish", name: say("Offer to finish", "Ausfüllen anbieten"), summary: say("From 80% filled, adds a button that writes the rest once your notes settle it.", "Ab 80 % erscheint eine Taste, die den Rest einträgt, sobald deine Notizen ihn festlegen.") },
];

export function SettingsPage() {
  const settings = useApp((state) => state.settings);
  const [choice, setChoice] = useState(chosenLanguage);
  const changeLanguage = (next: Language | null) => {
    setChoice(next);
    if (!chooseLanguage(next)) return;
    store.save();
    window.location.reload();
  };
  return (
    <main className="settings">
      <BackLink />
      <h1>{say("Settings", "Einstellungen")}</h1>

      <fieldset className="settings-group">
        <legend>{say("Language", "Sprache")}</legend>
        <div className="settings-list">
          {LANGUAGES.map(({ value, name, summary }) => (
            <SettingRow key={name} name={name} summary={summary} language={value}>
              <input
                className="settings-radio"
                type="radio"
                name="language"
                checked={choice === value}
                onChange={() => changeLanguage(value)}
              />
            </SettingRow>
          ))}
        </div>
      </fieldset>

      <fieldset className="settings-group">
        <legend>{say("Mistakes", "Fehler")}</legend>
        <div className="settings-list">
          {MISTAKES.map(({ value, name, summary }) => (
            <SettingRow key={value} name={name} summary={summary}>
              <input
                className="settings-radio"
                type="radio"
                name="mistakes"
                checked={settings.mistakes === value}
                onChange={() => store.changeSettings({ mistakes: value })}
              />
            </SettingRow>
          ))}
        </div>
      </fieldset>

      <fieldset className="settings-group">
        <legend>{say("While you play", "Beim Spielen")}</legend>
        <div className="settings-list">
          {SWITCHES.map(({ key, name, summary }) => (
            <SettingRow key={key} name={name} summary={summary}>
              <input
                className="settings-switch"
                type="checkbox"
                role="switch"
                checked={settings[key]}
                onChange={(event) => store.changeSettings({ [key]: event.target.checked })}
              />
            </SettingRow>
          ))}
        </div>
      </fieldset>
    </main>
  );
}

/** One line of a list. All of it is the label, so a tap anywhere changes the setting. */
function SettingRow({ name, summary, language, children }: {
  name: string;
  summary?: string;
  /** The language of the name, if it isn't the app's. */
  language?: Language | null;
  children: ReactNode;
}) {
  return (
    <label className="settings-row">
      <span className="settings-text">
        <span className="settings-name" lang={language ?? undefined}>{name}</span>
        {summary && <span className="settings-summary">{summary}</span>}
      </span>
      {children}
    </label>
  );
}
