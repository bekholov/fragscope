import { useEffect, useRef, useState } from "react";
import { ClipSteps } from "../../ClipSteps";
import type { AppLanguage } from "../../miniapp/api";
import type { RoundStep } from "../../statistics/api";
import type { MatchResult } from "../../statistics/matchResult";
import { momentGrade } from "../../statistics/momentGrade";
import GradeMark from "../moments/GradeMark";
import { pepper } from "../moments/pepper";
import { matchText, type MatchText } from "./matchText";
import { roundHalves } from "./roundHalves";
import { bestRounds, quietKey, roundRows, thrownKinds, type RoundMoment, type RoundRow } from "./roundRows";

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
};

const onItsWay = (moment: RoundMoment | null) =>
  moment?.clip === "queued" || moment?.clip === "processing";

function Pepper() {
  return (
    <svg className="pepper" viewBox="-17 -34 38 52" aria-hidden="true">
      <path d={pepper.slice(0, pepper.indexOf("Z") + 1)} fill="currentColor" />
    </svg>
  );
}

/** The four numbers of the match in one line. */
export function MatchFacts({ result, language }: { result: MatchResult; language: AppLanguage }) {
  const t = matchText[language].facts;
  const facts = [
    [t.kills, `${result.kills} / ${result.deaths}`],
    [t.damage, result.damagePerRound],
    [t.kast, result.kast === null ? null : `${result.kast}%`],
    [t.rating, result.rating?.toFixed(2) ?? null],
  ].filter(([, value]) => value !== null);
  return (
    <dl className="game-facts">
      {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function Clip({ row, words, t, language, demoAvailable, onCreate, onWatch, errorText }: Actions & {
  row: RoundRow;
  words: Pick<MatchText, "create" | "creating" | "retry" | "watch">;
  t: MatchText;
  language: AppLanguage;
  demoAvailable: boolean;
}) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { whole } = row;
  const failed = whole?.clip === "failed" || whole?.clip === "blocked";
  const problem = error ?? (failed ? whole?.problem ?? t.failed : null);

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

  return (
    <>
      {whole?.clip === "completed" ? (
        <button type="button" className="round-watch" onClick={() => onWatch(whole.id)}>{words.watch}</button>
      ) : !onItsWay(whole) && (whole ? whole.canCreate : demoAvailable) ? (
        <button type="button" className="round-create" disabled={sending} onClick={() => void create()}>
          {sending ? words.creating : failed ? words.retry : words.create}
        </button>
      ) : null}
      {onItsWay(whole) && whole?.progress ? <ClipSteps progress={whole.progress} language={language} /> : null}
      {problem ? <p className="round-problem" role={error ? "alert" : undefined}>{problem}</p> : null}
    </>
  );
}

function Shots({ row, t }: { row: RoundRow; t: MatchText }) {
  if (row.shots.length === 0) return null;
  return (
    <ul className="round-shots">
      {row.shots.map(({ weapon, headshot, thrown }, index) => (
        <li key={index} className={thrown ? `is-${thrown}` : headshot ? "is-headshot" : undefined}>
          <Pepper />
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
  );
}

function summary(row: RoundRow, t: MatchText): string {
  const heads = row.shots.filter((shot) => shot.headshot).length;
  return [
    ...row.special,
    ...new Set(row.shots.map((shot) => shot.weapon)),
    heads > 0 ? t.headshots(heads) : "",
  ].filter(Boolean).join(", ");
}

/** The best rounds first, then a square for every round. */
function MatchRounds({ path, moments, language, demoAvailable, ...actions }: Props) {
  const t = matchText[language];
  const rows = roundRows(path, moments);
  const best = bestRounds(rows);
  // A clip being made stays in sight after the page is opened again.
  const [chosen, setChosen] = useState<number | null>(() =>
    rows.find((row) => !best.includes(row) && [row.whole, ...row.parts].some(onItsWay))?.round ?? null);
  const panel = useRef<HTMLDivElement>(null);
  const tapped = useRef(false);
  useEffect(() => {
    if (tapped.current && chosen) panel.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [chosen]);
  if (rows.length === 0) return null;
  const row = chosen ? rows[chosen - 1] : null;
  const clip = { t, language, demoAvailable, ...actions };

  return (
    <div className="rounds">
      {demoAvailable ? null : <p className="rounds-note">{t.expired}</p>}
      {best.length > 0 ? (
        <section>
          <h4>{t.best(best.length)}</h4>
          <ol className="best-rounds">
            {best.map((item, place) => (
              <li key={item.round}>
                <b className={`medal is-${place + 1}`} aria-hidden="true">{place + 1}</b>
                <p><strong>{t.round(item.round)}: {t.kills(item.step.kills)}</strong><span>{summary(item, t)}</span></p>
                <Clip row={item} words={t.short} {...clip} />
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <section>
        <h4>{t.all}</h4>
        {roundHalves(path).map((half, index) => (
          <div className="round-half" key={half.from}>
            <p><span>{t.half[index]}</span><span>{half.score}</span></p>
            <ol>
              {rows.slice(half.from, half.to).map((item) => {
                const { step, round } = item;
                const place = best.indexOf(item) + 1;
                const thrown = item.shots.find((shot) => shot.thrown)?.thrown;
                const label = [
                  t.round(round),
                  t.kills(step.kills),
                  thrown ? t.key[thrown] : "",
                  step.won === null ? "" : step.won ? t.won : t.lost,
                  step.died ? t.died : t.survived,
                ].filter(Boolean).join(", ");
                return (
                  <li key={round}>
                    <button
                      type="button"
                      className={[
                        "round-square", `grade-${item.grade}`,
                        step.won === null ? "" : step.won ? "is-won" : "is-lost",
                        step.kills === 0 ? "is-quiet" : "",
                        thrown ? `is-${thrown}` : "",
                      ].filter(Boolean).join(" ")}
                      aria-label={label}
                      aria-pressed={chosen === round}
                      onClick={() => {
                        tapped.current = true;
                        setChosen(chosen === round ? null : round);
                      }}
                    >
                      {round}
                      <span>
                        {step.kills > 2
                          ? <GradeMark grade={item.grade} />
                          : Array.from({ length: step.kills }, (_, kill) => <Pepper key={kill} />)}
                      </span>
                      {place > 0 ? <i className={`medal is-${place}`}>{place}</i> : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
        <ul className="round-key" aria-hidden="true">
          <li><i className="is-won" />{t.key.won}</li>
          <li><i className="is-lost" />{t.key.lost}</li>
          <li><Pepper />{t.key.kill}</li>
          {[3, 4, 5].filter((kills) => path.some((step) => step.kills === kills)).map((kills) => (
            <li key={kills} className={`grade-${momentGrade("", kills)}`}>
              <GradeMark grade={momentGrade("", kills)} />{t.kills(kills)}
            </li>
          ))}
          {thrownKinds
            .filter((kind) => rows.some((item) => item.shots.some((shot) => shot.thrown === kind)))
            .map((kind) => <li key={kind}><i className={`is-${kind}`} />{t.key[kind]}</li>)}
        </ul>
        {row ? (
          <div className={`round-panel grade-${row.grade}`} ref={panel} aria-live="polite">
            <h5>
              {row.step.kills > 0 ? <GradeMark grade={row.grade} /> : null}
              {t.round(row.round)}{row.step.kills > 0 ? `: ${t.kills(row.step.kills)}` : ""}
            </h5>
            {row.special.length > 0 ? <p className="round-special">{row.special.join(", ")}</p> : null}
            {row.step.kills === 0 ? <p>{t.quiet[quietKey(row.step)]}</p> : (
              <>
                <Shots row={row} t={t} />
                <p className="round-end">
                  {row.step.won === null ? null : (
                    <span className={row.step.won ? "is-good" : "is-bad"}>{row.step.won ? t.won : t.lost}</span>
                  )}
                  <span>{row.step.died ? t.died : t.survived}</span>
                </p>
                <Clip key={row.round} row={row} words={t} {...clip} />
              </>
            )}
            {row.parts.map((moment) => (
              <div className="round-part" key={moment.id}>
                <p>{moment.title}: {t.kills(moment.kills)}</p>
                {moment.progress ? <ClipSteps progress={moment.progress} language={language} /> : null}
                {moment.clip === "completed" ? (
                  <button type="button" className="round-watch" onClick={() => actions.onWatch(moment.id)}>{t.watch}</button>
                ) : null}
              </div>
            ))}
          </div>
        ) : <p className="rounds-note">{t.tap}</p>}
      </section>
    </div>
  );
}

export default MatchRounds;
