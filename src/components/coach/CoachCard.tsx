import { coachText } from "../../../backend/src/statistics/coachText";
import type { AppLanguage } from "../../miniapp/api";
import type { RoundStep } from "../../statistics/api";
import { matchText } from "../match/matchText";
import { pepper } from "../moments/pepper";
import DrillBars from "./DrillBars";
import type { CoachState } from "./useCoach";
import "./coach.css";

function Pepper() {
  return (
    <svg viewBox="-20 -36 42 54" aria-hidden="true">
      <path d={pepper.slice(0, pepper.indexOf("Z") + 1)} fill="currentColor" />
    </svg>
  );
}

/** The side that lost the match: well under half of its rounds, and worse than the other. */
function weakSide(path: RoundStep[]) {
  const sides = (["ct", "t"] as const).map((side) => {
    const played = path.filter((step) => step.side === side && step.won !== null);
    return { side, played: played.length, won: played.filter((step) => step.won).length };
  }).sort((left, right) => left.won / Math.max(1, left.played) - right.won / Math.max(1, right.played));
  const [worse, other] = sides;
  return worse.played >= 6 && other.played >= 6 && worse.won * 5 <= worse.played * 2 &&
    other.won / other.played - worse.won / worse.played >= 0.15 ? worse : null;
}

/** What Qoplon says about one match: a praise, one thing to fix and its drill. */
function CoachCard({ matchId, map, won, path, coach, language }: {
  matchId: string;
  map: string | null;
  /** Null for a draw or when the score is not known. */
  won: boolean | null;
  path: RoundStep[];
  coach: CoachState;
  language: AppLanguage;
}) {
  const advice = coach.data?.matches[matchId];
  if (!advice) return null;
  const t = coachText[language];
  const { praise, fault, mistakes } = advice;
  const drill = coach.data?.drill;
  const running = drill && !drill.finished ? drill : null;
  const saving = coach.saving !== undefined;
  const drilled = drill?.results.find((result) => result.matchId === matchId);
  const lostOn = won === false ? weakSide(path) : null;

  return (
    <section className="coach">
      <div className="coach-top">
        <div>
          <p>{t.title}</p>
          <h4>
            {drilled ? t.verdict(won, drilled.met) : praise[0] ? t.praiseTitle(praise[0]) : t.title}
          </h4>
        </div>
        <img src={won === false && !drilled?.met ? "/qoplon-calm.webp" : "/qoplon.webp"} alt="" width={215} height={188} />
      </div>
      {drill && drilled ? (
        <p className={`coach-verdict${drilled.met ? " is-met" : ""}`}>
          {t.measures[drill.kind]}: {t.value(drill.kind, drilled.value)}. {t.goalLine(drill.kind, drill.goal)}.
        </p>
      ) : null}
      <div className={`coach-body${fault ? " has-drill" : ""}`}>
        <div className="coach-words">
          <div className="is-good">
            <Pepper />
            <div>
              <h5>{t.good}</h5>
              {praise.map((item) => <p key={item.kind}>{t.praise(item)}</p>)}
            </div>
          </div>
          {fault ? (
            <div className="is-fix">
              <Pepper />
              <div>
                <h5>{t.fix}</h5>
                <p>{t.fault(fault)} {t.tips[fault.kind]}</p>
              </div>
            </div>
          ) : mistakes.length === 0 ? <p className="coach-note">{t.noFault}</p> : null}
        </div>
        {fault ? (
          <div className="coach-drill">
            <h5>{t.drill}: {t.names[fault.kind]}</h5>
            <p>{t.measures[fault.kind]}</p>
            <DrillBars
              kind={fault.kind}
              goal={fault.goal}
              show={t.value}
              bars={[
                ...(fault.previous
                  ? [{ name: fault.previous.map ?? t.map, value: fault.previous.value }] : []),
                { name: map ?? t.thisMatch, value: fault.value },
              ]}
            />
            <p>{t.goalLine(fault.kind, fault.goal)}.</p>
            {running ? (
              running.kind === fault.kind ? <p className="coach-running">{t.running}</p> : null
            ) : (
              <>
                <button type="button" className="round-create" disabled={saving} onClick={() => void coach.start(fault.kind)}>
                  {coach.saving === fault.kind ? t.starting : t.start}
                </button>
                {coach.failed ? <p className="round-problem" role="alert">{t.failed}</p> : null}
              </>
            )}
          </div>
        ) : null}
      </div>
      {mistakes.length > 0 || lostOn ? (
        <div className="coach-mistakes">
          {mistakes.length > 0 ? <h5>{t.mistakes}</h5> : null}
          {lostOn ? <p>{t.weakSide(lostOn.side, lostOn.won, lostOn.played)}</p> : null}
          <ol>
            {mistakes.map((mistake) => {
              const { title, text } = t.mistake(mistake);
              return (
                <li key={mistake.round}>
                  <strong aria-hidden="true">{mistake.round}</strong>
                  <p><b><span>{matchText[language].round(mistake.round)}: </span>{title}</b>{text}</p>
                </li>
              );
            })}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

export default CoachCard;
