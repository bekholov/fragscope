import { useCallback, useState, type ReactNode } from "react";
import { coachText } from "../../../backend/src/statistics/coachText";
import {
  drillOfSkill, growthPeriods, growthText, matchesForSkills, matchesForStyle,
  type Change, type Growth, type GrowthPeriod, type Mate, type PeriodGrowth, type Plan, type Skill, type Style,
} from "../../../backend/src/statistics/growthText";
import { dayText } from "../../dayText";
import type { AppLanguage } from "../../miniapp/api";
import { formatWeaponName } from "../../statistics/weaponName";
import { useLoad } from "../../useLoad";
import type { CoachState } from "../coach/useCoach";
import { mapPicture } from "../match/mapPicture";
import { pepper } from "../moments/pepper";
import SkillHat from "./SkillHat";
import TrendChart from "./TrendChart";
import "./growth.css";

type Props = {
  language: AppLanguage;
  /** Must be stable: a new one reads everything again. */
  read: () => Promise<Growth>;
  coach: CoachState;
  /** What the mini app keeps under its growth. */
  children?: ReactNode;
};

const Pepper = ({ filled }: { filled: boolean }) => (
  <svg className={filled ? "is-filled" : undefined} viewBox="-20 -36 42 54" aria-hidden="true">
    <path d={pepper.slice(0, pepper.indexOf("Z") + 1)} />
  </svg>
);

function Skills({ skills, coach, language }: {
  skills: NonNullable<Growth["skills"]>;
  coach: CoachState;
  language: AppLanguage;
}) {
  const t = growthText[language];
  const known = skills.items.filter((skill): skill is Skill & { score: number; value: number; usual: number } =>
    skill.score !== null);
  const weak = [...known].sort((left, right) => left.score - right.score)[0];
  const running = coach.data?.drill && !coach.data.drill.finished ? coach.data.drill.kind : null;
  const kind = weak ? drillOfSkill[weak.id] : null;
  return (
    <>
      <section className="skills">
        <SkillHat
          skills={skills.items}
          label={known.map((skill) => `${t.skill[skill.id]} ${skill.score}`).join(", ")}
        />
        <div>
          <h2>{t.skillsTitle}</h2>
          <p>{t.skillsText(skills.matches)}</p>
          <ul>
            {skills.items.map((skill) => (
              <li key={skill.id} className={`is-${skill.id}`}>
                <i />
                <div>
                  <b>{t.skill[skill.id]}</b>
                  <small>{skill.value === null ? t.skillUnknown : t.skillValue(skill.id, skill.value)}</small>
                </div>
                <strong>{skill.score ?? "?"}</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>
      {weak && kind ? (
        <section className="weak">
          <img src={weak.score >= 50 ? "/qoplon.webp" : "/qoplon-calm.webp"} alt="" />
          <div>
            <h3>{weak.score >= 50 ? t.fullTitle : t.weakTitle(t.skill[weak.id])}</h3>
            <p>
              {weak.score >= 50
                ? t.fullText(t.skill[weak.id]) : t.weakText[weak.id](weak.value, weak.usual)}
              {" "}{coachText[language].tips[kind]}
            </p>
            {running === kind ? <p className="weak-running">{t.running}</p> : coach.data ? (
              <>
                <button
                  type="button"
                  className="growth-start"
                  disabled={coach.saving !== undefined}
                  onClick={() => void coach.start(kind)}
                >
                  {coach.saving === kind ? t.starting : `${t.start}: ${coachText[language].names[kind]}`}
                </button>
                {running ? <p className="growth-note">{t.replaces}</p> : null}
                {coach.failed ? <p className="weak-problem" role="alert">{t.startFailed}</p> : null}
              </>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  );
}

function PlanCard({ plan, language }: { plan: Plan; language: AppLanguage }) {
  const [t, words] = [growthText[language], coachText[language]];
  return (
    <section className="week-plan">
      <header>
        <h3>{t.plan}</h3>
        <p>{t.planDates(dayText(plan.from, language), dayText(plan.to, language))}</p>
      </header>
      {plan.tasks.length === 0 ? <p>{t.planFine}</p> : (
        <ol>
          {plan.tasks.map((task) => (
            <li key={task.kind}>
              <div>
                <h4>{words.names[task.kind]}</h4>
                <p>
                  {words.measures[task.kind]}: {t.planAverage} {words.value(task.kind, task.value)}.
                  {task.map ? ` ${t.planMap(task.map.name, words.value(task.kind, task.map.value))}` : ""}
                </p>
                <p className="plan-tip">{words.tips[task.kind]}</p>
              </div>
              <div className="plan-goal">
                <b>{words.goalLine(task.kind, task.goal)}</b>
                {task.played === 0 ? <small>{t.planWait}</small> : (
                  <>
                    <span>
                      {Array.from({ length: Math.min(7, task.played) }, (_, index) => (
                        <Pepper key={index} filled={index < Math.min(7, task.met)} />
                      ))}
                    </span>
                    <small>{t.planMet(task.met, task.played)}</small>
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="growth-note">{t.planRule}</p>
    </section>
  );
}

function StyleCard({ style, language }: { style: Style; language: AppLanguage }) {
  const t = growthText[language];
  return (
    <section className="play-style">
      <div>
        <h3>{t.style}</h3>
        {style.id === null ? <p>{t.styleWait(matchesForStyle - style.matches)}</p> : (
          <>
            <strong>{t.styleName[style.id]}</strong>
            <p>{t.styleText[style.id]}</p>
          </>
        )}
      </div>
      {style.id === null ? null : (
        <div>
          <ul>
            {style.items.map(({ id, value, usual }) => {
              const most = Math.max(value, usual, 1) * 1.25;
              return (
                <li key={id} className={id === style.id ? "is-yours" : undefined}>
                  <p><span><b>{t.styleName[id]}</b> {t.styleMeasure[id]}</span><strong>{value}%</strong></p>
                  <div className="style-bar">
                    <u style={{ width: `${value / most * 100}%` }} />
                    <i style={{ left: `${usual / most * 100}%` }} title={`${usual}%`} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="growth-note">{t.styleKey(style.matches)}</p>
        </div>
      )}
    </section>
  );
}

const inPercent: Change["id"][] = ["wins", "heads", "duels", "unanswered"];

function Changes({ changes, period, language }: {
  changes: Change[];
  period: GrowthPeriod;
  language: AppLanguage;
}) {
  const t = growthText[language];
  if (changes.length === 0) return null;
  return (
    <div className="changes">
      <h4>{t.changes[period]}</h4>
      <ul>
        {changes.map(({ id, value, before }) => {
          const text = (number: number) => inPercent.includes(id) ? `${number}%` : number.toFixed(2);
          const better = value !== before && (value > before) !== (id === "unanswered");
          return (
            <li key={id}>
              <span>{t.change[id]}</span>
              <strong>{text(value)}</strong>
              {value === before ? <small>{t.same}</small> : (
                <small className={better ? "is-better" : "is-worse"}>
                  {t.was(text(before))} <i aria-label={better ? t.better : t.worse}>{value > before ? "↑" : "↓"}</i>
                </small>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Mates({ mates, language }: { mates: Mate[]; language: AppLanguage }) {
  const t = growthText[language];
  return (
    <section>
      <h3>{t.mates}</h3>
      <p>{t.matesText}</p>
      <p className="mates-key" aria-hidden="true">
        <span><i className="is-with" />{t.withMate}</span><span><i />{t.withoutMate}</span>
      </p>
      <ul className="mates">
        {mates.map(({ steamId, name, matches, together, apart }) => (
          <li key={steamId}>
            <div><b>{name ?? t.noName}</b><small>{t.mateMatches(matches)}</small></div>
            <div
              className={`mate-line${together > apart ? " is-better" : together < apart ? " is-worse" : ""}`}
              aria-hidden="true"
            >
              <u style={{ left: `${Math.min(together, apart)}%`, width: `${Math.abs(together - apart)}%` }} />
              <i style={{ left: `${apart}%` }} />
              <i className="is-with" style={{ left: `${together}%` }} />
            </div>
            <p>{t.mate(together, apart)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Maps({ maps, language }: { maps: PeriodGrowth["maps"]; language: AppLanguage }) {
  const t = growthText[language];
  const rated = maps.filter((map) => map.matches >= 3 && map.rating !== null)
    .sort((left, right) => right.rating! - left.rating!);
  const [best, worst] = rated.length > 1 ? [rated[0], rated[rated.length - 1]] : [];
  return (
    <section>
      <h3>{t.maps}</h3>
      <p>{t.mapsText}</p>
      <ul className="growth-maps">
        {maps.map((map) => {
          const picture = mapPicture(map.name);
          return (
            <li key={map.name}>
              {picture ? <img src={picture} alt="" loading="lazy" /> : <span />}
              <div>
                <b>{map.name}</b>
                <small>
                  {t.map(map.matches, map.wins)}
                  {map === best ? <em className="is-better">{t.mapBest}</em> : null}
                  {map === worst && map.rating! < 1 ? <em className="is-worse">{t.mapWorst}</em> : null}
                </small>
                <div className="map-bar"><u style={{ width: `${map.wins / map.matches * 100}%` }} /></div>
              </div>
              <strong>{map.rating?.toFixed(2) ?? "-"}</strong>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const snipers = ["awp", "ssg08", "scar20", "g3sg1"];

function Weapons({ weapons, language }: { weapons: PeriodGrowth["weapons"]; language: AppLanguage }) {
  const t = growthText[language];
  return (
    <section>
      <h3>{t.weapons}</h3>
      <p>{t.weaponsText}</p>
      <table>
        <thead><tr><th scope="col">{t.weapon}</th><th scope="col">{t.kills}</th><th scope="col">{t.heads}</th></tr></thead>
        <tbody>
          {weapons.map(({ weapon, kills, heads }) => (
            <tr key={weapon}>
              <th scope="row">{formatWeaponName(weapon)}</th>
              <td>{kills}</td>
              <td>{snipers.includes(weapon) ? "-" : `${Math.round(heads / kills * 100)}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {weapons.some(({ weapon }) => snipers.includes(weapon)) ? <p className="growth-note">{t.snipers}</p> : null}
    </section>
  );
}

function Falls({ falls, language }: { falls: number[]; language: AppLanguage }) {
  const t = growthText[language];
  const total = falls.reduce((sum, count) => sum + count, 0);
  if (total < 10) return null;
  const most = Math.max(...falls);
  const place = falls.indexOf(most) + 1;
  return (
    <section>
      <h3>{t.falls}</h3>
      <p>{t.fallsText}</p>
      <div className="falls">
        <ol>
          {falls.map((count, index) => (
            <li key={index} className={index + 1 === place ? "is-most" : undefined}>
              <b>{count}</b>
              <u style={{ height: `${Math.max(2, count / most * 150)}px` }} />
              <span>{t.fallPlaces[index]}</span>
            </li>
          ))}
        </ol>
        <div>
          <h4>{t.fallsTitle(place)}</h4>
          <p>{t.fallsTotal(most, total)} {place <= 2 ? t.fallsTip.early : t.fallsTip.late}</p>
        </div>
      </div>
    </section>
  );
}

function OverTime({ periods, language }: {
  periods: NonNullable<Growth["periods"]>;
  language: AppLanguage;
}) {
  const t = growthText[language];
  // The shortest one that already has something to draw.
  const [period, setPeriod] = useState<GrowthPeriod>(() =>
    growthPeriods.find((days) => days >= 90 && periods[days].trend.length > 1) ?? 90);
  const [chosen, setChosen] = useState<number | null>(null);
  const data = periods[period];
  return (
    <>
      <section>
        <header className="over-time">
          <h3>{t.trend}</h3>
          <div role="group" aria-label={t.periodLabel}>
            {growthPeriods.map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={days === period}
                onClick={() => { setPeriod(days); setChosen(null); }}
              >
                {t.periods[days]}
              </button>
            ))}
          </div>
        </header>
        {data.matches === 0 ? <p>{t.noMatches}</p> : (
          <>
            <div className="trends">
              {(["rating", "adr", "kast"] as const).map((measure) => (
                <TrendChart
                  key={measure}
                  measure={measure}
                  points={data.trend}
                  total={data[measure]}
                  period={period}
                  chosen={chosen}
                  onChoose={setChosen}
                  language={language}
                />
              ))}
            </div>
            {data.trend.length < 2 ? <p className="growth-note">{t.trendWait}</p> : null}
            <Changes changes={data.changes} period={period} language={language} />
          </>
        )}
      </section>
      {data.matches > 0 ? (
        <div className="growth-pair">
          {data.maps.length > 0 ? <Maps maps={data.maps} language={language} /> : null}
          {data.weapons.length > 0 ? <Weapons weapons={data.weapons} language={language} /> : null}
        </div>
      ) : null}
      <Falls falls={data.falls} language={language} />
    </>
  );
}

function GrowthPage({ language, read, coach, children }: Props) {
  const t = growthText[language];
  const { data, error, reload } = useLoad(useCallback(() => read(), [read]));
  return (
    <div className="growth">
      <header className="growth-head">
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </header>
      {error && !data ? (
        <div role="alert">
          <p>{t.failed}</p>
          <button type="button" className="growth-start" onClick={reload}>{t.retry}</button>
        </div>
      ) : !data ? <p role="status">{t.loading}</p> : (
        <>
          {data.skills ? <Skills skills={data.skills} coach={coach} language={language} /> : (
            <section className="weak">
              <img src="/qoplon-calm.webp" alt="" />
              <div>
                <h3>{t.emptyTitle}</h3>
                <p>{t.empty(Math.max(1, matchesForSkills - data.total))}</p>
              </div>
            </section>
          )}
          {data.plan ? <PlanCard plan={data.plan} language={language} /> : null}
          {data.skills ? <StyleCard style={data.style} language={language} /> : null}
          {data.locked ? (
            <section className="growth-locked"><h3>{t.lockedTitle}</h3><p>{t.locked}</p></section>
          ) : null}
          {data.mates.length > 0 ? <Mates mates={data.mates} language={language} /> : null}
          {data.periods && data.total > 0 ? <OverTime periods={data.periods} language={language} /> : null}
        </>
      )}
      {data || error ? children : null}
    </div>
  );
}

export default GrowthPage;
