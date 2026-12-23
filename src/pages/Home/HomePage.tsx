import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Crosshair,
  Gamepad2,
  RefreshCw,
  Swords,
  Target,
} from "lucide-react";
import SteamLoginPanel from "../../components/auth/SteamLoginPanel";
import ActivityChart from "../../components/dashboard/ActivityChart";
import LeagueSummary from "../../components/dashboard/LeagueSummary";
import StatCard from "../../components/dashboard/StatCard";
import SteamStatisticsSection from "../../components/dashboard/SteamStatisticsSection";
import Footer from "../../components/layout/Footer";
import MapArtwork from "../../components/maps/MapArtwork";
import type { AuthAccount, AuthSessionResponse } from "../../auth/api";
import type { Translations } from "../../i18n/types";
import {
  getFaceitDemoMoments,
  type DashboardStatistics,
  type FaceitDemoMoment,
  type SteamCs2Statistics,
} from "../../statistics/api";
import { momentTitleKey } from "../../statistics/momentLabels";
import { formatMatchScore, getMatchKd } from "../Matches/matchUtils";
import type { NavigationId } from "../../types/navigation";

type HomePageProps = {
  t: Translations;
  onNavigate: (id: NavigationId) => void;
  onConnectSteam: () => void;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  authSession: AuthSessionResponse;
  faceitAccount: AuthAccount | null;
  authError: string | null;
  statisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  statisticsData: DashboardStatistics | null;
  statisticsError: string | null;
  onSyncStatistics: () => void;
  syncing: boolean;
  steamStatisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  steamStatisticsData: SteamCs2Statistics | null;
  steamStatisticsError: string | null;
  onRefreshSteamStatistics: () => void;
};

function formatMomentTime(timestampMs: number | null): string {
  if (timestampMs === null) return "—";
  const totalSeconds = Math.floor(timestampMs / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function HomePage({
  t,
  onNavigate,
  onConnectSteam,
  authStatus,
  authSession,
  faceitAccount,
  authError,
  statisticsStatus,
  statisticsData,
  statisticsError,
  onSyncStatistics,
  syncing,
  steamStatisticsStatus,
  steamStatisticsData,
  steamStatisticsError,
  onRefreshSteamStatistics,
}: HomePageProps) {
  const faceit = statisticsData?.faceit ?? null;
  const matches = statisticsData?.matches ?? [];
  const accountName = authSession.authenticated
    ? authSession.user.accounts.find(
        (account) =>
          account.provider === "steam" && account.display_name?.trim(),
      )?.display_name ??
      authSession.user.accounts.find(
        (account) =>
          account.provider === "faceit" && account.display_name?.trim(),
      )?.display_name
    : null;
  const momentAccountId = authStatus === "authenticated"
      ? authSession.authenticated
        ? authSession.user.accounts.find(
            (account) => account.provider === "steam",
          )?.provider_user_id ?? faceitAccount?.provider_user_id ?? null
        : null
      : null;
  const [momentResult, setMomentResult] = useState<{
      accountId: string;
      status: "ready" | "error";
      moments: FaceitDemoMoment[];
  } | null>(null);
  const momentStatus = !momentAccountId
      ? "idle"
      : momentResult?.accountId === momentAccountId
        ? momentResult.status
        : "loading";
  const moments = useMemo(
      () => momentResult?.accountId === momentAccountId
        ? momentResult.moments
        : [],
      [momentResult, momentAccountId],
  );

  useEffect(() => {
      if (!momentAccountId) return;

    let active = true;
    void getFaceitDemoMoments().then((result) => {
      if (!active) return;
        setMomentResult({
          accountId: momentAccountId,
          status: "ready",
          moments: result.moments,
        });
    }).catch(() => {
        if (active) {
          setMomentResult({
            accountId: momentAccountId,
            status: "error",
            moments: [],
          });
        }
    });
    return () => {
      active = false;
    };
  }, [momentAccountId]);

  const bestMoments = useMemo(
    () => [...moments]
      .sort((left, right) => (right.score ?? -1) - (left.score ?? -1))
      .slice(0, 3),
    [moments],
  );
  const stats = [
    {
      label: t.matches,
      value: faceit ? String(faceit.matches) : "—",
      detail: faceit ? t.dashboardPeriod : t.noStatistics,
      icon: Swords,
    },
    {
      label: t.winrate,
      value: faceit?.win_rate === null || faceit?.win_rate === undefined
        ? "—"
        : `${faceit.win_rate}%`,
      detail: faceit ? `${faceit.wins} W · ${faceit.losses} L` : t.noStatistics,
      icon: Target,
    },
    {
      label: t.kd,
      value: faceit?.kd_ratio?.toFixed(2) ?? "—",
      detail: faceit ? t.dashboardPeriod : t.noStatistics,
      icon: Crosshair,
    },
    {
      label: t.headshotPercentage,
      value: faceit?.headshot_percentage === null ||
          faceit?.headshot_percentage === undefined
        ? "—"
        : `${faceit.headshot_percentage.toFixed(1)}%`,
      detail: faceit ? t.dashboardPeriod : t.noStatistics,
      icon: Target,
    },
  ];

  return (
    <div className="dashboard-page">
      <header className="dashboard-hero">
        <div>
          <div className="eyebrow">{t.dashboardOverview}</div>
          <h1>{t.welcome}{accountName ? `, ${accountName}` : ""}</h1>
          <p>{t.subtitle}</p>
        </div>
        {faceitAccount ? (
          <button
            type="button"
            className="button button-secondary dashboard-sync"
            onClick={onSyncStatistics}
            disabled={syncing || statisticsStatus === "loading"}
          >
            <RefreshCw size={15} className={syncing ? "spin" : ""} />
            {syncing ? t.dashboardSyncing : t.dashboardSync}
          </button>
        ) : null}
      </header>

      {authStatus === "error" && authError ? (
        <div className="inline-alert" role="alert">{t.authError}: {authError}</div>
      ) : null}
      {statisticsStatus === "error" ? (
        <div className="inline-alert" role="alert">
          {t.statisticsError}: {statisticsError ?? t.statisticsError}
        </div>
      ) : null}

      <section className="provider-grid" aria-label={t.manageConnections}>
        <div className="provider-card steam-provider-card">
          {authStatus === "connecting" ? (
            <div className="provider-loading" role="status">
              <Gamepad2 size={20} />
              <span>{t.loadingStatistics}</span>
            </div>
          ) : authStatus === "error" ? (
            <div className="provider-loading provider-error">
              <Gamepad2 size={20} />
              <span>{t.authError}</span>
            </div>
          ) : (
            <SteamLoginPanel
              t={t}
              authStatus={authStatus}
              authSession={authSession}
              onConnectSteam={onConnectSteam}
            />
          )}
        </div>

        <article className="provider-card faceit-provider-card">
          <div className="provider-card-heading">
            <span className="provider-icon faceit-icon"><Crosshair size={19} /></span>
            <div>
              <span className="provider-kicker">FACEIT / DATA</span>
              <h2>FACEIT</h2>
            </div>
            <span className={`connection-pill ${faceitAccount ? "connected" : ""}`}>
              <span />
              {faceitAccount ? t.accountConnected : t.accountNotConnected}
            </span>
          </div>
          {authStatus === "connecting" ? (
            <p className="provider-description">{t.loadingStatistics}</p>
          ) : faceitAccount ? (
            <>
              <div className="provider-identity">
                <strong>
                  {faceitAccount.display_name ?? faceitAccount.provider_user_id}
                </strong>
                <span>{faceitAccount.provider_user_id}</span>
              </div>
              <div className="provider-metrics">
                <div>
                  <span>{t.faceitLevel}</span>
                  <strong>{faceit?.level ?? "—"}</strong>
                </div>
                <div>
                  <span>{t.elo}</span>
                  <strong>{faceit?.elo?.toLocaleString() ?? "—"}</strong>
                </div>
              </div>
              <button
                type="button"
                className="provider-manage-link"
                onClick={() => onNavigate("profile")}
              >
                {t.manageConnections}<ArrowRight size={14} />
              </button>
            </>
          ) : (
            <>
              <p className="provider-description">{t.faceitLinkRequiredDescription}</p>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => onNavigate("profile")}
              >
                {t.manageConnections}<ArrowRight size={14} />
              </button>
            </>
          )}
        </article>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">{t.dashboardPeriod}</div>
            <h2>{t.activity}</h2>
          </div>
          {statisticsStatus === "loading" ? (
            <span className="section-status">{t.loadingStatistics}</span>
          ) : null}
        </div>
        <div className="stats-grid">
          {stats.map((stat) => (
            <StatCard key={stat.label} {...stat} />
          ))}
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">FACEIT / CS2</div>
            <h2>{t.recentMatchesSection}</h2>
          </div>
          <button
            type="button"
            className="text-button section-link"
            onClick={() => onNavigate("matches")}
          >
            {t.viewAll}<ArrowRight size={14} />
          </button>
        </div>
        {matches.length > 0 ? (
          <div className="recent-match-grid">
            {matches.slice(0, 3).map((match) => (
              <article className="recent-match-card" key={match.provider_match_id}>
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
                <div className="recent-match-info">
                  <strong>{match.map ?? t.matchMapUnknown}</strong>
                  <span>
                    {match.kills ?? "—"} / {match.deaths ?? "—"} / {match.assists ?? "—"}
                    {" · "}K/D {getMatchKd(match)?.toFixed(2) ?? "—"}
                  </span>
                  <small>
                    {match.finished_at
                      ? new Date(match.finished_at).toLocaleDateString()
                      : t.matchDateUnknown}
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="dashboard-empty">
            <Swords size={20} />
            <p>{t.recentMatchesEmpty}</p>
          </div>
        )}
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <div className="eyebrow">CS2 DEMO EVENTS</div>
            <h2>{t.bestMomentsSection}</h2>
            <p className="section-subtitle">{t.bestMomentsSubtitle}</p>
          </div>
          <button
            type="button"
            className="text-button section-link"
            onClick={() => onNavigate("clips")}
          >
            {t.viewAll}<ArrowRight size={14} />
          </button>
        </div>
        {momentStatus === "loading" ? (
          <div className="dashboard-empty" role="status">
            {t.bestMomentsLoading}
          </div>
        ) : momentStatus === "error" ? (
          <div className="inline-alert" role="alert">{t.bestMomentsError}</div>
        ) : bestMoments.length > 0 ? (
          <div className="best-moments-grid">
            {bestMoments.map((moment) => (
              <article className="best-moment-card" key={moment.moment_id}>
                <div className="best-moment-icon"><Crosshair size={18} /></div>
                <div className="best-moment-copy">
                  <strong>
                    {moment.weapon ? `${moment.weapon} · ` : ""}
                    {t[momentTitleKey[moment.moment_type]]}
                  </strong>
                  <span>
                    {moment.map_name ?? t.matchMapUnknown}
                    {" · "}{t.detectedMomentRound} {moment.round_number}
                  </span>
                  <small>
                    {moment.kill_count} {t.detectedMomentKills.toLocaleLowerCase()}
                    {" · "}{t.highlightScore}: {moment.score ?? "—"}
                    {" · "}{formatMomentTime(moment.timestamp_ms)}
                  </small>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="dashboard-empty">
            <Target size={20} />
            <p>
              {momentAccountId ? t.bestMomentsEmpty : t.detectedMomentsUnlinked}
            </p>
          </div>
        )}
      </section>

      <div className="dashboard-lower-grid">
        <ActivityChart t={t} matches={matches} />
        <LeagueSummary t={t} faceit={faceit} onNavigate={() => onNavigate("league")} />
      </div>

      <SteamStatisticsSection
        status={steamStatisticsStatus}
        data={steamStatisticsData}
        error={steamStatisticsError}
        onRefresh={onRefreshSteamStatistics}
        onConnectSteam={onConnectSteam}
      />
      <Footer />
    </div>
  );
}

export default HomePage;
