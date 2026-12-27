import {
  lastSaveText, savesText, timesText,
} from "../../../backend/src/statistics/savesText";
import type { AppLanguage } from "../../miniapp/api";
import type { Saves } from "../../statistics/api";
import "./saves.css";

/** How often the player kept a teammate alive. */
function SavesCard({ data, language }: { data: Saves; language: AppLanguage }) {
  const t = savesText[language];
  const most = data.people.reduce<Saves["people"][number] | null>(
    (best, person) => person.saved > (best?.saved ?? 0) ? person : best, null,
  );

  return (
    <div className="saves">
      <section className="saves-card">
        <div className="saves-rim" aria-hidden="true" />
        <div className="saves-main">
          <h2>
            <span className="saves-number">{data.saved}</span>{" "}
            <span>{timesText(data.saved, language)}</span>
          </h2>
          <p>{data.last ? lastSaveText(data.last, language) : t.none}</p>
          <img src="/qoplon-wave.svg" alt="" width={215} height={188} />
        </div>
        {data.saved + data.savedMe > 0 ? (
          <dl className="saves-facts">
            {most ? (
              <div>
                <dt>{t.most.replace("{n}", String(most.saved))}</dt>
                <dd>{most.name ?? t.mate}</dd>
              </div>
            ) : null}
            {data.closest === null ? null : (
              <div>
                <dt>{t.closest}</dt>
                <dd>{t.health.replace("{n}", String(data.closest))}</dd>
              </div>
            )}
            <div>
              <dt>{t.savedMe}</dt>
              <dd>{t.count.replace("{n}", String(data.savedMe))}</dd>
            </div>
          </dl>
        ) : null}
      </section>

      <section className="saves-rule">
        <h2>{t.ruleTitle}</h2>
        <ol>
          {t.ruleSteps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        <p>{t.ruleNote.replace("{n}", String(data.matches))}</p>
      </section>
    </div>
  );
}

export default SavesCard;
