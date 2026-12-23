import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Crosshair,
  Search,
  Swords,
  Target,
  X,
} from "lucide-react";
import MapArtwork from "../../components/maps/MapArtwork";
import type { Translations } from "../../i18n/types";
import {
  getFaceitDemoMoments,
  getFaceitMatchDetail,
  type FaceitDemoMoment,
  type FaceitMatchDetail,
  type PlayerMatch,
} from "../../statistics/api";
import {
  filterPlayerMatches,
  formatMatchScore,
  getMatchKd,
  summarizeMatches,
  type MatchCategory,
} from "./matchUtils";

type MatchesPageProps = {
  t: Translations;
  matches: PlayerMatch[];
  statisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  authenticated: boolean;
  faceitId: string | null;
};

const categories: MatchCategory[] = [
  "all",
  "premier",
  "competitive",
  "faceit",
];

function formatMatchDate(value: string | null, fallback: string): string {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toLocaleString();
}

function MatchesPage({
  t,
  matches,
  statisticsStatus,
  authenticated,
  faceitId,
}: MatchesPageProps) {
  const [category, setCategory] = useState<MatchCategory>("all");
  const [query, setQuery] = useState("");
  const currentFaceitId = authenticated ? faceitId : null;
  const [momentResult, setMomentResult] = useState<{
    faceitId: string;
    status: "ready" | "error";
    moments: FaceitDemoMoment[];
  } | null>(null);
  const momentStatus = !currentFaceitId
    ? "idle"
    : momentResult?.faceitId === currentFaceitId
      ? momentResult.status
      : "loading";
  const moments = useMemo(
    () => momentResult?.faceitId === currentFaceitId
      ? momentResult.moments
      : [],
    [momentResult, currentFaceitId],
  );
  const [selectedMatch, setSelectedMatch] = useState<PlayerMatch | null>(null);
  const [detail, setDetail] = useState<FaceitMatchDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");

  useEffect(() => {
    if (!currentFaceitId) return;

    let active = true;
    void getFaceitDemoMoments().then((result) => {
      if (!active) return;
      setMomentResult({
        faceitId: currentFaceitId,
        status: "ready",
        moments: result.moments,
      });
    }).catch(() => {
      if (active) {
        setMomentResult({
          faceitId: currentFaceitId,
          status: "error",
          moments: [],
        });
      }
    });
    return () => {
      active = false;
    };
  }, [currentFaceitId]);

  const visibleMatches = useMemo(
    () => filterPlayerMatches(matches, category, query),
    [matches, category, query],
  );
  const summary = useMemo(
    () => summarizeMatches(visibleMatches),
    [visibleMatches],
  );
  const highlightCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const moment of moments) {
      counts[moment.provider_match_id] =
        (counts[moment.provider_match_id] ?? 0) + 1;
    }
    return counts;
  }, [moments]);

  const openMatch = async (match: PlayerMatch) => {
    setSelectedMatch(match);
    setDetail(null);
    if (!faceitId) {
      setDetailStatus("error");
      return;
    }
    setDetailStatus("loading");
    try {
      const result = await getFaceitMatchDetail(
        match.provider_match_id,
        faceitId,
      );
      setDetail(result);
      setDetailStatus(result ? "ready" : "error");
    } catch {
      setDetailStatus("error");
    }
  };

  const closeDetail = () => {
    setSelectedMatch(null);
    setDetail(null);
    setDetailStatus("idle");
  };

  const filterLabels: Record<MatchCategory, string> = {
    all: t.matchesFilterAll,
    premier: t.matchesFilterPremier,
    competitive: t.matchesFilterCompetitive,
    faceit: t.matchesFilterFaceit,
  };
  const showSteamSourceNotice =
    category === "premier" || category === "competitive";

  return (
    <div className="matches-page">
      <header className="page-hero matches-hero">
        <div>
          <div className="eyebrow">FRAGSCOPE / MATCH CENTER</div>
          <h1>{t.matches}</h1>
          <p>{t.matchesSubtitle}</p>
        </div>
        <div className="page-hero-mark" aria-hidden="true">
          <Swords size={28} />
        </div>
      </header>

      <section className="match-summary-grid" aria-label={t.matches}>
        <div className="match-summary-card">
          <span>{t.matchesTracked}</span>
          <strong>{summary.total}</strong>
          <Swords size={17} aria-hidden="true" />
        </div>
        <div className="match-summary-card">
          <span>{t.matchesWins}</span>
          <strong>{summary.wins}</strong>
          <Target size={17} aria-hidden="true" />
        </div>
        <div className="match-summary-card">
          <span>{t.matchesWinRate}</span>
          <strong>{summary.winRate === null ? "—" : `${summary.winRate.toFixed(1)}%`}</strong>
          <Crosshair size={17} aria-hidden="true" />
        </div>
        <div className="match-summary-card">
          <span>{t.matchesAverageKd}</span>
          <strong>{summary.averageKd?.toFixed(2) ?? "—"}</strong>
          <Target size={17} aria-hidden="true" />
        </div>
      </section>

      <section className="match-browser">
        <div className="match-browser-toolbar">
          <div className="match-category-tabs" role="tablist" aria-label={t.matches}>
            {categories.map((item) => (
              <button
                type="button"
                role="tab"
                aria-selected={category === item}
                className={category === item ? "active" : ""}
                key={item}
                onClick={() => setCategory(item)}
              >
                {filterLabels[item]}
              </button>
            ))}
          </div>
          <label className="match-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.matchesSearchPlaceholder}
              aria-label={t.matchesSearchPlaceholder}
            />
          </label>
        </div>

        {statisticsStatus === "loading" ? (
          <div className="matches-message" role="status">
            <span className="loading-pulse" />
            {t.loadingMatches}
          </div>
        ) : !authenticated || statisticsStatus === "disconnected" ? (
          <div className="matches-message">
            <Swords size={22} />
            <div>
              <strong>{t.authenticationRequiredTitle}</strong>
              <p>{t.authenticationRequiredDescription}</p>
            </div>
          </div>
        ) : statisticsStatus === "error" ? (
          <div className="matches-message error" role="alert">
            <div>
              <strong>{t.matchHistoryErrorTitle}</strong>
              <p>{t.matchHistoryErrorDescription}</p>
            </div>
          </div>
        ) : showSteamSourceNotice ? (
          <div className="matches-message source-unavailable">
            <Swords size={22} />
            <div>
              <strong>{t.matchesSourceUnavailableTitle}</strong>
              <p>{t.matchesSourceUnavailableDescription}</p>
            </div>
          </div>
        ) : visibleMatches.length > 0 ? (
          <div className="match-list">
            {visibleMatches.map((match) => {
              const highlightCount = momentStatus === "ready"
                ? String(highlightCounts[match.provider_match_id] ?? 0)
                : "—";
              const result = match.won === true
                ? "win"
                : match.won === false
                  ? "loss"
                  : "unknown";
              const score = formatMatchScore(match.score);
              return (
                <article
                  className="match-row"
                  key={match.provider_match_id}
                >
                  <MapArtwork
                    mapName={match.map}
                    result={result}
                    score={score}
                    source="FACEIT"
                    labels={{
                      kicker: t.mapArtworkKicker,
                      unavailable: t.matchMapUnknown,
                      win: t.matchWon,
                      loss: t.matchLost,
                      unknownResult: t.matchResultUnknown,
                    }}
                  />
                  <div className="match-row-main">
                    <div className="match-row-heading">
                      <div>
                        <span className="match-row-source">FACEIT · CS2</span>
                        <h2>{match.map ?? t.matchMapUnknown}</h2>
                      </div>
                      <span className={`match-result ${result}`}>
                        {match.won === true
                          ? t.matchWon
                          : match.won === false
                            ? t.matchLost
                            : t.matchResultUnknown}
                      </span>
                    </div>
                    <div className="match-row-data">
                      <span><CalendarDays size={14} />{formatMatchDate(match.finished_at ?? match.started_at, t.matchDateUnknown)}</span>
                      <span className="match-score">
                        {score ?? t.matchResultUnknown}
                      </span>
                      <span>
                        K/D/A {match.kills ?? "—"} / {match.deaths ?? "—"} / {match.assists ?? "—"}
                      </span>
                      <span>K/D {getMatchKd(match)?.toFixed(2) ?? "—"}</span>
                    </div>
                    <div className="match-row-footer">
                      <span className="match-highlight-count">
                        <Crosshair size={14} />
                        {t.matchesHighlights}: {momentStatus === "error" ? "—" : highlightCount}
                      </span>
                      <span className="match-rating">
                        {t.matchesRating}: {t.matchesRatingUnavailable}
                      </span>
                      <button
                        type="button"
                        className="text-button section-link"
                        onClick={() => void openMatch(match)}
                      >
                        {t.matchesDetails}<ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : faceitId === null && category !== "all" ? (
          <div className="matches-message source-unavailable">
            <Swords size={22} />
            <div>
              <strong>{t.faceitLinkRequiredTitle}</strong>
              <p>{t.faceitLinkRequiredDescription}</p>
            </div>
          </div>
        ) : (
          <div className="matches-message">
            <Search size={22} />
            <div>
              <strong>{t.matchesEmptyTitle}</strong>
              <p>{t.matchesEmptyDescription}</p>
            </div>
          </div>
        )}
        {momentStatus === "error" ? (
          <p className="matches-footnote" role="status">{t.bestMomentsError}</p>
        ) : null}
      </section>

      {selectedMatch ? (
        <div className="match-detail-backdrop" onClick={closeDetail}>
          <section
            className="match-detail-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="match-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="match-detail-heading">
              <div>
                <div className="eyebrow">FACEIT / CS2</div>
                <h2 id="match-detail-title">
                  {detail?.map ?? selectedMatch.map ?? t.matchMapUnknown}
                </h2>
                <p>{selectedMatch.provider_match_id}</p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={closeDetail}
                aria-label={t.close}
              >
                <X size={18} />
              </button>
            </div>
            {detailStatus === "loading" ? (
              <div className="matches-message" role="status">
                {t.matchesDetailsLoading}
              </div>
            ) : detailStatus === "error" ? (
              <div className="inline-alert" role="alert">
                {t.matchesDetailsError}
              </div>
            ) : detail ? (
              <div className="match-detail-grid">
                <div><span>{t.matchKills}</span><strong>{detail.kills ?? "—"}</strong></div>
                <div><span>{t.matchDeaths}</span><strong>{detail.deaths ?? "—"}</strong></div>
                <div><span>{t.matchAssists}</span><strong>{detail.assists ?? "—"}</strong></div>
                <div><span>{t.detectedMomentHeadshots}</span><strong>{detail.headshots ?? "—"}</strong></div>
                <div><span>{t.kd}</span><strong>{detail.kdRatio?.toFixed(2) ?? "—"}</strong></div>
                <div><span>{t.headshotPercentage}</span><strong>{detail.headshotPercentage?.toFixed(1) ?? "—"}%</strong></div>
                <div><span>{t.matchResult}</span><strong>{detail.won === true ? t.matchWon : detail.won === false ? t.matchLost : t.matchResultUnknown}</strong></div>
                <div><span>{t.matchScore}</span><strong>{formatMatchScore(selectedMatch.score) ?? "—"}</strong></div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}

export default MatchesPage;
