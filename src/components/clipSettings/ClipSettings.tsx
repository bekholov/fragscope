import { useEffect, useId, useRef, useState } from "react";
import type { AppLanguage } from "../../miniapp/api";
import { clipSettingsText, type ClipChoice } from "./clipSettingsText";
import "./clipSettings.css";

const formats = [
  { id: "wide", ratio: "16:9" },
  { id: "vertical", ratio: "9:16" },
  { id: "both", ratio: "16:9 + 9:16" },
] as const;

export type ClipSubject = {
  map: string | null;
  round: number;
  kills: number;
  /** Only FACEIT recordings hold what the teammates said. */
  hasVoices: boolean;
};

type Props = ClipSubject & {
  language: AppLanguage;
  onAnswer: (choice: ClipChoice | null) => void;
};

function ClipSettings({ map, round, kills, hasVoices, language, onAnswer }: Props) {
  const t = clipSettingsText[language];
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [voices, setVoices] = useState(false);
  const [format, setFormat] = useState<ClipChoice["format"]>("wide");

  useEffect(() => {
    const shown = dialog.current;
    shown?.showModal();
    return () => shown?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="clip-settings"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onAnswer(null);
      }}
      onClick={(event) => {
        // The backdrop belongs to the dialog itself, its contents do not.
        if (event.target === event.currentTarget) onAnswer(null);
      }}
    >
      <div>
        <h2 id={`${id}-title`}>{t.title}</h2>
        <p className="clip-settings-subject">{[map, t.round(round)].filter(Boolean).join(", ")}</p>
        <dl>
          <div><dt>{t.kills}</dt><dd>{t.killCount(kills)}</dd></div>
          <div><dt>{t.sound}</dt><dd>{t.always}</dd></div>
        </dl>
        <fieldset>
          <legend>{t.format}</legend>
          <div>
            {formats.map(({ id: item, ratio }) => (
              <label key={item}>
                <input
                  type="radio"
                  name={`${id}-format`}
                  checked={format === item}
                  onChange={() => setFormat(item)}
                />
                <span className="clip-settings-shapes" aria-hidden="true">
                  {item !== "vertical" ? <i /> : null}
                  {item !== "wide" ? <i className="is-tall" /> : null}
                </span>
                <b>{t[item]}</b>
                <small>{ratio}</small>
              </label>
            ))}
          </div>
          <p aria-live="polite" className={format === "both" ? "is-double" : undefined}>
            {t.cost(format === "both" ? 2 : 1)}
          </p>
        </fieldset>
        <label className={hasVoices ? "clip-settings-voices" : "clip-settings-voices is-missing"}>
          <span>
            <b>{t.voices}</b>
            <small id={`${id}-voices`}>{hasVoices ? (voices ? t.on : t.off) : t.none}</small>
          </span>
          {hasVoices ? (
            <input
              type="checkbox"
              role="switch"
              checked={voices}
              aria-describedby={`${id}-voices`}
              onChange={(event) => setVoices(event.target.checked)}
            />
          ) : null}
        </label>
        <footer>
          <button type="button" className="is-main" onClick={() => onAnswer({ voices, format })}>{t.create}</button>
          <button type="button" onClick={() => onAnswer(null)}>{t.cancel}</button>
        </footer>
      </div>
    </dialog>
  );
}

export default ClipSettings;
