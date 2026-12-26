import type { MomentGrade } from "../../statistics/momentGrade";
import { gradeRank } from "../../statistics/momentGrade";
import "./moments.css";

export type TimelineMoment = {
  id: string;
  round: number;
  grade: MomentGrade;
  label: string;
};

type MatchTimelineProps = {
  rounds: number;
  moments: TimelineMoment[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  label: string;
};

function MatchTimeline({
  rounds,
  moments,
  selectedId,
  onSelect,
  label,
}: MatchTimelineProps) {
  const last = Math.max(rounds, 1, ...moments.map((moment) => moment.round));
  return (
    <ol className={moments.length ? "timeline" : "timeline is-empty"} aria-label={label}>
      {Array.from({ length: last }, (_, index) => {
        const round = index + 1;
        // One marker per round: the rarest moment stands for it.
        const moment = moments
          .filter((item) => item.round === round)
          .sort((left, right) => gradeRank(right.grade) - gradeRank(left.grade))[0];
        const className = moment
          ? `timeline-mark grade-${moment.grade}`
          : "timeline-tick";
        return (
          <li key={round}>
            {moment && onSelect ? (
              <button
                type="button"
                className={className}
                aria-pressed={selectedId === moment.id}
                aria-label={moment.label}
                title={moment.label}
                onClick={() => onSelect(moment.id)}
              />
            ) : (
              <span
                className={className}
                title={moment?.label}
                role={moment ? "img" : undefined}
                aria-label={moment?.label}
              />
            )}
            <small aria-hidden="true">{round}</small>
          </li>
        );
      })}
    </ol>
  );
}

export default MatchTimeline;
