import type { Translations } from "../../i18n/types";

type ActivityChartProps = {
  t: Translations;
  recentForm?: string[];
};

function ActivityChart({ t, recentForm }: ActivityChartProps) {
  const bars =
    recentForm && recentForm.length > 0
      ? recentForm.slice(0, 12).map((form) =>
          form === "W" ? 90 : form === "L" ? 35 : 55,
        )
      : [35, 55, 42, 75, 58, 90, 65, 80, 50, 72, 95, 68];
  return (
    <div className="activity-card">
      <div className="eyebrow">PERFORMANCE</div>
      <h2>{t.activity}</h2>
      <div className="chart-placeholder">
        <div className="chart-bars">
          {bars.map(
            (height, index) => (
              <div
                key={index}
                className="chart-bar"
                style={{ height: `${height}%` }}
              />
            )
          )}
        </div>
        <div className="chart-labels">
          <span>MON</span><span>TUE</span><span>WED</span>
          <span>THU</span><span>FRI</span><span>SAT</span>
          <span>SUN</span>
        </div>
      </div>
    </div>
  );
}

export default ActivityChart;
