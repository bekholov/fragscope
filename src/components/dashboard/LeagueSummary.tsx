import type { Translations } from "../../i18n/types";

type LeagueSummaryProps = {
  t: Translations;
};

function LeagueSummary({ t }: LeagueSummaryProps) {
  return (
    <div className="league-card">
      <div className="eyebrow">COMPETE & WIN</div>
      <h2>{t.leagueTitle}</h2>
      <div className="league-trophy">♛</div>
      <strong>BRONZE LEAGUE</strong>
      <p>{t.rank}: #24</p>
      <div className="progress">
        <div />
      </div>
      <small>650 / 1000 XP</small>
    </div>
  );
}

export default LeagueSummary;
