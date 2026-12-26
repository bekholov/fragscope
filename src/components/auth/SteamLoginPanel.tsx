import type { Translations } from "../../i18n/types";
import type { AuthAccount, AuthSessionResponse } from "../../auth/api";
import { resolveSteamLoginState } from "./steamLoginActions";
import SteamGuide from "./SteamGuide";

type SteamLoginPanelProps = {
  t: Translations;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  steamAccount?: AuthAccount | null;
  authSession?: AuthSessionResponse;
  onConnectSteam: () => void;
};

function SteamLoginPanel({
  t,
  authStatus,
  steamAccount,
  authSession,
  onConnectSteam,
}: SteamLoginPanelProps) {
  const resolved = authSession
    ? resolveSteamLoginState(authStatus, authSession)
    : steamAccount
      ? { status: "connected" as const, account: steamAccount }
      : authStatus === "connecting"
        ? { status: "loading" as const }
        : authStatus === "error"
          ? { status: "error" as const }
          : { status: "disconnected" as const };

  if (resolved.status === "loading" || resolved.status === "error") return null;
  if (resolved.status === "connected") {
    const identity = resolved.account.display_name
      ? `${resolved.account.display_name} · ${resolved.account.provider_user_id}`
      : resolved.account.provider_user_id;
    return (
      <section className="steam-login-connected" aria-live="polite">
        <div className="steam-connected-indicator">
          <span aria-hidden="true" />
          <strong>{t.steamLoginConnected}</strong>
        </div>
        <p>{t.steamLoginSuccess}</p>
        <dl>
          <dt>{t.steamLoginIdentity}</dt>
          <dd>{identity}</dd>
        </dl>
      </section>
    );
  }

  return (
    <section className="steam-login-panel" aria-labelledby="steam-login-title">
      <div className="steam-login-heading">
        <div className="steam-login-mark" aria-hidden="true">S</div>
        <div>
          <h2 id="steam-login-title">{t.steamLoginPanelTitle}</h2>
        </div>
      </div>

      <p className="steam-login-description">{t.steamLoginPanelDescription}</p>
      <p className="steam-login-official-notice">{t.steamLoginOfficialNotice}</p>

      <div className="steam-login-actions">
        <button
          type="button"
          className="steam-login-button steam-login-primary"
          onClick={onConnectSteam}
        >
          {t.steamLoginSecondary}
        </button>
      </div>
      <SteamGuide language={t.languageCode} />
    </section>
  );
}

export default SteamLoginPanel;
