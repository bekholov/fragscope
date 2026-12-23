import type { Translations } from "../../i18n/types";
import type { PlayerMatch } from "../../statistics/api";
import { getMatchKd } from "../../pages/Matches/matchUtils";

type ActivityChartProps = {
  t: Translations;
  matches: PlayerMatch[];
};

function ActivityChart({ t, matches }: ActivityChartProps) {
  const points = matches
    .map((match) => ({ match, kd: getMatchKd(match) }))
    .filter((point): point is { match: PlayerMatch; kd: number } =>
      point.kd !== null,
    )
    .slice(0, 8)
    .reverse();
  const maxKd = Math.max(1, ...points.map((point) => point.kd));

  return (
    <section className="performance-card">
      <div className="section-heading">
        <div>
          <div className="eyebrow">FACEIT / CS2</div>
          <h2>{t.matchKdTrend}</h2>
        </div>
        {points.length ? (
          <span className="chart-unit">K/D</span>
        ) : null}
      </div>
      {points.length ? (
        <div className="kd-chart" role="img" aria-label={t.matchKdTrend}>
          <div className="kd-chart-bars">
            {points.map(({ match, kd }) => {
              const date = match.finished_at ?? match.started_at;
              const parsedDate = date ? new Date(date) : null;
              const label = parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })
                : match.map ?? t.matchMapUnknown;
              return (
              <div
                className={`kd-chart-point ${match.won === true ? "win" : match.won === false ? "loss" : ""}`}
                key={match.provider_match_id}
                title={`${label}: ${kd.toFixed(2)} K/D`}
              >
                <span className="kd-chart-value">{kd.toFixed(2)}</span>
                <span
                  className="chart-bar"
                  style={{ height: `${Math.max(4, (kd / maxKd) * 100)}%` }}
                />
                <small>{label}</small>
              </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="dashboard-empty chart-empty">
          <p>{t.matchKdTrendEmpty}</p>
        </div>
      )}
    </section>
  );
}

export default ActivityChart;
