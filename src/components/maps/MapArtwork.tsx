import { Map } from "lucide-react";

type MapArtworkProps = {
  mapName: string | null;
  result?: "win" | "loss" | "unknown";
  score?: string | null;
  source?: string;
  labels: {
    kicker: string;
    unavailable: string;
    win: string;
    loss: string;
    unknownResult: string;
  };
};

function formatMapName(
  mapName: string | null,
  unavailable = "—",
): string {
  if (!mapName?.trim()) return unavailable;
  return mapName.trim().replace(/^de_/, "").replaceAll("_", " ");
}

function MapArtwork({
  mapName,
  result,
  score,
  source,
  labels,
}: MapArtworkProps) {
  const displayName = formatMapName(mapName, labels.unavailable);
  const mapSlug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "unknown";

  return (
    <div
      className={`map-art map-art--${mapSlug}`}
      role="img"
      aria-label={`${displayName}${score ? `, ${score}` : ""}`}
    >
      <div className="map-art-grid" aria-hidden="true" />
      <div className="map-art-structure" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="map-art-topline">
        <span><Map size={12} /> {labels.kicker}</span>
        {source ? <span>{source}</span> : null}
      </div>
      <div className="map-art-title">
        <strong>{displayName}</strong>
        {score ? <span>{score}</span> : null}
      </div>
      {result ? (
        <span className={`map-art-result ${result}`}>
          {result === "win"
            ? labels.win
            : result === "loss"
              ? labels.loss
              : labels.unknownResult}
        </span>
      ) : null}
    </div>
  );
}

export default MapArtwork;
