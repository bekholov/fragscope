import type { Highlight } from "../../types/dashboard";
import HighlightCard from "./HighlightCard";

type HighlightGridProps = {
  highlights: Highlight[];
};

function HighlightGrid({ highlights }: HighlightGridProps) {
  return (
    <div className="highlight-grid">
      {highlights.map((highlight) => (
        <HighlightCard key={highlight.title} {...highlight} />
      ))}
    </div>
  );
}

export default HighlightGrid;
