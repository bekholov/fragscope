import ClipsEmptyState from "../../components/clips/ClipsEmptyState";
import ClipsToolbar from "../../components/clips/ClipsToolbar";
import type { ClipFilter } from "../../types/clips";
import type { DashboardStatistics } from "../../statistics/api";

type ClipsPageProps = {
  filters: ClipFilter[];
  activeFilter: ClipFilter;
  onFilterChange: (filter: ClipFilter) => void;
  statisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  matches: DashboardStatistics["matches"];
};

function ClipsPage({
  filters,
  activeFilter,
  onFilterChange,
  statisticsStatus,
  matches,
}: ClipsPageProps) {
  return (
    <div className="clips-page">
      <div className="eyebrow">FRAGSCOPE / MEDIA</div>
      <h1>CS2 Highlights</h1>
      <p>Your best moments. All in one place.</p>

      <ClipsToolbar
        filters={filters}
        activeFilter={activeFilter}
        onFilterChange={onFilterChange}
      />
      {statisticsStatus === "ready" && matches.length > 0 ? (
        <div className="highlight-grid">
          {matches.slice(0, 3).map((match) => (
            <div className="highlight-card" key={match.provider_match_id}>
              <div className="clip-art mirage">
                <span>{match.result ?? "MATCH"}</span>
                <div className="play">▶</div>
              </div>
              <div className="clip-info">
                <strong>{match.map ?? "CS2 Match"}</strong>
                <small>
                  {match.kills ?? "—"} / {match.deaths ?? "—"} / {match.assists ?? "—"}
                  {" · "}
                  {match.finished_at ?? "Recently"}
                </small>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <ClipsEmptyState />
      )}
    </div>
  );
}

export default ClipsPage;
