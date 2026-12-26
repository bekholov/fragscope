import type { Translations } from "../../i18n/types";
import type {
  SteamCs2Statistics,
  SteamCs2UnavailableReason,
} from "../../statistics/api";
import { summarizeSteamStats, type SteamWeapon } from "../../statistics/steamSummary";
import "./steamStatistics.css";

type SteamStatisticsSectionProps = {
  t: Translations;
  status: "loading" | "ready" | "empty" | "error" | "disconnected";
  data: SteamCs2Statistics | null;
  onRefresh: () => void;
  onConnectSteam: () => void;
};

function unavailableReason(t: Translations, reason: SteamCs2UnavailableReason) {
  switch (reason) {
    case "private_or_restricted":
      return t.steamStatsPrivate;
    case "rate_limited":
    case "temporarily_unavailable":
      return t.steamStatsLater;
    case "not_returned":
      return t.steamStatsMissing;
  }
}

// Browsers without Uzbek write "1,004", which reads as a decimal in Uzbek.
const wholeNumber = (t: Translations, value: number) =>
  value.toLocaleString(t.languageCode === "en" ? "en" : "ru");

function playtimeLabel(t: Translations, minutes: number | null) {
  if (minutes === null) return t.steamStatsMissing;
  const hours = Math.floor(minutes / 60);
  return hours === 0
    ? `${minutes} ${t.steamStatsMinutes}`
    : `${wholeNumber(t, hours)} ${t.steamStatsHours}`;
}

// The one weapon players here know by a word of their own.
const weaponLabel = (t: Translations, weapon: SteamWeapon) =>
  weapon.id !== "sawedoff" || t.languageCode === "en"
    ? weapon.name
    : `${weapon.name} (${t.languageCode === "ru" ? "обрез" : "obrez"})`;

const shownWeapons = 5;

function WeaponRow({ t, weapon, most }: { t: Translations; weapon: SteamWeapon; most: number }) {
  return (
    <li>
      <div>
        <strong>{weaponLabel(t, weapon)}</strong>
        {weapon.accuracy === null ? null : (
          <small>{t.steamStatsAccuracy} {weapon.accuracy}%</small>
        )}
        <b>{wholeNumber(t, weapon.kills)}</b>
      </div>
      <span className="steam-bar" style={{ width: `${Math.max(1, weapon.kills / most * 100)}%` }} />
    </li>
  );
}

function SteamSummaryView({ t, data }: { t: Translations; data: SteamCs2Statistics }) {
  const { ownership, playerStats } = data;
  const summary = summarizeSteamStats(playerStats.status === "available" ? playerStats.stats : []);
  const { weapons, best } = summary;
  const count = (value: number | null) => value === null ? null : wholeNumber(t, value);
  const share = (value: number | null) => value === null ? null : `${value}%`;
  const known = (rows: Array<[string, string | null]>) =>
    rows.filter((row): row is [string, string] => row[1] !== null);
  const time = ownership.status === "owned" ? ownership : null;

  const totals = known([
    [t.steamStatsKd, summary.killDeath?.toFixed(2) ?? null],
    [t.steamStatsHeadshots, share(summary.headshotPercent)],
    [t.steamStatsWins, share(summary.winPercent)],
    [t.steamStatsMvp, count(summary.mvps)],
    [t.steamStatsPlaytime, time && playtimeLabel(t, time.playtimeForeverMinutes)],
    [t.steamStatsTwoWeeks, time && playtimeLabel(t, time.playtimeTwoWeeksMinutes)],
  ]);
  const facts = known([
    [t.steamStatsPlanted, count(summary.bombsPlanted)],
    [t.steamStatsDefused, count(summary.bombsDefused)],
    [t.steamStatsKnife, count(summary.knifeKills)],
  ]);

  return (
    <>
      {totals.length > 0 ? (
        <dl className="steam-totals">
          {totals.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      ) : null}

      {playerStats.status === "unavailable" ? (
        <p className="steam-unavailable">{unavailableReason(t, playerStats.reason)}</p>
      ) : weapons.length === 0 ? (
        <p className="steam-unavailable">{t.steamStatsMissing}</p>
      ) : (
        <>
          <div className="steam-picks">
            <div>
              <h3>{t.steamStatsDeadliest}</h3>
              <strong>{weaponLabel(t, weapons[0])}</strong>
              <p>
                {count(weapons[0].kills)} {t.steamStatsKills}
                {weapons[0].accuracy === null
                  ? null
                  : `, ${t.steamStatsAccuracy} ${weapons[0].accuracy}%`}
              </p>
            </div>
            {best ? (
              <div>
                <h3>{t.steamStatsEfficient}</h3>
                <strong>{best.name}</strong>
                <p>
                  {t.steamStatsEfficientText.replace(
                    "{n}",
                    best.killsPer100Shots!.toFixed(1),
                  )}
                </p>
              </div>
            ) : null}
          </div>

          <div className="steam-weapons">
            <h3>{t.steamStatsWeapons}<span>{t.steamStatsKills}</span></h3>
            <ol>
              {weapons.slice(0, shownWeapons).map((weapon) => (
                <WeaponRow key={weapon.id} t={t} weapon={weapon} most={weapons[0].kills} />
              ))}
            </ol>
            {weapons.length > shownWeapons ? (
              <details>
                <summary>{t.steamStatsMoreWeapons.replace("{n}", String(weapons.length - shownWeapons))}</summary>
                <ol>
                  {weapons.slice(shownWeapons).map((weapon) => (
                    <WeaponRow key={weapon.id} t={t} weapon={weapon} most={weapons[0].kills} />
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        </>
      )}

      {facts.length > 0 ? (
        <dl className="steam-facts">
          {facts.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      ) : null}
    </>
  );
}

function SteamStatisticsSection({
  t,
  status,
  data,
  onRefresh,
  onConnectSteam,
}: SteamStatisticsSectionProps) {
  return (
    <section className="steam-statistics-card">
      <div className="steam-statistics-heading">
        <h2>{t.steamStatsTitle}</h2>
        {status === "ready" ? (
          <button type="button" className="text-button" onClick={onRefresh}>
            {t.steamStatsRefresh}
          </button>
        ) : null}
      </div>

      {status === "loading" ? (
        <p className="steam-data-state" role="status">{t.steamStatsLoading}</p>
      ) : status === "disconnected" || status === "empty" ? (
        <div className="steam-data-state">
          <p>{t.steamStatsSignIn}</p>
          <button type="button" onClick={onConnectSteam}>{t.linkSteam}</button>
        </div>
      ) : status === "error" || !data ? (
        <div className="steam-data-state steam-data-error" role="alert">
          <p>{t.steamStatsError}</p>
          <button type="button" onClick={onRefresh}>{t.steamStatsRefresh}</button>
        </div>
      ) : (
        <>
          <SteamSummaryView t={t} data={data} />

          <p className="steam-data-footnote">
            {t.steamStatsAllModes}{" "}
            {t.steamStatsFetched}: {new Date(data.fetchedAt).toLocaleString(t.languageCode)}
          </p>
        </>
      )}
    </section>
  );
}

export default SteamStatisticsSection;
