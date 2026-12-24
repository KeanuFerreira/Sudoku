import type { ReactNode } from "react";
import type { Settings } from "../../game/session";
import { store, useApp } from "../store";
import { BackLink } from "./BackLink";
import "./Settings.css";

const MISTAKES: { value: Settings["mistakes"]; name: string; summary: string }[] = [
  { value: "instant", name: "Show right away", summary: "Wrong digits turn red as you write them." },
  { value: "conflicts", name: "Show repeats only", summary: "Only digits that repeat or break the rule of a game mode turn red." },
  { value: "never", name: "Do not show", summary: "Nothing turns red while you play." },
];

const SWITCHES: { key: "cleanNotes" | "highlightPeers" | "showTimer" | "offerFinish"; name: string; summary: string }[] = [
  { key: "cleanNotes", name: "Clear notes automatically", summary: "Writing a digit removes the notes it rules out." },
  { key: "highlightPeers", name: "Highlight what a cell sees", summary: "Shades its row, column and box, and what a game mode adds." },
  { key: "showTimer", name: "Show timer", summary: "Your best times are kept either way." },
  { key: "offerFinish", name: "Offer to finish", summary: "From 80% filled, adds a button that writes the rest once your notes settle it." },
];

export function SettingsPage() {
  const settings = useApp((state) => state.settings);
  return (
    <main className="settings">
      <BackLink />
      <h1>Settings</h1>

      <fieldset className="settings-group">
        <legend>Mistakes</legend>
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
        <legend>While you play</legend>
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
function SettingRow({ name, summary, children }: { name: string; summary: string; children: ReactNode }) {
  return (
    <label className="settings-row">
      <span className="settings-text">
        <span className="settings-name">{name}</span>
        <span className="settings-summary">{summary}</span>
      </span>
      {children}
    </label>
  );
}
