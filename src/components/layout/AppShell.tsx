import type { ReactNode } from "react";
import type { Language } from "../../types/language";
import type { NavigationId, NavigationItem } from "../../types/navigation";
import type { Translations } from "../../i18n/types";
import type { AuthSessionResponse } from "../../auth/api";
import MobileNavigation from "./MobileNavigation";
import SharedComputerNote from "./SharedComputerNote";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

type AppShellProps = {
  menu: NavigationItem[];
  active: NavigationId;
  language: Language;
  session: AuthSessionResponse;
  apiHealth: "checking" | "online" | "unavailable";
  t: Translations;
  onNavigate: (id: NavigationId) => void;
  onLanguageChange: (language: Language) => void;
  onLogout: () => void;
  children: ReactNode;
};

function AppShell({
  menu,
  active,
  language,
  session,
  apiHealth,
  t,
  onNavigate,
  onLanguageChange,
  onLogout,
  children,
}: AppShellProps) {
  return (
    <div className="app">
      <Sidebar
        menu={menu}
        active={active}
        sectionLabel={t.navigationSection}
        backLabel={t.backToSite}
        onNavigate={onNavigate}
      />

      <main className="main">
        <Topbar
          language={language}
          activeLabel={menu.find((item) => item.id === active)?.label ?? t.home}
          session={session}
          apiHealth={apiHealth}
          t={t}
          onLanguageChange={onLanguageChange}
          onProfileClick={() => onNavigate("profile")}
        />
        <MobileNavigation
          menu={menu}
          active={active}
          onNavigate={onNavigate}
        />
        <section className="content">
          {session.authenticated ? (
            <SharedComputerNote
              key={session.user.id}
              userId={session.user.id}
              t={t}
              onLogout={onLogout}
            />
          ) : null}
          {children}
        </section>
      </main>
    </div>
  );
}

export default AppShell;
