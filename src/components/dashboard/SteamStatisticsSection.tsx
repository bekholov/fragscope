import type { Translations } from "../../i18n/types";
import type {
  SteamCs2Statistics,
  SteamCs2UnavailableReason,
} from "../../statistics/api";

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

function playtimeLabel(t: Translations, minutes: number | null) {
  if (minutes === null) return t.steamStatsMissing;
  const hours = Math.floor(minutes / 60);
  return hours === 0
    ? `${minutes} ${t.steamStatsMinutes}`
    : `${hours.toLocaleString(t.languageCode)} ${t.steamStatsHours}`;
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
          <div className="steam-cs2-summary">
            {data.ownership.status === "owned" ? (
              <>
                <div>
                  <span>{t.steamStatsPlaytime}</span>
                  <strong>{playtimeLabel(t, data.ownership.playtimeForeverMinutes)}</strong>
                </div>
                <div>
                  <span>{t.steamStatsTwoWeeks}</span>
                  <strong>{playtimeLabel(t, data.ownership.playtimeTwoWeeksMinutes)}</strong>
                </div>
              </>
            ) : (
              <div>
                <span>{t.steamStatsPlaytime}</span>
                <small>{unavailableReason(t, data.ownership.reason)}</small>
              </div>
            )}
          </div>

          <div className="steam-public-data-grid">
            <section>
              <h3>{t.steamStatsPublic}</h3>
              {data.playerStats.status === "unavailable" ? (
                <p className="steam-unavailable">
                  {unavailableReason(t, data.playerStats.reason)}
                </p>
              ) : data.playerStats.stats.length === 0 ? (
                <p className="steam-unavailable">{t.steamStatsMissing}</p>
              ) : (
                <details>
                  <summary>{data.playerStats.stats.length}</summary>
                  <ul>
                    {data.playerStats.stats.map((stat) => (
                      <li key={stat.name}>
                        <span>{stat.name}</span>
                        <strong>{stat.value}</strong>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
            <section>
              <h3>{t.steamStatsAchievements}</h3>
              {data.achievements.status === "unavailable" ? (
                <p className="steam-unavailable">
                  {unavailableReason(t, data.achievements.reason)}
                </p>
              ) : data.achievements.items.length === 0 ? (
                <p className="steam-unavailable">{t.steamStatsMissing}</p>
              ) : (
                <details>
                  <summary>
                    {data.achievements.items.filter((item) => item.achieved).length}
                    {" / "}
                    {data.achievements.items.length}
                  </summary>
                  <ul>
                    {data.achievements.items.map((achievement) => (
                      <li key={achievement.name}>
                        <span>{achievement.name}</span>
                        <strong>
                          {achievement.achieved ? t.steamStatsUnlocked : t.steamStatsLocked}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          </div>

          <p className="steam-data-footnote">
            {t.steamStatsFetched}: {new Date(data.fetchedAt).toLocaleString(t.languageCode)}
          </p>
        </>
      )}
    </section>
  );
}

export default SteamStatisticsSection;
