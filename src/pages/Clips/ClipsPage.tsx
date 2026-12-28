import { limitText, type LimitLanguage } from "../../../backend/src/highlights/limitText";
import { clipLimitText, clipUsage } from "../../clipLimit";
import { ClipSteps } from "../../ClipSteps";
import ClipsEmptyState from "../../components/clips/ClipsEmptyState";
import StorageNote from "../../components/clips/StorageNote";
import VideoCard from "../../components/clips/VideoCard";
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
  deleteHighlightVideo,
  setHighlightVideoKept,
  setHighlightVideoShared,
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
import { faceitEnabled } from "../../features";
import MomentCard from "../../components/moments/MomentCard";
import { useClipSettings } from "../../components/clipSettings/useClipSettings";
import { formatMapName } from "../../components/maps/mapName";
import type { Translations } from "../../i18n/types";
import { clipErrorText } from "../../statistics/clipErrors";
import { momentTitleKey } from "../../statistics/momentLabels";
import { formatMatchScore } from "../Matches/matchUtils";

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
  const [aiCaster, setAiCaster] = useState(false);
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
  const [librarySearch, setLibrarySearch] = useState("");
  const [creatingMomentId, setCreatingMomentId] = useState<string | null>(null);
  const { ask, settings } = useClipSettings(t.languageCode);
  const [createError, setCreateError] = useState<{
    momentId: string;
    code: string;
  } | null>(null);
  const language = t.languageCode.toLowerCase() as LimitLanguage;
  const limits = limitText[language];
  const storage = subscription?.storage ?? null;
  const clipUse = clipUsage(subscription);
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

  const refreshFaceitMoments = useCallback(async (
    requestedAccountId: string,
    isActive: () => boolean = () => true,
  ) => {
    const result = await getFaceitDemoMoments();
    if (!isActive()) return;
    setFaceitMoments(result.moments);
    setFaceitProcessing(result.processing);
    setAiCaster(result.aiCaster);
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
        setAiCaster(result.aiCaster);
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

  // A moment whose clip is ready is shown once, as the clip.
  const clippedMoments = new Set(videos.map((video) => video.moment_id));
  const openMoments = faceitMoments.filter((moment) =>
    moment.render_status !== "completed" || !clippedMoments.has(moment.moment_id)
  );

  // A handful of clips is seen at a glance; filters would only push them down.
  const filtering = faceitEnabled || videos.length > 3;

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
    if (!authenticated || !faceitEnabled) return;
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

  const createClip = async (moment: FaceitDemoMoment) => {
    const momentId = moment.moment_id;
    const choice = await ask({
      map: formatMapName(moment.map_name, t.matchMapUnknown),
      round: moment.round_number,
      kills: moment.kill_count,
      hasVoices: moment.has_voices === true,
    });
    if (!choice) return;
    setCreatingMomentId(momentId);
    setCreateError(null);
    try {
      await createHighlightClip(momentId, choice);
      // The clip already counts towards this month.
      void getSubscriptionOverview().then(setSubscription).catch(() => undefined);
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

  const deleteVideo = async (videoId: string) => {
    await deleteHighlightVideo(videoId);
    setVideos((current) => current.filter((item) => item.video_id !== videoId));
    // The moment is free again and the storage has shrunk.
    void getSubscriptionOverview().then(setSubscription).catch(() => undefined);
    if (momentAccountId) void refreshFaceitMoments(momentAccountId).catch(() => undefined);
  };

  const keepVideo = async (videoId: string, keep: boolean) => {
    await setHighlightVideoKept(videoId, keep);
    setVideos((current) => current.map((item) =>
      item.video_id === videoId ? { ...item, is_kept: keep } : item));
    // Another clip may be the first to go now.
    void getSubscriptionOverview().then(setSubscription).catch(() => undefined);
  };

  const shareVideo = async (videoId: string, open: boolean) => {
    const path = await setHighlightVideoShared(videoId, open);
    setVideos((current) => current.map((item) =>
      item.video_id === videoId ? { ...item, share_path: path } : item
    ));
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
      {settings}
      <header className="dash-head">
        <h1>{t.clips}</h1>
        <p>{t.clipsSubtitle}</p>
      </header>

      {faceitEnabled ? (
        <ClipsToolbar
          filters={filters}
          activeFilter={activeFilter}
          onFilterChange={onFilterChange}
          t={t}
        />
      ) : null}
      {!faceitEnabled ? null : statisticsStatus === "loading" ? (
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

      <section className="match-detail detected-moments" aria-live="polite">
        <div className="match-detail-heading">
          <div>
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
              {faceitProcessing.filter((item) =>
                // Recording a clip queues an analysed match again: its card shows that.
                item.status !== "completed" && item.parsed_at === null
              ).map((item) => {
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
                    <span>{formatMapName(item.map_name, t.matchMapUnknown)}</span>
                    <span>{item.progress}%</span>
                    <strong>{statusLabel[item.status]}</strong>
                  </div>
                );
              })}
            </div>
            {faceitMoments.length === 0 && faceitProcessing.length > 0 &&
            faceitProcessing.every((item) => item.parsed_at !== null) ? (
              <p className="muted">{t.detectedMomentsEmpty}</p>
            ) : null}
            {faceitMoments.length > 0 && openMoments.length === 0 ? (
              <p className="muted">{t.allMomentsClipped}</p>
            ) : null}
            <div className="moment-grid">
              {openMoments.map((moment) => (
                (() => {
                  const renderJobId = moment.render_job_id;
                  const failed = moment.render_status === "failed" ||
                    moment.render_status === "blocked";
                  const expired = moment.demo_available === false &&
                    (!renderJobId || failed);
                  return (
                <MomentCard
                  key={moment.moment_id}
                  t={t}
                  moment={moment}
                  aiCaster={aiCaster}
                >
                  {moment.clip_progress ? (
                    <ClipSteps progress={moment.clip_progress} language={t.languageCode} />
                  ) : null}
                  {moment.render_status === "completed" ? (
                    <p className="clip-ready">{t.clipReady}</p>
                  ) : null}
                  {createError?.momentId === moment.moment_id ? (
                    <p className="demo-acquisition-error" role="alert">
                      {clipErrorText(new Error(createError.code), t)}
                    </p>
                  ) : null}
                  {expired ? <p className="muted">{t.clipDemoExpired}</p> : null}
                  {renderJobId && failed && !expired ? (
                    <button
                      type="button"
                      className="moment-main"
                      disabled={retryingRenderId === renderJobId}
                      onClick={() => void retryRender(renderJobId)}
                    >
                      {retryingRenderId === renderJobId
                        ? t.retryingVideo
                        : t.retryVideo}
                    </button>
                  ) : null}
                  {!renderJobId && !expired ? (
                    <button
                      type="button"
                      className="moment-main"
                      disabled={creatingMomentId === moment.moment_id}
                      onClick={() => void createClip(moment)}
                    >
                      {creatingMomentId === moment.moment_id ? t.creatingClip : t.createClip}
                    </button>
                  ) : null}
                </MomentCard>
                  );
                })()
              ))}
            </div>
          </>
        ) : null}
      </section>

      {selectedMatch ? (
        <section className="match-detail" aria-live="polite">
          <div className="match-detail-heading">
            <div>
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
              {t.close}
            </button>
          </div>
          {detailStatus === "loading" ? (
            <p className="muted">{t.matchesDetailsLoading}</p>
          ) : detailStatus === "error" ? (
            <p className="match-detail-error">{detailError}</p>
          ) : detailStatus === "empty" ? (
            <p className="muted">{t.matchesDetailsError}</p>
          ) : detail ? (
            <div className="match-detail-grid">
              <div><span>{t.matchKills}</span><strong>{detail.kills ?? "—"}</strong></div>
              <div><span>{t.matchDeaths}</span><strong>{detail.deaths ?? "—"}</strong></div>
              <div><span>{t.matchAssists}</span><strong>{detail.assists ?? "—"}</strong></div>
              <div><span>{t.detectedMomentHeadshots}</span><strong>{detail.headshots ?? "—"}</strong></div>
              <div><span>K/D</span><strong>{detail.kdRatio?.toFixed(2) ?? "—"}</strong></div>
              <div><span>{t.headshotPercentage}</span><strong>{detail.headshotPercentage?.toFixed(2) ?? "—"}%</strong></div>
              <div><span>{t.matchResult}</span><strong>{detail.won === true ? t.matchWon : detail.won === false ? t.matchLost : "—"}</strong></div>
              <div><span>{t.detectedMomentMap}</span><strong>{detail.map ?? "—"}</strong></div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="match-detail highlight-library" aria-live="polite">
        <div className="match-detail-heading">
          <div>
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
            {storage && subscription && videos.length > 0 ? (
              <StorageNote
                language={language}
                graceUntil={storage.grace_until}
                full={storage.full}
                allKept={storage.next_video_id === null}
                limitBytes={subscription.usage.max_storage_bytes}
              />
            ) : null}
            {filtering ? (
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
                {faceitEnabled ? (
                  <label>
                    {t.clipsSourceFilter}
                    <select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
                      <option value="all">{t.clipsFilterAny}</option>
                      <option value="steam">{t.clipsSourceSteam}</option>
                      <option value="faceit">{t.clipsSourceFaceit}</option>
                    </select>
                  </label>
                ) : null}
                <label>
                  {t.clipsMatchFilter}
                  <select value={matchFilter} onChange={(event) => setMatchFilter(event.target.value)}>
                    <option value="all">{t.clipsFilterAny}</option>
                    {[...new Set(videos.map((video) => video.provider_match_id))].map((id) => (
                      <option key={id} value={id}>
                        {(() => {
                          const video = videos.find((item) => item.provider_match_id === id);
                          const map = formatMapName(video?.map_name ?? null, t.matchMapUnknown);
                          return `${map}, ${id.slice(-5)}`;
                        })()}
                      </option>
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
            ) : null}
            {(() => {
              const cutoff = dateFilter === "all"
                ? null
                : dateReference - (dateFilter === "7d" ? 7 : 30) * 24 * 60 * 60 * 1000;
              const visible = videos
                .filter((video) => !filtering || (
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
                    (activeFilter === "aces" && video.moment_type === "ace"))
                ))
                .sort((left, right) => {
                  if (activeFilter === "best" || sortFilter === "score") {
                    return (right.score ?? -1) - (left.score ?? -1);
                  }
                  return new Date(right.created_at).getTime() -
                    new Date(left.created_at).getTime();
                });
              return visible.length > 0 ? (
                <div className="clip-grid">
                  {visible.map((video) => (
                    <VideoCard
                      key={video.video_id}
                      t={t}
                      video={video}
                      onDelete={() => deleteVideo(video.video_id)}
                      onShare={(open) => shareVideo(video.video_id, open)}
                      onKeep={storage ? (keep) => keepVideo(video.video_id, keep) : undefined}
                      goesFirst={storage?.full && storage.next_video_id === video.video_id}
                    />
                  ))}
                </div>
              ) : (
                <div className="dash-empty">
                  {videos.length === 0 ? (
                    <img src="/nishoncha.svg" alt="" width={120} height={113} />
                  ) : null}
                  {videos.length > 0 ? t.clipsFilterNothing : t.highlightLibraryEmpty}
                </div>
              );
            })()}
          </>
        ) : null}
      </section>

      <section className="match-detail subscription-overview" aria-live="polite">
        <div className="match-detail-heading">
          <div>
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
                {limits.usage(clipUse.window_days)}: {clipUse.used}
                {" / "}
                {clipUse.limit === null ? "—" : clipLimitText(clipUse.limit)}
              </span>
              {clipUse.next_day ? <span>{limits.next(clipUse.next_day)}</span> : null}
              <span>
                {t.storageUsed}:{" "}
                {limits.size(subscription.usage.stored_video_bytes)}
                {" / "}
                {subscription.usage.max_storage_bytes === null
                  ? "—"
                  : limits.size(subscription.usage.max_storage_bytes)}
              </span>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}

export default ClipsPage;
