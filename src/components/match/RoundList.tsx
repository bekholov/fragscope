import { useState } from "react";
import { ClipSteps } from "../../ClipSteps";
import type { AppLanguage } from "../../miniapp/api";
import type { RoundStep } from "../../statistics/api";
import GradeMark from "../moments/GradeMark";
import { pepper } from "../moments/pepper";
import { roundListText, type RoundListText } from "./roundListText";
import { quietKey, roundRows, type RoundMoment, type RoundRow } from "./roundRows";
import { roundId } from "./useRoundList";
import "./roundList.css";

type Actions = {
  /** Records the moment, or the whole round when no moment shows all of it. */
  onCreate: (round: number, moment: RoundMoment | null) => Promise<void>;
  onWatch: (momentId: string) => void;
  errorText: (error: unknown) => string;
};

type Props = Actions & {
  path: RoundStep[];
  moments: RoundMoment[];
  language: AppLanguage;
  /** Without the demo a new round cannot be recorded. */
  demoAvailable: boolean;
  open: boolean;
  onToggle: () => void;
  /** Tells the rounds of this match from those of others on the page. */
  matchId: string;
};

function ClipState({ moment, language, t, onWatch }: {
  moment: RoundMoment; language: AppLanguage; t: RoundListText; onWatch: (id: string) => void;
}) {
  if (moment.progress) return <ClipSteps progress={moment.progress} language={language} />;
  if (moment.clip === "completed") {
    return <button type="button" className="round-watch" onClick={() => onWatch(moment.id)}>{t.watch}</button>;
  }
  return null;
}

function Round({ id, row, t, language, demoAvailable, onCreate, onWatch, errorText }: Actions & {
  id: string; row: RoundRow; t: RoundListText; language: AppLanguage; demoAvailable: boolean;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { step, whole } = row;
  const failed = whole?.clip === "failed" || whole?.clip === "blocked";
  const busy = whole?.clip === "queued" || whole?.clip === "processing" || whole?.clip === "completed";
  const possible = whole ? whole.canCreate : demoAvailable;

  const create = async () => {
    setSending(true);
    setError(null);
    try {
      await onCreate(row.round, whole);
    } catch (reason) {
      setError(errorText(reason));
    }
    setSending(false);
  };

  const result = step.won === null ? null : step.won ? t.won : t.lost;
  const name = t.round.replace("{n}", String(row.round));
  const mark = step.won === null ? "" : step.won ? " is-won" : " is-lost";
  if (step.kills === 0) {
    return (
      <li id={id} className={`round is-quiet${mark}`}>
        <b className="round-number" aria-label={name}>{row.round}</b>
        <p>{t.quiet[quietKey(step)]}</p>
      </li>
    );
  }
  return (
    <li id={id} className={`round grade-${row.grade}${mark}`}>
      <b className="round-number" aria-label={name}>{row.round}<small>{t.inRow}</small></b>
      <div className="round-story">
        <h4><GradeMark grade={row.grade} />{t.kills(step.kills)}</h4>
        {row.special.length > 0 ? <p className="round-special">{row.special.join(", ")}</p> : null}
        <ul className="round-shots">
          {row.shots.map(({ weapon, headshot }, index) => (
            <li key={index} className={headshot ? "is-headshot" : undefined}>
              <svg className="round-pepper" viewBox="-17 -34 38 52" aria-hidden="true">
                <path d={pepper.slice(0, pepper.indexOf("Z") + 1)} fill="currentColor" />
              </svg>
              {weapon}
              {headshot ? (
                <small>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="12" r="6.5" />
                    <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5" />
                  </svg>
                  {t.headshot}
                </small>
              ) : null}
            </li>
          ))}
        </ul>
        <p className="round-end">
          {result ? <span className={step.won ? "is-good" : "is-bad"}>{result}</span> : null}
          <span>{step.died ? t.died : t.survived}</span>
        </p>
        {error || (failed && whole?.problem) || failed ? (
          <p className="round-problem" role={error ? "alert" : undefined}>
            {error ?? whole?.problem ?? t.failed}
          </p>
        ) : null}
      </div>
      {busy && whole ? (
        <ClipState moment={whole} language={language} t={t} onWatch={onWatch} />
      ) : possible ? (
        <button type="button" className="round-create" disabled={sending} onClick={() => void create()}>
          {sending ? t.creating : failed ? t.retry : t.create}
        </button>
      ) : null}
      {row.parts.map((moment) => (
        <div className="round-part" key={moment.id}>
          <p>{moment.title}: {t.kills(moment.kills)}</p>
          <ClipState moment={moment} language={language} t={t} onWatch={onWatch} />
        </div>
      ))}
    </li>
  );
}

/** Every round of the match, with a clip button wherever there was a kill. */
function RoundList({ path, moments, language, demoAvailable, open, onToggle, matchId, ...actions }: Props) {
  const t = roundListText[language];
  if (path.length === 0) return null;
  return (
    <section className="rounds">
      <header>
        <div>
          <h3>{t.title}</h3>
          <p>{demoAvailable ? t.hint : t.expired}</p>
        </div>
        <button type="button" aria-expanded={open} onClick={onToggle}>
          {open ? t.close : t.open}
        </button>
      </header>
      {open ? (
        <ol>
          {roundRows(path, moments).map((row) => (
            <Round
              key={row.round}
              id={roundId(matchId, row.round)}
              row={row}
              t={t}
              language={language}
              demoAvailable={demoAvailable}
              {...actions}
            />
          ))}
        </ol>
      ) : null}
    </section>
  );
}

export default RoundList;
