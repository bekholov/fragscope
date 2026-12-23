import type {
  SteamCs2Statistics,
  SteamCs2UnavailableReason,
} from "../../statistics/api";

type SteamStatisticsSectionProps = {
  status: "loading" | "ready" | "empty" | "error" | "disconnected";
  data: SteamCs2Statistics | null;
  error: string | null;
  onRefresh: () => void;
  onConnectSteam: () => void;
};

function unavailableReason(reason: SteamCs2UnavailableReason) {
  switch (reason) {
    case "private_or_restricted":
      return "Private, restricted, or unavailable from Steam";
    case "rate_limited":
      return "Steam rate limit reached; try again later";
    case "temporarily_unavailable":
      return "Temporarily unavailable from Steam";
    case "not_returned":
      return "Not returned by Steam";
  }
}

function playtimeLabel(minutes: number | null) {
  if (minutes === null) return "Unavailable from Steam";
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  if (hours === 0) return `${remainingMinutes} minutes`;
  return remainingMinutes === 0
    ? `${hours} hours`
    : `${hours} hours ${remainingMinutes} minutes`;
}

function SteamStatisticsSection({
  status,
  data,
  error,
  onRefresh,
  onConnectSteam,
}: SteamStatisticsSectionProps) {
  return (
    <section className="steam-statistics-card">
      <div className="steam-statistics-heading">
        <div>
          <div className="eyebrow">STEAM WEB API · CS2 (APP ID 730)</div>
          <h2>Steam CS2 statistics</h2>
        </div>
        {status === "ready" ? (
          <button
            type="button"
            className="text-button"
            onClick={onRefresh}
          >
            Refresh
          </button>
        ) : null}
      </div>

      {status === "loading" ? (
        <p className="steam-data-state" role="status">
          Loading your Steam CS2 data...
        </p>
      ) : status === "disconnected" ? (
        <div className="steam-data-state">
          <p>Sign in and link Steam to view statistics for your account.</p>
          <button type="button" onClick={onConnectSteam}>Link Steam</button>
        </div>
      ) : status === "empty" ? (
        <div className="steam-data-state">
          <p>No Steam account is linked to this FRAGSCOPE account.</p>
          <button type="button" onClick={onConnectSteam}>Link Steam</button>
        </div>
      ) : status === "error" ? (
        <div className="steam-data-state steam-data-error" role="alert">
          <p>{error ?? "Steam statistics are unavailable."}</p>
          <button type="button" onClick={onRefresh}>Try again</button>
        </div>
      ) : data ? (
        <>
          <div className="steam-profile-summary">
            {data.profile.avatarUrl ? (
              <img src={data.profile.avatarUrl} alt="" />
            ) : null}
            <div>
              <strong>
                {data.profile.personaName ?? "Steam profile name unavailable"}
              </strong>
              <small>
                {data.profile.communityVisibilityState === 3
                  ? "Public profile"
                  : data.profile.communityVisibilityState === null
                    ? "Profile visibility unavailable"
                    : "Private or restricted profile"}
              </small>
            </div>
          </div>

          <div className="steam-cs2-summary">
            <div>
              <span>CS2 ownership</span>
              <strong>
                {data.ownership.status === "owned"
                  ? "Owned"
                  : "Unavailable"}
              </strong>
              {data.ownership.status === "unavailable" ? (
                <small>{unavailableReason(data.ownership.reason)}</small>
              ) : null}
            </div>
            <div>
              <span>Total CS2 playtime</span>
              <strong>
                {data.ownership.status === "owned"
                  ? playtimeLabel(data.ownership.playtimeForeverMinutes)
                  : "Unavailable"}
              </strong>
            </div>
            <div>
              <span>Playtime in last two weeks</span>
              <strong>
                {data.ownership.status === "owned"
                  ? playtimeLabel(data.ownership.playtimeTwoWeeksMinutes)
                  : "Unavailable"}
              </strong>
            </div>
          </div>

          <div className="steam-public-data-grid">
            <section>
              <h3>Public player statistics</h3>
              {data.playerStats.status === "unavailable" ? (
                <p className="steam-unavailable">
                  {unavailableReason(data.playerStats.reason)}
                </p>
              ) : data.playerStats.stats.length === 0 ? (
                <p className="steam-unavailable">
                  Steam returned no public CS2 player statistics.
                </p>
              ) : (
                <details>
                  <summary>{data.playerStats.stats.length} statistics returned</summary>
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
              <h3>Achievements</h3>
              {data.achievements.status === "unavailable" ? (
                <p className="steam-unavailable">
                  {unavailableReason(data.achievements.reason)}
                </p>
              ) : data.achievements.items.length === 0 ? (
                <p className="steam-unavailable">
                  Steam returned no public CS2 achievements.
                </p>
              ) : (
                <details>
                  <summary>
                    {data.achievements.items.filter((item) => item.achieved).length}
                    {" / "}
                    {data.achievements.items.length} unlocked
                  </summary>
                  <ul>
                    {data.achievements.items.map((achievement) => (
                      <li key={achievement.name}>
                        <span>{achievement.name}</span>
                        <strong>{achievement.achieved ? "Unlocked" : "Locked"}</strong>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          </div>

          <p className="steam-data-footnote">
            Source: Steam Web API · Data fetched {new Date(data.fetchedAt).toLocaleString()}.
            Steam does not provide complete CS2 Competitive match history through this API.
            FACEIT matches and statistics remain separate.
          </p>
        </>
      ) : (
        <p className="steam-data-state" role="alert">
          Steam data could not be loaded.
        </p>
      )}
    </section>
  );
}

export default SteamStatisticsSection;
