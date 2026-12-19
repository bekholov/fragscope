import type { ReactNode } from "react";
import type { Language } from "../../types/language";
import type { NavigationId, NavigationItem } from "../../types/navigation";
import MobileNavigation from "./MobileNavigation";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

type AppShellProps = {
  menu: NavigationItem[];
  active: NavigationId;
  language: Language;
  onNavigate: (id: NavigationId) => void;
  onLanguageChange: (language: Language) => void;
  children: ReactNode;
};

function AppShell({
  menu,
  active,
  language,
  onNavigate,
  onLanguageChange,
  children,
}: AppShellProps) {
  return (
    <div className="app">
      <Sidebar menu={menu} active={active} onNavigate={onNavigate} />

      <main className="main">
        <Topbar language={language} onLanguageChange={onLanguageChange} />
        <MobileNavigation
          menu={menu}
          active={active}
          onNavigate={onNavigate}
        />
        <section className="content">{children}</section>
      </main>
    </div>
  );
}

export default AppShell;
