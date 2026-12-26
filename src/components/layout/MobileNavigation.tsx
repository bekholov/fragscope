import type { ReactNode } from "react";
import NavPepper from "../navigation/NavPepper";
import type { NavigationId, NavigationItem } from "../../types/navigation";

type MobileNavigationProps = {
  menu: NavigationItem[];
  active: NavigationId;
  sectionLabel: string;
  adminLink: ReactNode;
  onNavigate: (id: NavigationId) => void;
};

function MobileNavigation({
  menu,
  active,
  sectionLabel,
  adminLink,
  onNavigate,
}: MobileNavigationProps) {
  return (
    <nav className="mobile-nav glass-menu" aria-label={sectionLabel}>
      {menu.map((item) => (
        <button
          key={item.id}
          className={`mobile-nav-item ${
            active === item.id ? "active" : ""
          }`}
          onClick={() => onNavigate(item.id)}
          aria-current={active === item.id ? "page" : undefined}
        >
          {active === item.id
            ? <NavPepper />
            : <item.icon size={20} strokeWidth={1.8} aria-hidden="true" />}
          <small>{item.label}</small>
        </button>
      ))}
      {adminLink}
    </nav>
  );
}

export default MobileNavigation;
