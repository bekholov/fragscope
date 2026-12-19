
import { useEffect, useState } from "react";
import { translations } from "./i18n";
import { useAuth } from "./auth/useAuth";
import { useStatistics } from "./statistics/useStatistics";
import AppShell from "./components/layout/AppShell";
import ClipsPage from "./pages/Clips/ClipsPage";
import HomePage from "./pages/Home/HomePage";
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
  const auth = useAuth();
  const statistics = useStatistics(
    auth.status === "authenticated",
  );

  const t = translations[language];

  const menu: NavigationItem[] = [
    { id: "home", icon: "⌂", label: t.home },
    { id: "clips", icon: "▶", label: t.clips },
    { id: "league", icon: "♛", label: t.league },
    { id: "profile", icon: "◉", label: t.profile },
  ];
  const [activeFilter, setActiveFilter] = useState<ClipFilter>("All clips");
  
  const filters: ClipFilter[] = ["All clips", "Best kills", "Clutches", "Aces"];

  return (
    <AppShell
      menu={menu}
      active={active}
      language={language}
      onNavigate={setActive}
      onLanguageChange={setLanguage}
    >
          {active === "home" ? (
            <HomePage
              t={t}
              onNavigate={setActive}
              onConnectSteam={auth.connectSteam}
              authStatus={auth.status}
              authError={auth.error}
              statisticsStatus={statistics.status}
              statisticsData={statistics.data}
              statisticsError={statistics.error}
              onSyncStatistics={statistics.sync}
            />
      ) : active === "clips" ? (
        <ClipsPage
          filters={filters}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          statisticsStatus={statistics.status}
          matches={statistics.data?.matches ?? []}
        />
      ) : active === "league" ? (
        <LeaguePage title={t.league} statistics={statistics.data} />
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
          authError={auth.error}
          statisticsStatus={statistics.status}
          statisticsData={statistics.data}
          statisticsError={statistics.error}
          onSyncStatistics={statistics.sync}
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
