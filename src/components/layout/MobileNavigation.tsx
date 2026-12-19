import type { NavigationId, NavigationItem } from "../../types/navigation";

type MobileNavigationProps = {
  menu: NavigationItem[];
  active: NavigationId;
  onNavigate: (id: NavigationId) => void;
};

function MobileNavigation({
  menu,
  active,
  onNavigate,
}: MobileNavigationProps) {
  return (
    <nav className="mobile-nav">
      {menu.map((item) => (
        <button
          key={item.id}
          className={`mobile-nav-item ${
            active === item.id ? "active" : ""
          }`}
          onClick={() => onNavigate(item.id)}
        >
          <span>{item.icon}</span>
          <small>{item.label}</small>
        </button>
      ))}
    </nav>
  );
}

export default MobileNavigation;
