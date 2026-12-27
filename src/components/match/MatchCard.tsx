import type { ReactNode } from "react";
import type { AppLanguage } from "../../miniapp/api";
import type { MatchResult } from "../../statistics/matchResult";
import { mapPicture } from "./mapPicture";
import { matchText } from "./matchText";
import "./matchCard.css";

type Props = {
  map: string;
  /** Null while the match is not ready: the row then cannot be opened. */
  result: MatchResult | null;
  ready: boolean;
  /** Under the map's name: the time, or what the match is waiting for. */
  note: string;
  faceit: boolean;
  language: AppLanguage;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
};

const scallops = [0, 28, 56];

/** The picture's edge, cut like the rim of a do'ppi. */
function Edge() {
  return (
    <svg className="game-edge" viewBox="104 0 32 84" aria-hidden="true">
      <path className="edge-fill" d={`M104 0H118${scallops.map((y) => `A14 14 0 0 1 118 ${y + 28}`).join("")}H104z`} />
      <g className="edge-line">
        {scallops.map((y) => (
          <g key={y}>
            <path d={`M118 ${y}A14 14 0 0 1 118 ${y + 28}`} strokeWidth="2.4" />
            <path d={`M112 ${y + 8}A6 6 0 0 1 112 ${y + 20}`} strokeWidth="1.5" opacity=".75" />
            <path className="edge-seed" d={`M121 ${y + 14}l4-3 4 3-4 3z`} />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** One match in one line; its rounds open below. */
function MatchCard({ map, result, ready, note, faceit, language, open, onToggle, children }: Props) {
  const t = matchText[language];
  const picture = mapPicture(map);
  const outcome = result?.outcome ?? null;
  const line = (
    <>
      {ready ? (
        <>
          <span className="game-picture">
            {picture ? <img src={picture} alt="" loading="lazy" decoding="async" /> : null}
          </span>
          <Edge />
        </>
      ) : null}
      <span className="game-name">
        <b>{map}</b>
        <small>{note}{faceit ? <i>FACEIT</i> : null}</small>
      </span>
      {ready ? (
        <>
          <span className="game-score">
            {result?.score}
            {outcome ? <span className="game-hidden">{t.outcome[outcome]}</span> : null}
          </span>
          <span className="game-kills">
            {result ? <><b>{result.kills}</b>{t.killWord(result.kills)}</> : null}
          </span>
          <svg className="game-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9l7 7 7-7" /></svg>
        </>
      ) : null}
    </>
  );
  return (
    <article className={`game-card${outcome ? ` is-${outcome}` : ""}${open && ready ? " is-open" : ""}`}>
      {ready ? (
        <h3>
          <button type="button" className="game-line" aria-expanded={open} onClick={onToggle}>{line}</button>
        </h3>
      ) : <h3 className="game-line is-waiting">{line}</h3>}
      {open && ready ? <div className="game-inside">{children}</div> : null}
    </article>
  );
}

export default MatchCard;
