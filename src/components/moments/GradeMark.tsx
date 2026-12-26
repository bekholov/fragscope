import type { MomentGrade } from "../../statistics/momentGrade";
import { pepper } from "./pepper";

type Pepper = { angle: number; distance: number; scale: number };

const around = (count: number, distance: number, scale: number, from = 0): Pepper[] =>
  Array.from({ length: count }, (_, index) => ({
    angle: from + (index * 360) / count, distance, scale,
  }));

const patterns: Record<MomentGrade, Pepper[]> = {
  milspec: [{ angle: 0, distance: -14, scale: 2.4 }],
  restricted: around(2, 48, 1.7, 90),
  classified: around(4, 56, 1.35),
  covert: [...around(4, 60, 1.25), ...around(4, 66, 0.72, 45)],
  rare: [...around(4, 52, 1.1), ...around(4, 58, 0.65, 45)],
};

/** The rarer the moment, the richer its do'ppi pattern. */
function GradeMark({ grade }: { grade: MomentGrade }) {
  return (
    <svg className="grade-mark" viewBox="-100 -100 200 200" aria-hidden="true">
      {patterns[grade].map(({ angle, distance, scale }) => (
        <g key={angle}>
          <path
            d={pepper}
            fill="currentColor"
            fillRule="evenodd"
            transform={`rotate(${angle}) translate(0 ${-distance}) rotate(${distance < 0 ? 0 : 180}) scale(${scale})`}
          />
        </g>
      ))}
      {grade === "rare" ? (
        <circle r="92" fill="none" stroke="currentColor" strokeWidth="7" strokeDasharray="20 8.9" />
      ) : null}
    </svg>
  );
}

export default GradeMark;
