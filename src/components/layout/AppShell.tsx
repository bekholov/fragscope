import type { ReactNode } from "react";
import type { Language } from "../../types/language";
import type { NavigationId, NavigationItem } from "../../types/navigation";
import type { Translations } from "../../i18n/types";
import type { AuthSessionResponse } from "../../auth/api";
import { AdminLink } from "../../admin/AdminLink";
import MobileNavigation from "./MobileNavigation";
import SharedComputerNote from "./SharedComputerNote";
import { SiteNotice } from "../../notice/SiteNotice";
import { languagePaths } from "../../i18n/language";
import { signInRefusal } from "../../signInRefusal";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import VisitorFooter from "./VisitorFooter";
import Backdrop from "../backdrop/Backdrop";

type AppShellProps = {
  menu: NavigationItem[];
  // In the side menu, and at the top on phones, where the menu is full.
  help: NavigationItem;
  active: NavigationId;
  language: Language;
  session: AuthSessionResponse;
  /** Known not to be signed in, not just still being checked. */
  visitor: boolean;
  // Signing out or reading the account again did not work.
  authFailed: boolean;
  isOwner: boolean;
  problemCount: number | null;
  apiHealth: "checking" | "online" | "unavailable";
  t: Translations;
  onNavigate: (id: NavigationId) => void;
  onLanguageChange: (language: Language) => void;
  onLogout: () => void;
  children: ReactNode;
};

function AppShell({
  menu,
  help,
  active,
  language,
  session,
  visitor,
  authFailed,
  isOwner,
  problemCount,
  apiHealth,
  t,
  onNavigate,
  onLanguageChange,
  onLogout,
  children,
}: AppShellProps) {
  const refusal = signInRefusal(window.location.search);
  return (
    <div className="app">
      <Backdrop />
      <Sidebar
        menu={[...menu, help]}
        active={active}
        sectionLabel={t.navigationSection}
        homeLabel={t.home}
        aboutLabel={t.backToSite}
        aboutPath={languagePaths[language]}
        adminLink={isOwner ? (
          <AdminLink t={t} count={problemCount} className="nav-item" size={18} />
        ) : null}
        onNavigate={onNavigate}
      />

      <main className={visitor ? "main is-visitor" : "main"}>
        <Topbar
          language={language}
          activeLabel={[...menu, help].find((item) => item.id === active)?.label ?? t.home}
          session={session}
          apiHealth={apiHealth}
          t={t}
          onLanguageChange={onLanguageChange}
          help={help}
          onHelpClick={() => onNavigate("help")}
          onHomeClick={() => onNavigate("home")}
          onProfileClick={() => onNavigate("profile")}
        />
        <MobileNavigation
          menu={menu}
          active={active}
          sectionLabel={t.navigationSection}
          adminLink={isOwner ? (
            <AdminLink t={t} count={problemCount} className="mobile-nav-item" size={19} />
          ) : null}
          onNavigate={onNavigate}
        />
        <section className="content">
          <SiteNotice language={t.languageCode} />
          {refusal && !session.authenticated ? (
            <div className="inline-alert" role="alert">
              {refusal === "blocked" ? t.signInBlocked : t.signInClosed}
            </div>
          ) : null}
          {session.authenticated && authFailed ? (
            <div className="inline-alert" role="alert">{t.serverUnavailable}</div>
          ) : null}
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
        {visitor ? <VisitorFooter language={t.languageCode} /> : null}
      </main>
    </div>
  );
}

export default AppShell;
