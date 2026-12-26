import type { MomentGrade } from "../../statistics/momentGrade";
import { pepperOutline } from "./pepper";

const cut = "M-1 11.5C-8 11.5-11.8 6.5-11 0C-10-7.5-3-11.5.5-19C2-11.5 11-7 10.2 1.5C9.4 8 5.5 11.5-1 11.5Z";
const inner = "M-1 7.5C-5.2 7.5-7.6 4.5-7 .5C-6.3-4-2-6.5.8-10.5C2.5-6 6.8-3.5 6.2 1.5C5.7 5.5 3 7.5-1 7.5Z";
const pepper = `${pepperOutline}${cut}${inner}`;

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
        <path
          key={angle}
          d={pepper}
          fill="currentColor"
          fillRule="evenodd"
          transform={`rotate(${angle}) translate(0 ${-distance}) rotate(${distance < 0 ? 0 : 180}) scale(${scale})`}
        />
      ))}
      {grade === "rare" ? (
        <circle r="92" fill="none" stroke="currentColor" strokeWidth="7" strokeDasharray="20 8.9" />
      ) : null}
    </svg>
  );
}

export default GradeMark;
