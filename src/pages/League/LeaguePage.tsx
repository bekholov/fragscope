import { Trophy } from "lucide-react";
import type { Translations } from "../../i18n/types";
import type { DashboardStatistics } from "../../statistics/api";

type LeaguePageProps = {
  title: string;
  t: Translations;
  statistics: DashboardStatistics | null;
};

function LeaguePage({ title, t, statistics }: LeaguePageProps) {
  const faceit = statistics?.faceit;
  return (
    <div className="league-page">
      <header className="page-hero">
        <div>
          <div className="eyebrow">FRAGSCOPE / COMPETITIVE</div>
          <h1>{title}</h1>
          <p>{t.leagueStatusUnavailable}</p>
        </div>
        <div className="page-hero-mark" aria-hidden="true">
          <Trophy size={28} />
        </div>
      </header>
      {faceit ? (
        <section className="league-page-card">
          <div className="eyebrow">FACEIT / VERIFIED DATA</div>
          <div className="league-page-main">
            <div className="league-page-level">
              <span>{t.faceitLevel}</span>
              <strong>{faceit.level ?? "—"}</strong>
            </div>
            <div className="league-page-elo">
              <span>{t.elo}</span>
              <strong>{faceit.elo?.toLocaleString() ?? "—"}</strong>
            </div>
          </div>
          <div className="league-page-stats">
            <div><span>{t.matches}</span><strong>{faceit.matches}</strong></div>
            <div>
              <span>{t.winrate}</span>
              <strong>{faceit.win_rate === null ? "—" : `${faceit.win_rate}%`}</strong>
            </div>
            <div><span>{t.kd}</span><strong>{faceit.kd_ratio?.toFixed(2) ?? "—"}</strong></div>
            <div>
              <span>{t.headshotPercentage}</span>
              <strong>
                {faceit.headshot_percentage === null
                  ? "—"
                  : `${faceit.headshot_percentage.toFixed(1)}%`}
              </strong>
            </div>
          </div>
          <p className="league-status-note">{t.leagueStatusUnavailable}</p>
        </section>
      ) : (
        <div className="matches-message">
          <Trophy size={22} />
          <div>
            <strong>{t.leagueTitle}</strong>
            <p>{t.faceitLinkRequiredDescription}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default LeaguePage;
