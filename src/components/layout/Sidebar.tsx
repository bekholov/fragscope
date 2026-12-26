import type { ReactNode } from "react";
import NavPepper from "../navigation/NavPepper";
import type { NavigationId, NavigationItem } from "../../types/navigation";

type SidebarProps = {
  menu: NavigationItem[];
  active: NavigationId;
  sectionLabel: string;
  homeLabel: string;
  aboutLabel: string;
  aboutPath: string;
  adminLink: ReactNode;
  onNavigate: (id: NavigationId) => void;
};

function Sidebar({ menu, active, sectionLabel, homeLabel, aboutLabel, aboutPath, adminLink, onNavigate }: SidebarProps) {
  return (
    <aside className="sidebar">
      <button
        type="button"
        className="brand"
        onClick={() => onNavigate("home")}
        aria-label={`Nishon, ${homeLabel}`}
      >
        <img src="/favicon.svg" alt="" width={32} height={32} />
        <span className="brand-wordmark">NISHON</span>
      </button>

      <nav aria-label={sectionLabel}>
        {menu.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${active === item.id ? "active" : ""}`}
            onClick={() => onNavigate(item.id)}
            aria-current={active === item.id ? "page" : undefined}
          >
            <item.icon className="nav-icon" size={18} strokeWidth={1.8} />
            <span className="nav-label">{item.label}</span>
            {active === item.id ? <NavPepper /> : null}
          </button>
        ))}
        {adminLink}
      </nav>

      <a className="sidebar-bottom" href={aboutPath}>{aboutLabel}</a>
    </aside>
  );
}

export default Sidebar;
