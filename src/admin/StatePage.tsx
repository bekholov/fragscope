import { useCallback, useEffect } from "react";
import type { useLoad } from "../useLoad";
import { adminApi } from "./api";
import { Chain } from "./Chain";
import { chainSteps, duty } from "./chainSteps";
import { DayBars } from "./DayBars";
import { agoFrom, gigabytes } from "./format";
import { Failure, Page } from "./parts";

const refreshMs = 30_000;

type Loaded<T> = ReturnType<typeof useLoad<T>>;

const fileStores = {
  r2: "R2, ulangan",
  r2_unreachable: "R2, javob yo‘q",
  disk: "server diski",
} as const;

export function StatePage({ overview, problems, onOpenUser, onAllProblems }: {
  overview: Loaded<Awaited<ReturnType<typeof adminApi.overview>>>;
  problems: Loaded<Awaited<ReturnType<typeof adminApi.problems>>>;
  onOpenUser: (id: string) => void;
  onAllProblems: () => void;
}) {
  const { data } = overview;
  const { reload: reloadOverview } = overview;
  const { reload: reloadProblems } = problems;
  const reload = useCallback(() => {
    reloadOverview();
    reloadProblems();
  }, [reloadOverview, reloadProblems]);
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) reload(); }, refreshMs);
    return () => clearInterval(timer);
  }, [reload]);

  const error = overview.error ?? problems.error;
  const steps = data && problems.data
    ? chainSteps(data.overview, data.services, problems.data.problems)
    : null;
  const { jobs, text } = data && steps ? duty(steps, data.overview, data.system) : { jobs: 0, text: "" };
  return (
    <Page title="Holat" loading={overview.loading || problems.loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {data && steps && (
        <>
          <div className="duty" aria-live="polite">
            <img src={jobs > 0 ? "/qoplon-worried.webp" : "/qoplon-calm.webp"} alt="" width={96} height={96} />
            <div>
              <h2>{jobs > 0 ? `Sizga ${jobs} ta ish bor` : "Hammasi joyida"}</h2>
              <p>{text}</p>
            </div>
          </div>

          <Chain
            steps={steps}
            onOpenUser={onOpenUser}
            onAllProblems={onAllProblems}
            onChange={reload}
          />

          <div className="charts">
            <DayBars
              title="Odamlar"
              total={data.overview.users}
              days={data.days.map((item) => ({ day: item.day, value: item.users }))}
            />
            <DayBars
              title="Tahlil qilingan matchlar"
              total={data.overview.matches}
              days={data.days.map((item) => ({ day: item.day, value: item.matches }))}
            />
            <DayBars
              title="Tayyor kliplar"
              total={data.overview.clips}
              days={data.days.map((item) => ({ day: item.day, value: item.clips }))}
            />
          </div>

          <div className="fact-groups">
            <section>
              <h2 className="group-title">Hozir navbatda</h2>
              <dl className="facts">
                <div><dt>Demo</dt><dd>{data.overview.demosWaiting}</dd></div>
                <div><dt>Klip</dt><dd>{data.overview.rendersWaiting}</dd></div>
                <div><dt>Telegram’ga yuborish</dt><dd>{data.overview.deliveriesWaiting}</dd></div>
              </dl>
            </section>
            <section>
              <h2 className="group-title">Bot</h2>
              <dl className="facts">
                <div><dt>Botni ochgan</dt><dd>{data.overview.botUsers}</dd></div>
                <div><dt>Akkauntini ulagan</dt><dd>{data.overview.botLinked}</dd></div>
                <div><dt>Botni bloklagan</dt><dd>{data.overview.botBlocked}</dd></div>
                <div><dt>Admin javobini kutayotgan</dt><dd>{data.overview.supportWaiting}</dd></div>
              </dl>
            </section>
            <section>
              <h2 className="group-title">Baza va xotira</h2>
              <dl className="facts">
                <div><dt>Baza hajmi</dt><dd>{gigabytes(data.system.databaseBytes)}</dd></div>
                <div>
                  <dt>Oxirgi zaxira nusxa</dt>
                  <dd>{data.system.lastBackupAt ? agoFrom(data.system.lastBackupAt) : "yo‘q"}</dd>
                </div>
                <div><dt>Videolar hajmi</dt><dd>{gigabytes(data.overview.storageBytes)}</dd></div>
                <div><dt>Videolar joyi</dt><dd>{fileStores[data.system.clipFiles]}</dd></div>
              </dl>
            </section>
            <section>
              <h2 className="group-title">Server sozlamalari</h2>
              <dl className="facts">
                {([
                  ["Telegram bot tokeni", data.system.configured.telegramBot],
                  ["Steam kaliti", data.system.configured.steamKey],
                  ["Kunlik zaxira nusxa", data.system.configured.dailyBackup],
                  ["AI sharhlovchi", data.system.configured.ai],
                ] as const).map(([name, on]) => (
                  <div key={name}><dt>{name}</dt><dd>{on ? "bor" : "yo‘q"}</dd></div>
                ))}
              </dl>
            </section>
          </div>
        </>
      )}
    </Page>
  );
}
