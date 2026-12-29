import { useId } from "react";
import type { Skill, SkillId } from "../../../backend/src/statistics/growthText";
import { pepper } from "../moments/pepper";

const outer = pepper.slice(0, pepper.indexOf("Z") + 1);
const arches = Array.from({ length: 44 }, (_, index) => index * 360 / 44);
const places: Record<SkillId, [number, number]> = {
  aim: [250, 132], attack: [368, 250], team: [250, 368], patience: [132, 250],
};

/** A do'ppi from above: each of its peppers is filled as far as the skill goes. */
function SkillHat({ skills, label }: { skills: Skill[]; label: string }) {
  const id = useId();
  return (
    <svg className="skill-hat" viewBox="0 0 500 500" role="img" aria-label={label}>
      <circle cx="250" cy="250" r="246" className="hat-felt" />
      <g className="hat-thread">
        {arches.map((angle) => (
          <path
            key={angle}
            transform={`translate(250 250) rotate(${angle}) translate(0 -226)`}
            d="M-13 14V2A13 13 0 0 1 13 2V14M-6 14V4A6 6 0 0 1 6 4V14"
          />
        ))}
        <circle cx="250" cy="250" r="211" strokeWidth="3" />
        <path d="M102 102L398 398M398 102L102 398" strokeDasharray="8 6" opacity=".7" />
      </g>
      {skills.map((skill) => {
        const [x, y] = places[skill.id];
        // The drawing is 128 high, from 70 under the middle upwards.
        const height = 128 * (skill.score ?? 0) / 100;
        return (
          <g key={skill.id} transform={`translate(${x} ${y})`} className={`is-${skill.id}`}>
            <clipPath id={`${id}${skill.id}`}><rect x="-60" y={62 - height} width="120" height="140" /></clipPath>
            <path className="hat-empty" transform="translate(-2 18) scale(2.35)" d={outer} />
            <g clipPath={`url(#${id}${skill.id})`}>
              <path fill="currentColor" transform="translate(-2 18) scale(2.35)" d={outer} />
            </g>
            <path className="hat-edge" transform="translate(-2 18) scale(2.35)" d={outer} />
            <text y="28" textAnchor="middle">{skill.score ?? "?"}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default SkillHat;
