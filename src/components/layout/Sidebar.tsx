import type { NavigationId, NavigationItem } from "../../types/navigation";

type SidebarProps = {
  menu: NavigationItem[];
  active: NavigationId;
  onNavigate: (id: NavigationId) => void;
};

function Sidebar({ menu, active, onNavigate }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-icon">F</span>
        <span>FRAG<span>SCOPE</span></span>
      </div>

      <div className="menu-label">MENU</div>

      <nav>
        {menu.map((item) => (
          <button
            key={item.id}
            className={`nav-item ${active === item.id ? "active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="nav-icon">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="pro-card">
          <span className="pro-label">FRAGSCOPE PRO</span>
          <p>Unlock your full potential.</p>
          <button>Explore PRO ↗</button>
        </div>
        <div className="sidebar-version">VERSION 0.1.0</div>
      </div>
    </aside>
  );
}

export default Sidebar;
