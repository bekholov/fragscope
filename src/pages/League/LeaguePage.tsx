import type { DashboardStatistics } from "../../statistics/api";

type LeaguePageProps = {
  title: string;
  statistics: DashboardStatistics | null;
};

function LeaguePage({ title, statistics }: LeaguePageProps) {
  const faceit = statistics?.faceit;
  return (
    <div className="clips-page">
      <div className="eyebrow">FRAGSCOPE / PLAYER</div>
      <h1>{title}</h1>
      {faceit ? (
        <div className="league-card">
          <div className="eyebrow">FACEIT</div>
          <h2>{faceit.elo?.toLocaleString() ?? "ELO unavailable"} ELO</h2>
          <p>Level {faceit.level ?? "—"} · {faceit.win_rate?.toFixed(2) ?? "—"}% win rate</p>
        </div>
      ) : (
        <p>This section is coming soon.</p>
      )}
    </div>
  );
}

export default LeaguePage;
