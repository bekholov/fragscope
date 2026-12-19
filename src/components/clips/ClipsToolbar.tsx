import type { ClipFilter } from "../../types/clips";

type ClipsToolbarProps = {
  filters: ClipFilter[];
  activeFilter: ClipFilter;
  onFilterChange: (filter: ClipFilter) => void;
};

function ClipsToolbar({
  filters,
  activeFilter,
  onFilterChange,
}: ClipsToolbarProps) {
  return (
    <div className="clips-toolbar">
      {filters.map((filter) => (
        <button
          key={filter}
          className={activeFilter === filter ? "filter-active" : ""}
          onClick={() => onFilterChange(filter)}
        >
          {filter}
        </button>
      ))}
    </div>
  );
}

export default ClipsToolbar;
