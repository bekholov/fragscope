import LanguageSelector from "../navigation/LanguageSelector";
import type { Language } from "../../types/language";
import type { AuthSessionResponse } from "../../auth/api";
import type { Translations } from "../../i18n/types";
import { ChevronRight, CircleUserRound } from "lucide-react";

type TopbarProps = {
  language: Language;
  activeLabel: string;
  session: AuthSessionResponse;
  apiHealth: "checking" | "online" | "unavailable";
  t: Translations;
  onLanguageChange: (language: Language) => void;
  onProfileClick: () => void;
};

function Topbar({
  language,
  activeLabel,
  session,
  apiHealth,
  t,
  onLanguageChange,
  onProfileClick,
}: TopbarProps) {
  const accounts = session.authenticated ? session.user.accounts : [];
  const account = accounts.find(
    (item) => item.provider === "steam" || item.provider === "faceit",
  );
  const displayName = account?.display_name ?? t.profile;
  const avatarUrl = accounts.find((item) => item.avatar_url)?.avatar_url;
  const healthLabel = apiHealth === "online"
    ? t.apiStatusOnline
    : apiHealth === "unavailable"
      ? t.apiStatusUnavailable
      : t.apiStatusChecking;

  return (
    <header className="topbar">
      <div className="topbar-context">
        <span className="topbar-context-label">FRAGSCOPE</span>
        <ChevronRight size={14} aria-hidden="true" />
        <strong>{activeLabel}</strong>
      </div>

      <div className="top-actions">
        <div className={`status status-${apiHealth}`} role="status">
          <span className="status-dot" />
          {healthLabel}
        </div>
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
