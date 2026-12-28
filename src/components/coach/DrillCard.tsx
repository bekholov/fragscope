import { coachText, drillKinds, peppersOf, peppersPerDrill } from "../../../backend/src/statistics/coachText";
import type { Drill } from "../../../backend/src/statistics/coachText";
import type { AppLanguage } from "../../miniapp/api";
import DrillBars from "./DrillBars";
import DrillPeppers from "./DrillPeppers";
import type { CoachState } from "./useCoach";
import "./coach.css";

const missesShown = 2;

/** Every match that earned a pepper, so they can be counted, and the latest misses. */
function shownResults(results: Drill["results"]) {
  const misses = results.filter((result) => !result.met).slice(-missesShown);
  return results.filter((result) => result.met || misses.includes(result));
}

/** The drill the player is on; nothing until one is started. */
function DrillCard({ coach, language }: { coach: CoachState; language: AppLanguage }) {
  const drill = coach.data?.drill;
  if (!drill) return null;
  const t = coachText[language];
  const sewn = peppersOf(drill);
  const saving = coach.saving !== undefined;
  const goals = coach.data?.goals ?? {};
  const values = drill.results.map((result) => result.value);
  const after = values.length === 0
    ? drill.goal : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  const others = drillKinds.filter((kind) => kind !== drill.kind || drill.finished);

  return (
    <section className={`drill${drill.finished ? " is-done" : ""}`}>
      <DrillPeppers sewn={sewn} />
      <header>
        <p className="drill-name">{t.drill}: {t.names[drill.kind]}</p>
        <h2>{drill.finished ? t.doneTitle : t.left(peppersPerDrill - sewn)}</h2>
      </header>
      <div className="drill-main">
        {drill.finished ? <p>{t.done(drill, after)}</p> : (
          <>
            <p>{t.goalLine(drill.kind, drill.goal)}. {t.tips[drill.kind]}</p>
            {drill.results.length === 0 ? <p className="drill-wait">{t.waiting}</p> : (
              <DrillBars
                kind={drill.kind}
                goal={drill.goal}
                show={t.value}
                bars={shownResults(drill.results).map((result) => ({
                  name: result.map ?? "CS2", value: result.value,
                }))}
              />
            )}
          </>
        )}
        <details open={drill.finished}>
          <summary>{t.other}</summary>
          {drill.finished ? null : <p>{t.rule} {t.replaces}</p>}
          <ul>
            {others.map((kind) => (
              <li key={kind}>
                <button type="button" disabled={saving} onClick={() => void coach.start(kind)}>
                  <b>{coach.saving === kind ? t.starting : t.names[kind]}</b>
                  {goals[kind] === undefined ? null : <span>{t.goalLine(kind, goals[kind])}</span>}
                </button>
              </li>
            ))}
          </ul>
          {drill.finished ? null : (
            <button type="button" className="drill-stop" disabled={saving} onClick={() => void coach.start(null)}>
              {t.stop}
            </button>
          )}
        </details>
        {coach.failed ? <p className="round-problem" role="alert">{t.failed}</p> : null}
      </div>
    </section>
  );
}

export default DrillCard;
