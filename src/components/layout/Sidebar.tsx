import type { NavigationId, NavigationItem } from "../../types/navigation";

type SidebarProps = {
  menu: NavigationItem[];
  active: NavigationId;
  sectionLabel: string;
  backLabel: string;
  onNavigate: (id: NavigationId) => void;
};

function Sidebar({ menu, active, sectionLabel, backLabel, onNavigate }: SidebarProps) {
  return (
    <aside className="sidebar">
      <button
        type="button"
        className="brand"
        onClick={() => onNavigate("home")}
        aria-label="FRAGSCOPE dashboard"
      >
        <img src="/favicon.svg" alt="" width={32} height={32} />
        <span className="brand-wordmark">FRAGSCOPE</span>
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
          </button>
        ))}
      </nav>

      <a className="sidebar-bottom" href="#">{backLabel}</a>
    </aside>
  );
}

export default Sidebar;
