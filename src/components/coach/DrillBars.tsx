import type { DrillKind } from "../../../backend/src/statistics/coachText";

type Bar = { name: string; value: number };

/** A bar for each match, with one line where the goal is. */
function DrillBars({ kind, goal, bars, show }: {
  kind: DrillKind;
  goal: number;
  bars: Bar[];
  show: (kind: DrillKind, value: number) => string;
}) {
  const top = Math.max(goal, ...bars.map((bar) => bar.value)) * 1.2 || 1;
  // Only dying first is better when there is less of it.
  const isMet = (value: number) => kind === "opening" ? value <= goal : value >= goal;
  return (
    <ul className="drill-bars">
      {bars.map((bar, index) => (
        <li key={index}>
          <span>{bar.name}</span>
          <i aria-hidden="true">
            <u className={isMet(bar.value) ? "is-met" : undefined} style={{ width: `${bar.value / top * 100}%` }} />
            <em style={{ left: `${goal / top * 100}%` }} />
          </i>
          <b>{show(kind, bar.value)}</b>
        </li>
      ))}
    </ul>
  );
}

export default DrillBars;
