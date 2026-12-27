import type { AppLanguage } from "../../miniapp/api";
import type { FaceitDemoProcessing } from "../../statistics/api";
import { matchResult } from "../../statistics/matchResult";
import { gradeRank } from "../../statistics/momentGrade";
import MatchTimeline, { type TimelineMoment } from "../moments/MatchTimeline";
import { pepper } from "../moments/pepper";
import { halfScores } from "./halfScores";
import { matchBoardText } from "./matchBoardText";
import "./matchBoard.css";

type Player = NonNullable<FaceitDemoProcessing["player"]>;

type Props = {
  player: Player;
  rounds: number;
  language: AppLanguage;
  moments: TimelineMoment[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Opens the round below the board. */
  onRound?: (round: number) => void;
  /** Names the timeline that stands in when the rounds are unknown. */
  timelineLabel: string;
};

function Pepper() {
  return (
    <svg viewBox="-17 -34 38 52" aria-hidden="true">
      <path d={pepper.slice(0, pepper.indexOf("Z") + 1)} fill="currentColor" />
    </svg>
  );
}

/** One match in plain words: the score, four numbers and every round. */
function MatchBoard({ player, rounds, language, moments, selectedId, onSelect, onRound, timelineLabel }: Props) {
  const t = matchBoardText[language];
  const result = matchResult({ player, round_count: rounds });
  if (!result) return null;
  const path = player.rounds ?? [];
  const halves = halfScores(path);
  const useful = player.useful_rounds ?? null;
  const facts = [
    { value: result.kills, name: t.kills, hint: t.deaths.replace("{n}", String(result.deaths)) },
    result.damagePerRound === null
      ? null
      : { value: result.damagePerRound, name: t.damage, hint: t.damageHint },
    useful === null || result.kast === null
      ? null
      : {
        value: `${useful}/${rounds}`, name: t.useful,
        hint: t.usefulHint.replace("{n}", String(result.kast)),
      },
    result.rating === null
      ? null
      : { value: result.rating.toFixed(2), name: t.rating, hint: t.ratingHint },
  ].filter((fact) => fact !== null);
  const [own, enemy] = result.score?.split(":") ?? [];

  return (
    <div className="board">
      <div className="board-rim" aria-hidden="true" />
      <div className="board-top">
        {result.outcome ? (
          <div className={`board-score is-${result.outcome}`}>
            <p><strong>{own}</strong><span>{t.yours}</span></p>
            <b>{t.outcome[result.outcome]}</b>
            <p><strong>{enemy}</strong><span>{t.theirs}</span></p>
          </div>
        ) : null}
        <ul className="board-facts">
          {facts.map((fact) => (
            <li key={fact.name}>
              <strong>{fact.value}</strong>
              <p><b>{fact.name}</b><span>{fact.hint}</span></p>
            </li>
          ))}
        </ul>
      </div>
      <div className="board-path">
        {path.length === 0 ? (
          <MatchTimeline
            rounds={rounds}
            label={timelineLabel}
            moments={moments}
            selectedId={selectedId}
            onSelect={onSelect}
          />
        ) : (
          <>
            <div className="board-path-head">
              <h3>{t.path}</h3>
              {halves ? (
                <p>{t.halves.replace("{a}", halves[0]).replace("{b}", halves[1])}</p>
              ) : null}
            </div>
            <ol aria-label={t.path}>
              {path.map((step, index) => {
                const round = index + 1;
                const moment = moments
                  .filter((item) => item.round === round)
                  .sort((left, right) => gradeRank(right.grade) - gradeRank(left.grade))[0];
                const swapped = index > 0 && step.side && path[index - 1].side &&
                  step.side !== path[index - 1].side;
                const label = [
                  moment?.label ?? t.round.replace("{n}", String(round)),
                  step.kills > 0 ? t.roundKills.replace("{n}", String(step.kills)) : null,
                  step.died ? t.died : null,
                  step.won === null ? null : step.won ? t.won : t.lost,
                ].filter(Boolean).join(", ");
                const picture = (
                  <>
                    <span className="board-kills">
                      {Array.from({ length: step.kills }, (_, kill) => <Pepper key={kill} />)}
                    </span>
                    <i className={step.won === null ? "" : step.won ? "is-won" : "is-lost"} />
                    <em>{step.died ? "×" : ""}</em>
                    <small>{round}</small>
                  </>
                );
                const className = [
                  moment ? `has-moment grade-${moment.grade}` : "", swapped ? "is-swap" : "",
                ].join(" ").trim();
                return (
                  <li key={round} className={className || undefined}>
                    {onRound ? (
                      <button
                        type="button"
                        aria-label={label}
                        title={label}
                        onClick={() => onRound(round)}
                      >
                        {picture}
                      </button>
                    ) : (
                      <span className="board-round" role="img" aria-label={label} title={label}>
                        {picture}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
            <ul className="board-key" aria-hidden="true">
              <li className="key-kill"><Pepper />{t.kill}</li>
              <li><em>×</em>{t.died}</li>
              <li><i className="is-won" />{t.won}</li>
              <li><i className="is-lost" />{t.lost}</li>
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

export default MatchBoard;
