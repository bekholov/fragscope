import { coachText } from "../../../backend/src/statistics/coachText";
import type { AppLanguage } from "../../miniapp/api";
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

/** What Qoplon says about one match: a praise, one thing to fix and its drill. */
function CoachCard({ matchId, map, coach, language }: {
  matchId: string;
  map: string | null;
  coach: CoachState;
  language: AppLanguage;
}) {
  const advice = coach.data?.matches[matchId];
  if (!advice) return null;
  const t = coachText[language];
  const { praise, fault } = advice;
  const drill = coach.data?.drill;
  const running = drill && !drill.finished ? drill : null;
  const saving = coach.saving !== undefined;

  return (
    <section className="coach">
      <div className="coach-top">
        <div>
          <p>{t.title}</p>
          <h4>{praise[0] ? t.praiseTitle(praise[0]) : t.title}</h4>
        </div>
        <img src="/qoplon-wave.svg" alt="" width={215} height={188} />
      </div>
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
          ) : <p className="coach-note">{t.noFault}</p>}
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
    </section>
  );
}

export default CoachCard;
