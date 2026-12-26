import type { ReactNode } from "react";
import { pepper } from "../moments/pepper";

export type AchievementKind = "ace" | "clutch" | "quad" | "knife" | "noscope" | "wallbang";

const flower = (count: number, distance: number, scale: number) =>
  Array.from({ length: count }, (_, index) => (
    <path
      key={index}
      d={pepper}
      fill="currentColor"
      fillRule="evenodd"
      transform={`rotate(${index * 360 / count}) translate(0 ${-distance}) rotate(180) scale(${scale})`}
    />
  ));

const bricks = [
  [-54, -40, 48], [-2, -40, 56], [-54, -13, 26], [-24, -13, 50], [30, -13, 24],
  [-54, 14, 48], [-2, 14, 56],
];

// One pepper for each player who fell; a clutch is one pepper against the others.
const art: Record<AchievementKind, (opponents: number) => ReactNode> = {
  ace: () => flower(5, 33, 0.98),
  quad: () => flower(4, 34, 1.08),
  clutch: (opponents) => (
    <>
      <path d={pepper} fill="currentColor" fillRule="evenodd" transform="translate(0 2) scale(1.55)" />
      {Array.from({ length: opponents }, (_, index) => (
        <path
          key={index}
          className="badge-thread"
          d="M0-9L7 0L0 9L-7 0Z"
          transform={`rotate(${(index - (opponents - 1) / 2) * 32 + 180}) translate(0 -49) scale(1.25)`}
        />
      ))}
    </>
  ),
  // An Uzbek pichoq with its upturned tip.
  knife: () => (
    <g transform="rotate(-38) translate(-4 0)">
      <path d="M-6-13H46C62-13 70-20 76-30C78-8 62 9 40 9H-6Z" fill="currentColor" />
      <path className="badge-thread" d="M-62-11Q-68-2-60 9H-10V-11Z" />
      <path className="badge-cut" d="M2 2H42M-50-11V9M-36-11V9M-22-11V9" />
    </g>
  ),
  noscope: () => (
    <>
      <g fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round">
        <circle r="33" />
        <path d="M0-54V-20M0 54V20M-54 0H-20M54 0H20" />
      </g>
      <circle r="5" fill="currentColor" />
    </>
  ),
  wallbang: () => (
    <>
      {bricks.map(([x, y, width]) => (
        <rect key={`${x} ${y}`} x={x} y={y} width={width} height="23" rx="3" fill="currentColor" />
      ))}
      <path
        className="badge-ground"
        d="M4-26L12-10L30-12L19 2L28 18L10 14L0 30L-6 13L-24 14L-13 0L-22-15L-5-11Z"
      />
      <circle className="badge-thread" cx="3" cy="1" r="7" />
    </>
  ),
};

/** A patch sewn like the top of a do'ppi. */
function AchievementBadge({ kind, opponents = 1 }: { kind: AchievementKind; opponents?: number }) {
  return (
    <svg className={`badge badge-${kind}`} viewBox="-104 -104 208 208" aria-hidden="true">
      <circle r="100" fill="currentColor" />
      <circle className="badge-ground" r="92" />
      <circle className="badge-stitch" r="96" />
      <g className="badge-rim">
        {Array.from({ length: 20 }, (_, index) => (
          <g key={index} transform={`rotate(${index * 18}) translate(0 -78) scale(.55)`}>
            <path d="M-18 20V5A18 18 0 0 1 18 5V20" />
            <path className="badge-thread" d="M0-3L5 7L0 18L-5 7Z" />
          </g>
        ))}
        <circle r="66" />
      </g>
      {art[kind](opponents)}
    </svg>
  );
}

export default AchievementBadge;
