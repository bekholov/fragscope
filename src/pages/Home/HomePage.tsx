import ActivityChart from "../../components/dashboard/ActivityChart";
import HighlightGrid from "../../components/dashboard/HighlightGrid";
import LeagueSummary from "../../components/dashboard/LeagueSummary";
import StatCard from "../../components/dashboard/StatCard";
import Footer from "../../components/layout/Footer";
import type { Translations } from "../../i18n/types";
import type { Highlight, StatCardProps } from "../../types/dashboard";
import type { NavigationId } from "../../types/navigation";
import type { DashboardStatistics } from "../../statistics/api";

type HomePageProps = {
  t: Translations;
  onNavigate: (id: NavigationId) => void;
  onConnectSteam: () => void;
  authStatus?: "connecting" | "authenticated" | "disconnected" | "error";
  authError?: string | null;
  statisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  statisticsData: DashboardStatistics | null;
  statisticsError: string | null;
  onSyncStatistics: () => void;
};

const highlights: Highlight[] = [
  {
    artClassName: "mirage",
    badge: "3K",
    title: "3 Kills in a row",
    details: "Mirage · Round 16 · 00:12",
  },
  {
    artClassName: "inferno",
    badge: "ACE",
    title: "Perfect Ace",
    details: "Inferno · Round 22 · 00:18",
  },
  {
    artClassName: "dust",
    badge: "CLUTCH",
    title: "1v3 Clutch",
    details: "Dust 2 · Round 9 · 00:15",
  },
];

function HomePage({
  t,
  onNavigate,
  onConnectSteam,
  authStatus,
  authError,
  statisticsStatus,
  statisticsData,
  statisticsError,
  onSyncStatistics,
}: HomePageProps) {
  const faceit = statisticsData?.faceit;
  const stats: StatCardProps[] = faceit ? [
    {
      label: t.elo,
      symbol: "♛",
      value: faceit.elo?.toLocaleString() ?? "—",
      change: faceit.level !== null ? `LEVEL ${faceit.level}` : "FACEIT",
      changeClassName: "positive",
    },
    {
      label: t.winrate,
      symbol: "◉",
      value: faceit.win_rate !== null ? `${faceit.win_rate}%` : "—",
      change: `${faceit.wins} W / ${faceit.losses} L`,
      changeClassName: "positive",
    },
    {
      label: t.kd,
      symbol: "⌖",
      value: faceit.kd_ratio?.toFixed(2) ?? "—",
      change: `${faceit.headshot_percentage?.toFixed(1) ?? "—"}% HS`,
      changeClassName: "positive",
    },
    {
      label: t.matches,
      symbol: "▤",
      value: String(faceit.matches),
      change: "LAST 30 DAYS",
      changeClassName: "muted",
    },
  ] : [
    {
      label: t.elo,
      symbol: "♛",
      value: "1,850",
      change: "↗ +125 this month",
      changeClassName: "positive",
    },
    {
      label: t.winrate,
      symbol: "◉",
      value: "56.4%",
      change: "↗ +4.2% this month",
      changeClassName: "positive",
    },
    {
      label: t.kd,
      symbol: "⌖",
      value: "1.24",
      change: "↗ +0.08 this month",
      changeClassName: "positive",
    },
    {
      label: t.matches,
      symbol: "▤",
      value: "128",
      change: "Last 30 days",
      changeClassName: "muted",
    },
  ];

  return (
    <>
      <div className="welcome">
        <div>
          <div className="eyebrow">PLAYER DASHBOARD / OVERVIEW</div>
          <h1>{t.welcome}</h1>
          <p>{t.subtitle}</p>
        </div>
        <button className="connect-button" onClick={onConnectSteam}>
          {authStatus === "connecting"
            ? t.connecting
            : authStatus === "authenticated"
              ? t.steamConnected
              : t.connect} ↗
        </button>
        {authStatus === "error" && authError ? (
          <small className="muted">{authError}</small>
        ) : null}
        {statisticsStatus === "loading" ? (
          <small className="muted">{t.loadingStatistics}</small>
        ) : statisticsStatus === "empty" ? (
          <button className="text-button" onClick={onSyncStatistics}>
            {t.noStatistics}
          </button>
        ) : statisticsStatus === "error" ? (
          <small className="muted">
            {t.statisticsError}: {statisticsError}
          </small>
        ) : statisticsStatus === "disconnected" ? (
          <small className="muted">{t.disconnectedAccount}</small>
        ) : (
          <button className="text-button" onClick={onSyncStatistics}>
            ↻
          </button>
        )}
      </div>

      <div className="stats-grid">
        {stats.map((stat) => (
          <StatCard key={stat.label} {...stat} />
        ))}
      </div>

      <div className="section-heading">
        <div>
          <div className="eyebrow">YOUR BEST MOMENTS</div>
          <h2>{t.highlights}</h2>
        </div>
        <button className="text-button" onClick={() => onNavigate("clips")}>
          {t.viewAll} →
        </button>
      </div>

      <HighlightGrid highlights={highlights} />

      <div className="bottom-grid">
        <ActivityChart
          t={t}
          recentForm={statisticsData?.faceit?.recent_form}
        />
        <LeagueSummary t={t} />
      </div>

      <Footer />
    </>
  );
}

export default HomePage;
