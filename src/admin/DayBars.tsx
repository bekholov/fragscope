import { useState } from "react";
import { dayName } from "./format";

type DayBarsProps = {
  title: string;
  total: number;
  days: Array<{ day: string; value: number }>;
};

// Fourteen days of one number. Touching a day names it in the header.
export function DayBars({ title, total, days }: DayBarsProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const shown = days[picked ?? days.length - 1];
  const highest = Math.max(1, ...days.map((item) => item.value));
  const sum = days.reduce((value, item) => value + item.value, 0);

  return (
    <section className="bars">
      <header>
        <h2>{title}</h2>
        <strong>{total}</strong>
        <p aria-live="polite">
          {picked === null
            ? `14 kunda +${sum}`
            : `${dayName(shown.day)}: +${shown.value}`}
        </p>
      </header>
      <div className="bars-plot" onPointerLeave={() => setPicked(null)}>
        {days.map((item, index) => (
          <button
            key={item.day}
            type="button"
            className={picked === index ? "is-picked" : ""}
            aria-label={`${dayName(item.day)}: ${item.value}`}
            onPointerEnter={() => setPicked(index)}
            onFocus={() => setPicked(index)}
            onBlur={() => setPicked(null)}
            onClick={() => setPicked(index)}
          >
            {item.value > 0 && <span style={{ height: `${(item.value / highest) * 100}%` }} />}
          </button>
        ))}
      </div>
      <footer>
        <span>{days[0] && dayName(days[0].day)}</span>
        <span>bugun</span>
      </footer>
    </section>
  );
}
