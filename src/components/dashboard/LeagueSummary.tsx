import type { Translations } from "../../i18n/types";
import { ArrowRight, Trophy } from "lucide-react";
import type { DashboardStatistics } from "../../statistics/api";

type LeagueSummaryProps = {
  t: Translations;
  faceit: DashboardStatistics["faceit"];
  onNavigate: () => void;
};

function LeagueSummary({ t, faceit, onNavigate }: LeagueSummaryProps) {
  return (
    <section className="league-status-card">
      <div className="section-heading">
        <div>
          <div className="eyebrow">FRAGSCOPE</div>
          <h2>{t.leagueTitle}</h2>
        </div>
        <Trophy size={20} aria-hidden="true" />
      </div>
      {faceit ? (
        <div className="league-rank-summary">
          <div>
            <span>{t.faceitLevel}</span>
            <strong>{faceit.level ?? "—"}</strong>
          </div>
          <div>
            <span>{t.elo}</span>
            <strong>{faceit.elo?.toLocaleString() ?? "—"}</strong>
          </div>
        </div>
      ) : (
        <p className="muted">{t.faceitLinkRequiredDescription}</p>
      )}
      <p className="league-status-note">{t.leagueStatusUnavailable}</p>
      <button
        type="button"
        className="text-button section-link"
        onClick={onNavigate}
      >
        {t.league}<ArrowRight size={14} />
      </button>
    </section>
  );
}

export default LeagueSummary;
