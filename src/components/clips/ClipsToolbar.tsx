import type { ClipFilter } from "../../types/clips";
import type { Translations } from "../../i18n/types";

type ClipsToolbarProps = {
  filters: ClipFilter[];
  activeFilter: ClipFilter;
  onFilterChange: (filter: ClipFilter) => void;
  t: Translations;
};

function ClipsToolbar({
  filters,
  activeFilter,
  onFilterChange,
  t,
}: ClipsToolbarProps) {
  const labels: Record<ClipFilter, string> = {
    all: t.clipsFilterAll,
    best: t.clipsFilterBest,
    clutches: t.clipsFilterClutches,
    aces: t.clipsFilterAces,
  };
  return (
    <div className="clips-toolbar">
      {filters.map((filter) => (
        <button
          key={filter}
          className={activeFilter === filter ? "filter-active" : ""}
          onClick={() => onFilterChange(filter)}
        >
          {labels[filter]}
        </button>
      ))}
    </div>
  );
}

export default ClipsToolbar;
