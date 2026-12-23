import ClipsEmptyState from "../../components/clips/ClipsEmptyState";
import ClipsToolbar from "../../components/clips/ClipsToolbar";
import MapArtwork from "../../components/maps/MapArtwork";
import type { ClipFilter } from "../../types/clips";
import {
  getDemoAcquisitions,
  getFaceitDemoMoments,
  getHighlightLibrary,
  getFaceitMatchDetail,
  getSubscriptionOverview,
  createHighlightClip,
  retryHighlightRender,
  requestDemoAcquisition,
  type DashboardStatistics,
  type DemoAcquisitionStatus,
  type FaceitDemoMoment,
  type FaceitDemoProcessing,
  type HighlightVideo,
  type FaceitMatchDetail,
  type PlayerMatch,
  type SubscriptionOverview,
} from "../../statistics/api";
import { useCallback, useEffect, useState } from "react";
import type { Translations } from "../../i18n/types";
import { momentTitleKey } from "../../statistics/momentLabels";
import { formatMatchScore } from "../Matches/matchUtils";

function formatDemoTimestamp(timestampMs: number): string {
  const totalSeconds = Math.floor(timestampMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function formatVideoDuration(durationMs: number): string {
  const totalSeconds = Math.floor(durationMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

type ClipsPageProps = {
  filters: ClipFilter[];
  activeFilter: ClipFilter;
  onFilterChange: (filter: ClipFilter) => void;
  statisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  matches: DashboardStatistics["matches"];
  faceitId: string | null;
  steamId: string | null;
  authenticated: boolean;
  t: Translations;
};

function ClipsPage({
  filters,
  activeFilter,
  onFilterChange,
  statisticsStatus,
  matches,
  faceitId,
  steamId,
  authenticated,
  t,
}: ClipsPageProps) {
  const [selectedMatch, setSelectedMatch] = useState<PlayerMatch | null>(null);
  const [detail, setDetail] = useState<FaceitMatchDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const [detailError, setDetailError] = useState<string | null>(null);
  const [demoStatuses, setDemoStatuses] = useState<
    Record<string, DemoAcquisitionStatus>
  >({});
  const [requestingDemoId, setRequestingDemoId] = useState<string | null>(null);
  const [demoErrorCode, setDemoErrorCode] = useState<string | null>(null);
  const [demoStatusError, setDemoStatusError] = useState(false);
  const [faceitMoments, setFaceitMoments] = useState<FaceitDemoMoment[]>([]);
  const [faceitProcessing, setFaceitProcessing] = useState<FaceitDemoProcessing[]>([]);
  const [momentRequestState, setMomentRequestState] = useState<{
    accountId: string;
    status: "ready" | "empty" | "error";
  } | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionOverview | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [videos, setVideos] = useState<HighlightVideo[]>([]);
  const [libraryStatus, setLibraryStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [eventFilter, setEventFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [matchFilter, setMatchFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [dateReference, setDateReference] = useState(0);
  const [sortFilter, setSortFilter] = useState<"score" | "recent">("score");
  const [retryingRenderId, setRetryingRenderId] = useState<string | null>(null);
  const [renderRetryError, setRenderRetryError] = useState(false);
  const [libraryTab, setLibraryTab] = useState<"all" | "uncreated" | "progress" | "created">("all");
  const [librarySearch, setLibrarySearch] = useState("");
  const [creatingMomentId, setCreatingMomentId] = useState<string | null>(null);
  const [createError, setCreateError] = useState<{
    momentId: string;
    code: string;
  } | null>(null);
  const completedRenders = faceitMoments.filter(
    (moment) => moment.render_status === "completed",
  ).length;

  useEffect(() => {
    let active = true;
    if (!authenticated) {
      return () => { active = false; };
    }
    const request = Promise.resolve().then(() => {
      if (!active) return null;
      setSubscriptionStatus("loading");
      return getSubscriptionOverview();
    });
    void request.then((overview) => {
      if (!active || !overview) return;
      setSubscription(overview);
      setSubscriptionStatus("ready");
    }).catch(() => {
      if (active) setSubscriptionStatus("error");
    });
    return () => { active = false; };
  }, [authenticated]);

  useEffect(() => {
    let active = true;
    if (!authenticated) {
      return () => { active = false; };
    }
    const request = Promise.resolve().then(() => {
      if (!active) return null;
      setLibraryStatus((current) => current === "ready" ? current : "loading");
      return getHighlightLibrary();
    });
    void request.then((items) => {
      if (!active || !items) return;
      setVideos(items);
      setLibraryStatus("ready");
    }).catch(() => {
      if (active) setLibraryStatus("error");
    });
    return () => { active = false; };
  }, [authenticated, completedRenders]);

  const momentAccountId = steamId ?? faceitId;
  const sourceLabel = (source: HighlightVideo["source_provider"]) =>
    source === "steam" ? t.clipsSourceSteam : t.clipsSourceFaceit;

  const refreshFaceitMoments = useCallback(async (
    requestedAccountId: string,
    isActive: () => boolean = () => true,
  ) => {
    const result = await getFaceitDemoMoments();
    if (!isActive()) return;
    setFaceitMoments(result.moments);
    setFaceitProcessing(result.processing);
    setMomentRequestState({
      accountId: requestedAccountId,
      status: result.moments.length > 0 || result.processing.length > 0
        ? "ready"
        : "empty",
    });
  }, []);

  useEffect(() => {
    let active = true;
    if (authenticated && momentAccountId) {
      void getFaceitDemoMoments().then((result) => {
        if (!active) return;
        setFaceitMoments(result.moments);
        setFaceitProcessing(result.processing);
        setMomentRequestState({
          accountId: momentAccountId,
          status: result.moments.length > 0 || result.processing.length > 0
            ? "ready"
            : "empty",
        });
      }).catch(() => {
        if (active) setMomentRequestState({ accountId: momentAccountId, status: "error" });
      });
    }
    return () => { active = false; };
  }, [authenticated, momentAccountId, refreshFaceitMoments]);

  useEffect(() => {
    const hasProcessingJobs =
      momentRequestState?.accountId === momentAccountId &&
      faceitProcessing.some(
        (item) => item.status === "queued" || item.status === "processing",
      );
    if (!authenticated || !momentAccountId || !hasProcessingJobs) return;
    let active = true;
    const interval = window.setInterval(() => {
      void refreshFaceitMoments(momentAccountId, () => active).catch(() => {
        if (active) setMomentRequestState({ accountId: momentAccountId, status: "error" });
      });
    }, 2500);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [
    authenticated,
    momentAccountId,
    faceitProcessing,
    momentRequestState,
    refreshFaceitMoments,
  ]);

  const momentsStatus = !authenticated
    ? "unauthenticated"
    : !momentAccountId
      ? "unlinked"
      : momentRequestState?.accountId !== momentAccountId
        ? "loading"
        : momentRequestState.status;

  const updateDemoStatuses = useCallback(async () => {
    const acquisitions = await getDemoAcquisitions();
    setDemoStatuses((current) => ({
      ...current,
      ...Object.fromEntries(
        acquisitions.map((acquisition) => [
          acquisition.provider_match_id,
          acquisition.status,
        ]),
      ),
    }));
    setDemoStatusError(false);
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    void getDemoAcquisitions()
      .then((acquisitions) => {
        if (!active) return;
        setDemoStatuses((current) => ({
          ...current,
          ...Object.fromEntries(
            acquisitions.map((acquisition) => [
              acquisition.provider_match_id,
              acquisition.status,
            ]),
          ),
        }));
        setDemoStatusError(false);
      })
      .catch(() => {
        if (active) setDemoStatusError(true);
      });
    return () => { active = false; };
  }, [authenticated, updateDemoStatuses]);

  const hasPendingDemo = matches.some((match) => {
    const status =
      demoStatuses[match.provider_match_id] ?? match.demo_acquisition_status;
    return (
      status === "waiting_for_download" ||
      status === "downloading" ||
      status === "validating"
    );
  });

  useEffect(() => {
    if (!authenticated || !hasPendingDemo) return;
    const interval = window.setInterval(() => {
      void updateDemoStatuses().catch(() => setDemoStatusError(true));
    }, 2500);
    return () => window.clearInterval(interval);
  }, [authenticated, hasPendingDemo, updateDemoStatuses]);

  const requestDemo = async (matchId: string) => {
    setRequestingDemoId(matchId);
    setDemoErrorCode(null);
    try {
      const result = await requestDemoAcquisition(matchId);
      setDemoStatuses((current) => ({
        ...current,
        [matchId]: result.status,
      }));
    } catch (error) {
      setDemoErrorCode(error instanceof Error ? error.message : "DEMO_ACQUISITION_FAILED");
    } finally {
      setRequestingDemoId(null);
    }
  };

  const createClip = async (momentId: string) => {
    setCreatingMomentId(momentId);
    setCreateError(null);
    try {
      await createHighlightClip(momentId);
      if (momentAccountId) await refreshFaceitMoments(momentAccountId);
    } catch (error) {
      setCreateError({
        momentId,
        code: error instanceof Error ? error.message : "CLIP_CREATE_FAILED",
      });
    } finally {
      setCreatingMomentId(null);
    }
  };

  const retryRender = async (renderJobId: string) => {
    setRetryingRenderId(renderJobId);
    setRenderRetryError(false);
    try {
      await retryHighlightRender(renderJobId);
      if (momentAccountId) await refreshFaceitMoments(momentAccountId);
    } catch {
      setRenderRetryError(true);
    } finally {
      setRetryingRenderId(null);
    }
  };

  const openMatch = async (match: PlayerMatch) => {
    setSelectedMatch(match);
    setDetail(null);
    setDetailError(null);

    if (!faceitId) {
      setDetailStatus("error");
      setDetailError("FACEIT account is not linked");
      return;
    }

    setDetailStatus("loading");
    try {
      const next = await getFaceitMatchDetail(match.provider_match_id, faceitId);
      if (!next) {
        setDetailStatus("empty");
      } else {
        setDetail(next);
        setDetailStatus("idle");
      }
    } catch (error) {
      setDetailStatus("error");
      setDetailError(
        error instanceof Error ? error.message : "MATCH_DETAIL_UNAVAILABLE",
      );
    }
  };

  return (
    <div className="clips-page">
      <div className="eyebrow">FRAGSCOPE / MEDIA</div>
      <h1>{t.clipsTitle}</h1>
      <p>{t.clipsSubtitle}</p>

      <ClipsToolbar
        filters={filters}
        activeFilter={activeFilter}
        onFilterChange={onFilterChange}
        t={t}
      />
      {statisticsStatus === "loading" ? (
        <ClipsEmptyState
          title={t.loadingMatches}
          description={t.loadingMatchesDescription}
        />
      ) : statisticsStatus === "disconnected" || !authenticated ? (
        <ClipsEmptyState
          title={t.authenticationRequiredTitle}
          description={t.authenticationRequiredDescription}
        />
      ) : statisticsStatus === "error" ? (
        <ClipsEmptyState
          title={t.matchHistoryErrorTitle}
          description={t.matchHistoryErrorDescription}
        />
      ) : !faceitId ? (
        <ClipsEmptyState
          title={t.faceitLinkRequiredTitle}
          description={t.faceitLinkRequiredDescription}
        />
      ) : matches.length > 0 ? (
        <div className="highlight-grid">
          {matches.map((match) => (
            <article
              className="highlight-card match-card"
              key={match.provider_match_id}
            >
              <button
                type="button"
                className="match-card-detail"
                onClick={() => void openMatch(match)}
              >
                <MapArtwork
                  mapName={match.map}
                  result={match.won === true ? "win" : match.won === false ? "loss" : "unknown"}
                  score={formatMatchScore(match.score)}
                  source="FACEIT"
                  labels={{
                    kicker: t.mapArtworkKicker,
                    unavailable: t.matchMapUnknown,
                    win: t.matchWon,
                    loss: t.matchLost,
                    unknownResult: t.matchResultUnknown,
                  }}
                />
                <div className="clip-info">
                  <strong>{match.map ?? t.matchMapUnknown}</strong>
                  <small className="match-meta-line">
                    {t.matchId}: {match.provider_match_id}
                  </small>
                  <small className="match-meta-line">
                    {t.matchDate}:{" "}
                    {match.finished_at || match.started_at
                      ? new Date(match.finished_at ?? match.started_at ?? "").toLocaleString()
                      : t.matchDateUnknown}
                  </small>
                  <small className="match-meta-line">
                    {t.matchResult}:{" "}
                    {match.won === true
                      ? t.matchWon
                      : match.won === false
                        ? t.matchLost
                        : t.matchResultUnknown}
                  </small>
                  <small className="match-meta-line">
                    {match.kills ?? "—"} / {match.deaths ?? "—"} / {match.assists ?? "—"}
                  </small>
                </div>
              </button>
              {(() => {
                const demoStatus =
                  demoStatuses[match.provider_match_id] ??
                  match.demo_acquisition_status;
                const demoStatusLabel: Record<DemoAcquisitionStatus, string> = {
                  available: t.demoAvailable,
                  configuration_required: t.demoHostNotConfigured,
                  waiting_for_download: t.demoWaitingDownload,
                  downloading: t.demoDownloading,
                  validating: t.demoValidating,
                  downloaded: t.demoDownloaded,
                  unavailable: t.demoUnavailable,
                  failed: t.demoFailed,
                };
                const canRequest =
                  demoStatus === "available" || demoStatus === "failed";
                return (
                  <div className="demo-acquisition">
                    <small className={`demo-status ${demoStatus}`}>
                      {t.demoAvailability}: {demoStatusLabel[demoStatus]}
                    </small>
                    {canRequest ? (
                      <button
                        type="button"
                        className="demo-acquisition-button"
                        disabled={requestingDemoId === match.provider_match_id}
                        onClick={() => void requestDemo(match.provider_match_id)}
                      >
                        {requestingDemoId === match.provider_match_id
                          ? t.requestingDemoDownload
                          : demoStatus === "failed"
                            ? t.retryDemoDownload
                            : t.requestDemoDownload}
                      </button>
                    ) : null}
                  </div>
                );
              })()}
            </article>
          ))}
        </div>
      ) : (
        <ClipsEmptyState
          title={t.noRecentMatchesTitle}
          description={t.noRecentMatchesDescription}
        />
      )}
      {demoStatusError ? (
        <p className="demo-acquisition-error" role="status">{t.demoStatusError}</p>
      ) : null}
      {demoErrorCode ? (
        <p className="demo-acquisition-error" role="alert">
          {demoErrorCode === "FACEIT_DEMO_HOSTS_NOT_CONFIGURED"
            ? t.demoHostNotConfigured
            : demoErrorCode === "FACEIT_DEMO_UNAVAILABLE"
              ? t.demoUnavailable
              : t.demoRequestError}
        </p>
      ) : null}
      {renderRetryError ? (
        <p className="demo-acquisition-error" role="alert">{t.retryVideoError}</p>
      ) : null}

      <section className="match-detail subscription-overview" aria-live="polite">
        <div className="match-detail-heading">
          <div>
            <div className="eyebrow">FRAGSCOPE / PLAN</div>
            <h2>{t.subscriptionTitle}</h2>
          </div>
        </div>
        {!authenticated ? (
          <p className="muted">{t.authenticationRequiredDescription}</p>
        ) : subscriptionStatus === "loading" ? (
          <p className="muted">{t.subscriptionLoading}</p>
        ) : subscriptionStatus === "error" ? (
          <p className="match-detail-error" role="alert">{t.subscriptionError}</p>
        ) : subscriptionStatus === "ready" && subscription ? (
          <>
            <p className="subscription-plan-name">
              {subscription.subscription?.plan_code === "free"
                ? t.subscriptionFreePlan
                : subscription.subscription?.display_name ?? t.subscriptionRequired}
            </p>
            <p className="muted">{t.subscriptionBillingUnavailable}</p>
            <div className="subscription-usage">
              <span>
                {t.subscriptionUsage}:{" "}
                {subscription.usage.reserved_highlights +
                  subscription.usage.completed_highlights}
                {" / "}
                {subscription.usage.monthly_highlight_limit ?? "—"}
              </span>
              <span>
                {t.subscriptionStorage}:{" "}
                {subscription.usage.stored_video_bytes.toLocaleString()}
                {" / "}
                {subscription.usage.max_storage_bytes?.toLocaleString() ?? "—"}
                {" bytes"}
              </span>
            </div>
          </>
        ) : null}
      </section>

      <section className="match-detail detected-moments" aria-live="polite">
        <div className="match-detail-heading">
          <div>
            <div className="eyebrow">CS2 DEMO EVENTS</div>
            <h2>{t.detectedMomentsTitle}</h2>
            <p className="muted">{t.detectedMomentsSubtitle}</p>
          </div>
        </div>
        {momentsStatus === "loading" ? (
          <p className="muted">{t.detectedMomentsLoading}</p>
        ) : momentsStatus === "error" ? (
          <p className="match-detail-error" role="alert">{t.detectedMomentsError}</p>
        ) : momentsStatus === "unauthenticated" ? (
          <p className="muted">{t.detectedMomentsUnauthenticated}</p>
        ) : momentsStatus === "unlinked" ? (
          <p className="muted">{t.detectedMomentsUnlinked}</p>
        ) : null}
        {momentsStatus === "empty" ? (
          <p className="muted">{t.detectedMomentsEmpty}</p>
        ) : null}
        {momentsStatus === "ready" ? (
          <>
            {subscriptionStatus === "ready" && !subscription?.subscription ? (
              <p className="muted">{t.subscriptionRequired}</p>
            ) : null}
            <div className="demo-processing-list">
              {faceitProcessing.map((item) => {
                const statusLabel: Record<FaceitDemoProcessing["status"], string> = {
                  queued: t.momentWaiting,
                  processing: t.momentProcessing,
                  completed: t.momentCompleted,
                  failed: t.momentFailed,
                  blocked: t.momentBlocked,
                  cancelled: t.momentCancelled,
                };
                return (
                  <div
                    className={`demo-processing-status ${item.status}`}
                    key={item.provider_match_id}
                  >
                    <span>{item.map_name ?? t.matchMapUnknown}</span>
                    <span>{item.progress}%</span>
                    <strong>{statusLabel[item.status]}</strong>
                  </div>
                );
              })}
            </div>
            {faceitMoments.length === 0 && faceitProcessing.length > 0 &&
            faceitProcessing.every((item) => item.status === "completed") ? (
              <p className="muted">{t.detectedMomentsEmpty}</p>
            ) : null}
            <div className="detected-moments-grid">
              {faceitMoments.map((moment) => (
                (() => {
                  const renderLabels: Record<
                    NonNullable<FaceitDemoMoment["render_status"]>,
                    string
                  > = {
                    queued: t.renderQueued,
                    processing: t.renderProcessing,
                    completed: t.renderCompleted,
                    failed: t.renderFailed,
                    blocked: t.renderBlocked,
                    cancelled: t.renderCancelled,
                  };
                  const createErrors: Record<string, string> = {
                    capture_adapter_not_configured: t.clipErrorUnavailable,
                    monthly_highlight_limit_reached: t.clipErrorMonthlyLimit,
                    subscription_required: t.subscriptionRequired,
                  };
                  const renderJobId = moment.render_job_id;
                  const timestamp = moment.timestamp_ms === null
                    ? "—"
                    : formatDemoTimestamp(moment.timestamp_ms);
                  return (
                <article
                  className="detected-moment-card"
                  key={`${moment.provider_match_id}-${moment.round_number}-${moment.tick}-${moment.moment_type}`}
                >
                  <div className="detected-moment-heading">
                    <strong>{t[momentTitleKey[moment.moment_type]]}</strong>
                    <span>
                      {t.detectedMomentStatus}:{" "}
                      {moment.render_status
                        ? renderLabels[moment.render_status]
                        : t.renderNotQueued}
                    </span>
                  </div>
                  <div className="detected-moment-details">
                    <span>{t.detectedMomentSource}: {sourceLabel(moment.source_provider)}</span>
                    <span>{t.highlightScore}: {moment.score ?? "—"}</span>
                    <span>{t.detectedMomentMap}: {moment.map_name ?? t.matchMapUnknown}</span>
                    {moment.match_date ? (
                      <span>{t.matchDate}: {new Date(moment.match_date).toLocaleString()}</span>
                    ) : null}
                    <span>{t.detectedMomentRound}: {moment.round_number}</span>
                    <span>{t.detectedMomentKills}: {moment.kill_count}</span>
                    <span>{t.detectedMomentHeadshots}: {moment.headshot_count}</span>
                    <span>{t.detectedMomentPlayer}: {moment.player_name ?? "—"}</span>
                    <span>{t.detectedMomentWeapon}: {moment.weapon ?? "—"}</span>
                    <span>{t.detectedMomentTimestamp}: {timestamp}</span>
                  </div>
                  {moment.render_status === "queued" ||
                  moment.render_status === "processing" ? (
                    <div className="clip-progress" role="status">
                      <progress aria-label={t.creatingClip} />
                      <span>
                        {moment.render_status === "queued"
                          ? t.clipProgressQueued
                          : moment.render_stage === "capture"
                            ? t.clipProgressCapture
                            : t.clipProgressFinishing}
                      </span>
                    </div>
                  ) : null}
                  {moment.render_status === "completed" ? (
                    <p className="clip-ready">{t.clipReady}</p>
                  ) : null}
                  {createError?.momentId === moment.moment_id ? (
                    <p className="demo-acquisition-error" role="alert">
                      {createErrors[createError.code] ??
                        `${t.clipCreateError} (${createError.code})`}
                    </p>
                  ) : null}
                  {renderJobId &&
                  (moment.render_status === "failed" || moment.render_status === "blocked") ? (
                    <button
                      type="button"
                      className="demo-acquisition-button retry-render-button"
                      disabled={retryingRenderId === renderJobId}
                      onClick={() => void retryRender(renderJobId)}
                    >
                      {retryingRenderId === renderJobId
                        ? t.retryingVideo
                        : t.retryVideo}
                    </button>
                  ) : null}
                  {!renderJobId ? (
                    <button
                      type="button"
                      className="demo-acquisition-button retry-render-button"
                      disabled={creatingMomentId === moment.moment_id}
                      onClick={() => void createClip(moment.moment_id)}
                    >
                      {creatingMomentId === moment.moment_id ? t.creatingClip : t.createClip}
                    </button>
                  ) : null}
                </article>
                  );
                })()
              ))}
            </div>
            <p className="muted moments-video-note">{t.momentsAreNotVideos}</p>
          </>
        ) : null}
      </section>

      {selectedMatch ? (
        <section className="match-detail" aria-live="polite">
          <div className="match-detail-heading">
            <div>
              <div className="eyebrow">FACEIT MATCH DETAILS</div>
              <h2>{detail?.map ?? selectedMatch.map ?? t.matchMapUnknown}</h2>
            </div>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setSelectedMatch(null);
                setDetail(null);
                setDetailStatus("idle");
              }}
            >
              Close
            </button>
          </div>
          {detailStatus === "loading" ? (
            <p className="muted">Loading detailed match statistics...</p>
          ) : detailStatus === "error" ? (
            <p className="match-detail-error">{detailError}</p>
          ) : detailStatus === "empty" ? (
            <p className="muted">No detailed statistics were returned for this match.</p>
          ) : detail ? (
            <div className="match-detail-grid">
              <div><span>Kills</span><strong>{detail.kills ?? "—"}</strong></div>
              <div><span>Deaths</span><strong>{detail.deaths ?? "—"}</strong></div>
              <div><span>Assists</span><strong>{detail.assists ?? "—"}</strong></div>
              <div><span>Headshots</span><strong>{detail.headshots ?? "—"}</strong></div>
              <div><span>K/D</span><strong>{detail.kdRatio?.toFixed(2) ?? "—"}</strong></div>
              <div><span>HS %</span><strong>{detail.headshotPercentage?.toFixed(2) ?? "—"}%</strong></div>
              <div><span>Outcome</span><strong>{detail.won === true ? "Win" : detail.won === false ? "Loss" : "—"}</strong></div>
              <div><span>Map</span><strong>{detail.map ?? "—"}</strong></div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="match-detail highlight-library" aria-live="polite">
        <div className="match-detail-heading">
          <div>
            <div className="eyebrow">FRAGSCOPE / PRIVATE MP4</div>
            <h2>{t.highlightLibraryTitle}</h2>
            <p className="muted">{t.highlightLibrarySubtitle}</p>
          </div>
        </div>
        {!authenticated ? (
          <p className="muted">{t.authenticationRequiredDescription}</p>
        ) : libraryStatus === "loading" ? (
          <p className="muted">{t.highlightLibraryLoading}</p>
        ) : libraryStatus === "error" ? (
          <p className="match-detail-error" role="alert">{t.highlightLibraryError}</p>
        ) : libraryStatus === "ready" ? (
          <>
            <div className="library-tabs" role="tablist" aria-label={t.highlightLibraryTitle}>
              {([
                ["all", t.libraryTabAll, faceitMoments.length + videos.length],
                ["uncreated", t.libraryTabUncreated, faceitMoments.filter((moment) => !moment.render_job_id).length],
                ["progress", t.libraryTabInProgress, faceitMoments.filter((moment) =>
                  ["queued", "processing"].includes(moment.render_status ?? "")
                ).length],
                ["created", t.libraryTabCreated, videos.length],
              ] as const).map(([tab, label, count]) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={libraryTab === tab}
                  className={libraryTab === tab ? "active" : ""}
                  key={tab}
                  onClick={() => setLibraryTab(tab)}
                >
                  {label} ({count})
                </button>
              ))}
            </div>
            <div className="library-filters">
              <label>
                {t.librarySearch}
                <input
                  type="search"
                  value={librarySearch}
                  onChange={(event) => setLibrarySearch(event.target.value)}
                  placeholder={t.librarySearch}
                />
              </label>
              <label>
                {t.clipsEventFilter}
                <select value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}>
                  <option value="all">{t.clipsFilterAny}</option>
                  {Object.entries(momentTitleKey).map(([eventType, key]) => (
                    <option key={eventType} value={eventType}>{t[key]}</option>
                  ))}
                </select>
              </label>
              <label>
                {t.clipsSourceFilter}
                <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
                  <option value="all">{t.clipsFilterAny}</option>
                  <option value="steam">{t.clipsSourceSteam}</option>
                  <option value="faceit">{t.clipsSourceFaceit}</option>
                </select>
              </label>
              <label>
                {t.clipsMatchFilter}
                <select value={matchFilter} onChange={(event) => setMatchFilter(event.target.value)}>
                  <option value="all">{t.clipsFilterAny}</option>
                  {[...new Set(videos.map((video) => video.provider_match_id))].map((id) => (
                    <option key={id} value={id}>{id}</option>
                  ))}
                </select>
              </label>
              <label>
                {t.clipsDateFilter}
                <select
                  value={dateFilter}
                  onChange={(event) => {
                    setDateFilter(event.target.value);
                    setDateReference(Date.now());
                  }}
                >
                  <option value="all">{t.clipsFilterAny}</option>
                  <option value="7d">{t.clipsDate7d}</option>
                  <option value="30d">{t.clipsDate30d}</option>
                </select>
              </label>
              <label>
                {t.clipsSortFilter}
                <select
                  value={activeFilter === "best" ? "score" : sortFilter}
                  onChange={(event) => setSortFilter(event.target.value as "score" | "recent")}
                >
                  <option value="score">{t.clipsSortScore}</option>
                  <option value="recent">{t.clipsSortRecent}</option>
                </select>
              </label>
            </div>
            {(() => {
              const cutoff = dateFilter === "all"
                ? null
                : dateReference - (dateFilter === "7d" ? 7 : 30) * 24 * 60 * 60 * 1000;
              const visible = videos
                .filter((video) =>
                  (libraryTab !== "uncreated" && libraryTab !== "progress") &&
                  (sourceFilter === "all" || video.source_provider === sourceFilter) &&
                  (eventFilter === "all" || video.moment_type === eventFilter) &&
                  (matchFilter === "all" || video.provider_match_id === matchFilter) &&
                  (cutoff === null || new Date(video.created_at).getTime() >= cutoff) &&
                  (!librarySearch ||
                    `${video.provider_match_id} ${video.map_name ?? ""} ${video.moment_type} ${video.player_name ?? ""}`
                      .toLocaleLowerCase()
                      .includes(librarySearch.toLocaleLowerCase())) &&
                  (activeFilter === "all" ||
                    activeFilter === "best" ||
                    (activeFilter === "clutches" && video.moment_type.startsWith("clutch_")) ||
                    (activeFilter === "aces" && video.moment_type === "ace")),
                )
                .sort((left, right) => {
                  if (activeFilter === "best" || sortFilter === "score") {
                    return (right.score ?? -1) - (left.score ?? -1);
                  }
                  return new Date(right.created_at).getTime() -
                    new Date(left.created_at).getTime();
                });
              return visible.length > 0 ? (
                <div className="highlight-grid library-video-grid">
                  {visible.map((video) => (
                    <article className="highlight-card library-video-card" key={video.video_id}>
                      {video.thumbnail_url ? (
                        <img
                          className="highlight-thumbnail"
                          src={video.thumbnail_url}
                          alt={`${video.weapon ? `${video.weapon} · ` : ""}${t[momentTitleKey[video.moment_type]]}`}
                        />
                      ) : (
                        <MapArtwork
                          mapName={video.map_name}
                          source={sourceLabel(video.source_provider)}
                          labels={{
                            kicker: t.mapArtworkKicker,
                            unavailable: t.matchMapUnknown,
                            win: t.matchWon,
                            loss: t.matchLost,
                            unknownResult: t.matchResultUnknown,
                          }}
                        />
                      )}
                      <video controls preload="metadata">
                        <source src={video.stream_url} type="video/mp4" />
                      </video>
                      <div className="clip-info">
                        <strong>
                          {video.weapon ? `${video.weapon} · ` : ""}
                          {t[momentTitleKey[video.moment_type]]}
                        </strong>
                        <small>{t.detectedMomentSource}: {sourceLabel(video.source_provider)}</small>
                        <small>{t.detectedMomentMap}: {video.map_name ?? t.matchMapUnknown}</small>
                        <small>{t.matchId}: {video.provider_match_id}</small>
                        <small>{t.detectedMomentRound}: {video.round_number}</small>
                        <small>
                          {video.kill_count} {t.detectedMomentKills.toLocaleLowerCase()}
                          {" · "}{video.headshot_count} {t.detectedMomentHeadshots.toLocaleLowerCase()}
                        </small>
                        <small>{t.highlightScore}: {video.score ?? "—"}</small>
                        <small>{t.videoDuration}: {formatVideoDuration(video.duration_ms)}</small>
                        <a
                          className="video-download-link"
                          href={`${video.stream_url}?download=1`}
                        >
                          {t.downloadVideo}
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="muted">{t.highlightLibraryEmpty}</p>
              );
            })()}
          </>
        ) : null}
      </section>
    </div>
  );
}

export default ClipsPage;
