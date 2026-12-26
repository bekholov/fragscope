import LanguageSelector from "../navigation/LanguageSelector";
import type { Language } from "../../types/language";
import type { AuthSessionResponse } from "../../auth/api";
import type { Translations } from "../../i18n/types";
import type { NavigationItem } from "../../types/navigation";
import { CircleUserRound } from "lucide-react";

type TopbarProps = {
  language: Language;
  activeLabel: string;
  session: AuthSessionResponse;
  apiHealth: "checking" | "online" | "unavailable";
  t: Translations;
  onLanguageChange: (language: Language) => void;
  help: NavigationItem;
  onHelpClick: () => void;
  onHomeClick: () => void;
  onProfileClick: () => void;
};

function Topbar({
  language,
  activeLabel,
  session,
  apiHealth,
  t,
  onLanguageChange,
  help,
  onHelpClick,
  onHomeClick,
  onProfileClick,
}: TopbarProps) {
  const accounts = session.authenticated ? session.user.accounts : [];
  const account = accounts.find(
    (item) => item.provider === "steam" || item.provider === "faceit",
  );
  const displayName = account?.display_name ?? t.profile;
  const avatarUrl = accounts.find((item) => item.avatar_url)?.avatar_url;

  return (
    <header className="topbar">
      <div className="topbar-context">
        {/* Narrow screens have no side menu, so the logo lives here. */}
        <button
          type="button"
          className="topbar-brand"
          onClick={onHomeClick}
          aria-label={`Nishon, ${t.home}`}
        >
          <img src="/favicon.svg" alt="" width={28} height={28} />
        </button>
        <strong>{activeLabel}</strong>
      </div>

      <div className="top-actions">
        {apiHealth === "unavailable" ? (
          <div className="status status-unavailable" role="status">
            <span className="status-dot" />
            {t.apiStatusUnavailable}
          </div>
        ) : null}
        <button type="button" className="topbar-help" onClick={onHelpClick} aria-label={help.label}>
          <help.icon size={21} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <LanguageSelector
          language={language}
          onLanguageChange={onLanguageChange}
        />
        <button
          type="button"
          className="topbar-profile"
          onClick={onProfileClick}
          aria-label={t.profile}
        >
          <span className="avatar">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" />
            ) : session.authenticated ? (
              displayName.slice(0, 1).toUpperCase()
            ) : (
              <CircleUserRound size={18} />
            )}
          </span>
          <span className="topbar-profile-name">{displayName}</span>
        </button>
      </div>
    </header>
  );
}

export default Topbar;
