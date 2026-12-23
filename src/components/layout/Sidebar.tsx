import type { NavigationId, NavigationItem } from "../../types/navigation";

type SidebarProps = {
  menu: NavigationItem[];
  active: NavigationId;
  sectionLabel: string;
  onNavigate: (id: NavigationId) => void;
};

function Sidebar({ menu, active, sectionLabel, onNavigate }: SidebarProps) {
  return (
    <aside className="sidebar">
      <button
        type="button"
        className="brand"
        onClick={() => onNavigate("home")}
        aria-label="FRAGSCOPE dashboard"
      >
        <span className="brand-icon">F</span>
        <span className="brand-wordmark">FRAG<span>SCOPE</span></span>
      </button>

      <div className="menu-label">{sectionLabel}</div>

      <nav>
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

      <div className="sidebar-bottom">
        <div className="sidebar-product-note">
          <span className="sidebar-product-dot" />
          <span>CS2 ANALYTICS</span>
        </div>
        <div className="sidebar-version">FRAGSCOPE</div>
      </div>
    </aside>
  );
}

export default Sidebar;
