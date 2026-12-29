
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CircleQuestionMark,
  Clapperboard,
  LayoutDashboard,
  Swords,
  TrendingUp,
  Trophy,
  UserRound,
  UsersRound,
} from "lucide-react";
import { growthText } from "../backend/src/statistics/growthText";
import { translations } from "./i18n";
import { getBackendHealth } from "./auth/api";
import { useAuth } from "./auth/useAuth";
import { useStatistics } from "./statistics/useStatistics";
import { useSteamStatistics } from "./statistics/useSteamStatistics";
import { useProblemCount } from "./admin/useProblemCount";
import AppShell from "./components/layout/AppShell";
import ClipsPage from "./pages/Clips/ClipsPage";
import { hashForSection, isDashboardHash, sectionFromHash } from "./dashboardRoute";
import { faceitEnabled } from "./features";
import HomePage from "./pages/Home/HomePage";
import SteamHomePage from "./pages/Home/SteamHomePage";
import MatchesPage from "./pages/Matches/MatchesPage";
import SteamLoginPanel from "./components/auth/SteamLoginPanel";
import SteamMatchesPage from "./pages/Matches/SteamMatchesPage";
import LeaguePage from "./pages/League/LeaguePage";
import SiteGrowth from "./pages/Growth/SiteGrowth";
import FriendsPage from "./pages/Friends/FriendsPage";
import { siteFriends } from "./pages/Friends/siteFriends";
import ProfilePage from "./pages/Profile/ProfilePage";
import HelpPage from "./pages/Help/HelpPage";
import LandingPage from "./pages/Landing/LandingPage";
import CodeGuidePage from "./pages/CodeGuide/CodeGuidePage";
import DemoGuidePage from "./pages/DemoGuide/DemoGuidePage";
import PrivacyPage from "./pages/Privacy/PrivacyPage";
import type { ClipFilter } from "./types/clips";
import type { Language } from "./types/language";
import type { NavigationId, NavigationItem } from "./types/navigation";
import {
  initialLandingLanguage,
  isCodeGuidePath,
  isDemoGuidePath,
  isPrivacyPath,
  languageFromPath,
  loadLanguage,
  saveLanguage,
} from "./i18n/language";
import "./App.css";

function subscribeToHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

const openSection = () => {
  const section = sectionFromHash(window.location.hash);
  // Friends took the league's place in the menu; old addresses still work.
  return section === "league" && !faceitEnabled ? "friends" : section;
};

function DashboardApp() {
  const [language, setLanguage] = useState<Language>(loadLanguage);
  // The address holds the open section, so refresh and Back keep working.
  const active = useSyncExternalStore(subscribeToHash, openSection);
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

  const siteName = auth.session.authenticated
    ? auth.session.user.accounts.find((account) => account.display_name)?.display_name ?? null
    : null;
  const siteAvatar = auth.session.authenticated
    ? auth.session.user.accounts.find((account) => account.provider === "steam")?.avatar_url ?? null
    : null;
  const isOwner = auth.session.authenticated && Boolean(auth.session.user.admin);
  const problemCount = useProblemCount(isOwner);

  const t = translations[language];
  const changeLanguage = (next: Language) => {
    saveLanguage(next);
    setLanguage(next);
  };

  // Opening the first page from the first page loads it again, so the logo
  // always answers a click.
  const [homeRound, setHomeRound] = useState(0);
  const navigate = (next: NavigationId) => {
    if (next === "home" && active === "home") setHomeRound((round) => round + 1);
    window.location.hash = hashForSection(next);
    // A smooth scroll stops halfway when the page changes under it.
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  useEffect(() => {
    document.documentElement.lang = language.toLowerCase();
  }, [language]);

  const sectionTitle = t[active];
  useEffect(() => {
    const before = document.title;
    document.title = `${sectionTitle} | Nishon`;
    return () => { document.title = before; };
  }, [sectionTitle]);

  // Until the server answers, nobody is told to sign in again.
  const signingIn = !auth.session.authenticated && auth.status === "connecting";
  const signInFailed = !auth.session.authenticated && auth.status === "error";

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
    { id: "growth", icon: TrendingUp, label: t.growth },
    faceitEnabled
      ? { id: "league", icon: Trophy, label: t.league }
      : { id: "friends", icon: UsersRound, label: t.friends },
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
      help={{ id: "help", icon: CircleQuestionMark, label: t.help }}
      active={active}
      language={language}
      session={auth.session}
      visitor={!auth.session.authenticated && !signingIn && !signInFailed}
      authFailed={auth.error !== null}
      isOwner={isOwner}
      problemCount={problemCount}
      apiHealth={apiHealth}
      t={t}
      onNavigate={navigate}
      onLanguageChange={changeLanguage}
      onLogout={() => void auth.logout()}
    >
      {signingIn ? (
        <p className="dash-empty" role="status">{t.pageLoading}</p>
      ) : signInFailed ? (
        <div className="dash-empty" role="alert">
          <p>{t.serverUnavailable}</p>
          <button type="button" className="moment-main" onClick={() => window.location.reload()}>
            {t.tryAgain}
          </button>
        </div>
      ) : !faceitEnabled && active === "home" ? (
        <SteamHomePage
          key={homeRound}
          t={t}
          onNavigate={navigate}
          onConnectSteam={auth.connectSteam}
          authStatus={auth.status}
          authSession={auth.session}
          steamStatisticsStatus={steamStatistics.status}
          steamStatisticsData={steamStatistics.data}
          onRefreshSteamStatistics={steamStatistics.refresh}
        />
      ) : !faceitEnabled && auth.status === "disconnected" &&
        (active === "matches" || active === "clips" || active === "growth" || active === "friends") ? (
        <div className="dash">
          <header className="dash-head">
            <h1>{t[active]}</h1>
            <p>
              {active === "matches"
                ? t.matchesSteamSubtitle
                : active === "clips"
                  ? t.clipsSubtitle
                  : active === "growth" ? growthText[t.languageCode].subtitle : t.friendsText}
            </p>
          </header>
          <SteamLoginPanel t={t} authStatus={auth.status} onConnectSteam={auth.connectSteam} />
        </div>
      ) : !faceitEnabled && active === "matches" ? (
        <SteamMatchesPage
          t={t}
          authenticated={auth.status === "authenticated"}
          onNavigate={navigate}
        />
      ) : active === "growth" ? (
        auth.status === "authenticated" ? <SiteGrowth language={t.languageCode} /> : null
      ) : active === "friends" ? (
        auth.status === "authenticated" ? (
          <FriendsPage
            language={t.languageCode}
            api={siteFriends}
            mascot="/nishoncha.svg"
            yourName={siteName}
            yourAvatar={siteAvatar}
          />
        ) : null
      ) : active === "help" ? (
        <HelpPage language={language} />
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
          problemCount={problemCount}
          onConnectSteam={auth.connectSteam}
          onLogout={auth.logout}
          onDeleted={auth.forget}
          onRefresh={auth.refresh}
        />
      ) : (
        <HomePage
          t={t}
          onNavigate={navigate}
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
          onRefreshSteamStatistics={steamStatistics.refresh}
        />
      )}
    </AppShell>
  );
}

function dashboardOpen(): boolean {
  return isDashboardHash(window.location.hash);
}

function App() {
  const [view, setView] = useState<"landing" | "dashboard">(() =>
    dashboardOpen() ? "dashboard" : "landing"
  );

  useEffect(() => {
    // A language address is a choice; "/" alone must not undo an earlier one.
    // Inside the dashboard the language menu decides, not the address.
    const chosen = languageFromPath(window.location.pathname);
    if (chosen && !dashboardOpen()) saveLanguage(chosen);

    const handleHashChange = () => {
      const next = dashboardOpen() ? "dashboard" : "landing";
      setView((current) => {
        if (current !== next && next === "dashboard") window.scrollTo({ top: 0, behavior: "instant" });
        return next;
      });
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  if (view === "landing") {
    if (isPrivacyPath(window.location.pathname)) {
      return <PrivacyPage language={initialLandingLanguage()} />;
    }
    if (isCodeGuidePath(window.location.pathname)) {
      return <CodeGuidePage language={initialLandingLanguage()} />;
    }
    if (isDemoGuidePath(window.location.pathname)) {
      return <DemoGuidePage language={initialLandingLanguage()} />;
    }
    return <LandingPage language={initialLandingLanguage()} />;
  }
  return <DashboardApp />;
}

export default App;
