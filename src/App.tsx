
import { useEffect, useState } from "react";
import {
  Clapperboard,
  LayoutDashboard,
  Swords,
  Trophy,
  UserRound,
} from "lucide-react";
import { translations } from "./i18n";
import { getBackendHealth } from "./auth/api";
import { useAuth } from "./auth/useAuth";
import { useStatistics } from "./statistics/useStatistics";
import { useSteamStatistics } from "./statistics/useSteamStatistics";
import AppShell from "./components/layout/AppShell";
import ClipsPage from "./pages/Clips/ClipsPage";
import HomePage from "./pages/Home/HomePage";
import MatchesPage from "./pages/Matches/MatchesPage";
import LeaguePage from "./pages/League/LeaguePage";
import ProfilePage from "./pages/Profile/ProfilePage";
import LandingPage from "./pages/Landing/LandingPage";
import type { ClipFilter } from "./types/clips";
import type { Language } from "./types/language";
import type { NavigationId, NavigationItem } from "./types/navigation";
import "./App.css";

function DashboardApp() {
  const [language, setLanguage] = useState<Language>("UZ");
  const [active, setActive] = useState<NavigationId>("home");
  const [apiHealth, setApiHealth] = useState<
    "checking" | "online" | "unavailable"
  >("checking");
  const auth = useAuth();
  const statistics = useStatistics(
    auth.status === "authenticated",
  );
  const steamStatistics = useSteamStatistics(
    auth.status === "authenticated",
  );

  const t = translations[language];
  const faceitId = auth.session.authenticated
    ? auth.session.user.accounts.find(
        (account) =>
          account.provider === "faceit" &&
          account.linkage_status === "verified",
      )?.provider_user_id ?? null
    : null;
  const faceitAccount = auth.session.authenticated
    ? auth.session.user.accounts.find(
        (account) =>
          account.provider === "faceit" &&
          account.linkage_status === "verified",
      ) ?? null
    : null;

  const steamId = auth.session.authenticated
    ? auth.session.user.accounts.find(
        (account) => account.provider === "steam",
      )?.provider_user_id ?? null
    : null;

  const menu: NavigationItem[] = [
    { id: "home", icon: LayoutDashboard, label: t.home },
    { id: "matches", icon: Swords, label: t.matches },
    { id: "clips", icon: Clapperboard, label: t.clips },
    { id: "league", icon: Trophy, label: t.league },
    { id: "profile", icon: UserRound, label: t.profile },
  ];
  const [activeFilter, setActiveFilter] = useState<ClipFilter>("all");

  const filters: ClipFilter[] = ["all", "best", "clutches", "aces"];

  useEffect(() => {
    let activeRequest = true;
    const checkApi = async () => {
      try {
        await getBackendHealth();
        if (activeRequest) setApiHealth("online");
      } catch {
        if (activeRequest) setApiHealth("unavailable");
      }
    };

    void checkApi();
    const interval = window.setInterval(() => void checkApi(), 30_000);
    return () => {
      activeRequest = false;
      window.clearInterval(interval);
    };
  }, []);

  return (
    <AppShell
      menu={menu}
      active={active}
      language={language}
      session={auth.session}
      apiHealth={apiHealth}
      t={t}
      onNavigate={setActive}
      onLanguageChange={setLanguage}
    >
      {active === "home" ? (
        <HomePage
          t={t}
          onNavigate={setActive}
          onConnectSteam={auth.connectSteam}
          authStatus={auth.status}
          authSession={auth.session}
          faceitAccount={faceitAccount}
          authError={auth.error}
          statisticsStatus={statistics.status}
          statisticsData={statistics.data}
          statisticsError={statistics.error}
          onSyncStatistics={statistics.sync}
          syncing={statistics.syncing}
          steamStatisticsStatus={steamStatistics.status}
          steamStatisticsData={steamStatistics.data}
          steamStatisticsError={steamStatistics.error}
          onRefreshSteamStatistics={steamStatistics.refresh}
        />
      ) : active === "matches" ? (
        <MatchesPage
          t={t}
          matches={statistics.data?.matches ?? []}
          statisticsStatus={statistics.status}
          authenticated={auth.status === "authenticated"}
          faceitId={faceitId}
        />
      ) : active === "clips" ? (
        <ClipsPage
          filters={filters}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          statisticsStatus={statistics.status}
          matches={statistics.data?.matches ?? []}
          faceitId={faceitId}
          steamId={steamId}
          authenticated={auth.status === "authenticated"}
          t={t}
        />
      ) : active === "league" ? (
        <LeaguePage title={t.league} t={t} statistics={statistics.data} />
      ) : active === "profile" ? (
        <ProfilePage
          title={t.profile}
          t={t}
          authStatus={auth.status}
          session={auth.session}
          authError={auth.error}
          onConnectSteam={auth.connectSteam}
          onLogout={auth.logout}
          onRefresh={auth.refresh}
          statistics={statistics.data}
        />
      ) : (
        <HomePage
          t={t}
          onNavigate={setActive}
          onConnectSteam={auth.connectSteam}
          authStatus={auth.status}
          authSession={auth.session}
          faceitAccount={faceitAccount}
          authError={auth.error}
          statisticsStatus={statistics.status}
          statisticsData={statistics.data}
          statisticsError={statistics.error}
          onSyncStatistics={statistics.sync}
          syncing={statistics.syncing}
          steamStatisticsStatus={steamStatistics.status}
          steamStatisticsData={steamStatistics.data}
          steamStatisticsError={steamStatistics.error}
          onRefreshSteamStatistics={steamStatistics.refresh}
        />
      )}
    </AppShell>
  );
}

function App() {
  const [view, setView] = useState<"landing" | "dashboard">(
    window.location.hash === "#dashboard"
      ? "dashboard"
      : "landing",
  );

  useEffect(() => {
    const handleHashChange = () => {
      setView(
        window.location.hash === "#dashboard"
          ? "dashboard"
          : "landing",
      );
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  });

  if (view === "landing") return <LandingPage />;
  return <DashboardApp />;
}

export default App;
