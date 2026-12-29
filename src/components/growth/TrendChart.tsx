import type { PointerEvent } from "react";
import { growthText, type GrowthPeriod, type TrendPoint } from "../../../backend/src/statistics/growthText";
import { dayText } from "../../dayText";
import type { AppLanguage } from "../../miniapp/api";

type Measure = "rating" | "adr" | "kast";
/** A smaller change than this must not look like a big one. */
const leastSpan: Record<Measure, number> = { rating: 0.3, adr: 20, kast: 15 };
const [width, height, side] = [300, 96, 12];

const shown = (measure: Measure, value: number | null) =>
  value === null ? "-" : measure === "rating" ? value.toFixed(2) : measure === "kast" ? `${value}%` : String(value);

/** One number over the period. Pointing at a dot shows its value in the heading. */
function TrendChart({ measure, points, total, period, chosen, onChoose, language }: {
  measure: Measure;
  points: TrendPoint[];
  /** The number over the whole period. */
  total: number | null;
  period: GrowthPeriod;
  chosen: number | null;
  onChoose: (index: number | null) => void;
  language: AppLanguage;
}) {
  const t = growthText[language];
  // A month begins at midnight in Tashkent, which is still the day before elsewhere.
  const day = (point: TrendPoint) =>
    dayText(new Date(Date.parse(point.from) + (period === 365 ? 43_200_000 : 0)).toISOString(), language);
  const values = points.map((point) => point[measure] ?? 0);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const span = Math.max(high - low, leastSpan[measure]);
  const middle = (low + high) / 2;
  const spots = values.map((value, index) => ({
    x: side + index * (width - 2 * side) / Math.max(1, values.length - 1),
    y: height / 2 - (value - middle) / span * (height - 2 * side),
  }));
  const point = chosen === null ? null : points[chosen];
  const change = values[values.length - 1] - values[0];
  const digits = measure === "rating" ? 2 : 0;
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = ((event.clientX - box.left) / box.width * width - side) / (width - 2 * side);
    onChoose(Math.max(0, Math.min(points.length - 1, Math.round(share * (points.length - 1)))));
  };

  return (
    <div className="trend">
      <h4>{t[measure]}</h4>
      <p>
        <strong>{shown(measure, point ? point[measure] : total)}</strong>
        <span>
          {point
            ? `${day(point)}, ${t.matches(point.matches)}`
            : points.length > 1
              ? t.since(day(points[0]), `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(digits)}`)
              : ""}
        </span>
      </p>
      {points.length > 1 ? (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={points.map((item) => `${day(item)}: ${shown(measure, item[measure])}`).join(", ")}
            onPointerMove={pick}
            onPointerDown={pick}
            onPointerLeave={() => onChoose(null)}
          >
            {chosen === null || !spots[chosen] ? null : (
              <line x1={spots[chosen].x} x2={spots[chosen].x} y1="0" y2={height} className="trend-guide" />
            )}
            <polyline points={spots.map(({ x, y }) => `${x},${y}`).join(" ")} />
            {spots.map(({ x, y }, index) => (
              <circle key={x} cx={x} cy={y} r={index === (chosen ?? spots.length - 1) ? 6 : 4} />
            ))}
          </svg>
          <p className="trend-ends" aria-hidden="true">
            <span>{day(points[0])}</span><span>{day(points[points.length - 1])}</span>
          </p>
        </>
      ) : null}
    </div>
  );
}

export default TrendChart;
