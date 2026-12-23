import type { Translations } from "../../i18n/types";
import type { AuthSessionResponse } from "../../auth/api";
import type {
  DashboardStatistics,
  TelegramNotificationSettings,
} from "../../statistics/api";
import {
  connectFaceit,
  createTelegramLinkCode,
  getTelegramNotificationSettings,
  setTelegramClipNotifications,
  type TelegramLinkCode,
} from "../../statistics/api";
import { unlinkProvider } from "../../auth/api";
import { useEffect, useState } from "react";
import SteamProviderAccount from "../../components/auth/SteamProviderAccount";
import SteamMatchHistoryCredentials from "../../components/auth/SteamMatchHistoryCredentials";

type ProfilePageProps = {
  title: string;
  t: Translations;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  session: AuthSessionResponse;
  authError: string | null;
  onConnectSteam: () => void;
  onLogout: () => void;
  onRefresh: () => Promise<void>;
  statistics: DashboardStatistics | null;
};

function ProfilePage({
  title,
  t,
  authStatus,
  session,
  authError,
  onConnectSteam,
  onLogout,
  onRefresh,
  statistics,
}: ProfilePageProps) {
  const accounts =
    session.authenticated ? session.user.accounts : [];
  const [nickname, setNickname] = useState("");
  const [faceitError, setFaceitError] = useState<string | null>(null);
  const [faceitStatus, setFaceitStatus] = useState<string | null>(null);
  const [accountActionBusy, setAccountActionBusy] = useState(false);
  const [telegramSettings, setTelegramSettings] =
    useState<TelegramNotificationSettings | null>(null);
  const [telegramSettingsStatus, setTelegramSettingsStatus] =
    useState<"loading" | "ready" | "error" | "unauthenticated">("loading");
  const [telegramSettingsForLinkedState, setTelegramSettingsForLinkedState] =
    useState<boolean | null>(null);
  const [telegramSettingsBusy, setTelegramSettingsBusy] = useState(false);
  const [telegramSettingsError, setTelegramSettingsError] = useState(false);
  const [telegramLinkCode, setTelegramLinkCode] =
    useState<TelegramLinkCode | null>(null);
  const [telegramLinkBusy, setTelegramLinkBusy] = useState(false);
  const [telegramLinkError, setTelegramLinkError] = useState(false);
  const [telegramUnlinkBusy, setTelegramUnlinkBusy] = useState(false);
  const [telegramUnlinkError, setTelegramUnlinkError] = useState(false);
  const faceitAccount = accounts.find((account) => account.provider === "faceit");
  const steamAccount = accounts.find((account) => account.provider === "steam");
  const telegramAccount = accounts.find((account) => account.provider === "telegram");
  const isTelegramLinked = Boolean(telegramAccount);
  const currentTelegramSettingsStatus = !session.authenticated
    ? "unauthenticated"
    : telegramSettingsForLinkedState === isTelegramLinked
      ? telegramSettingsStatus
      : "loading";

  useEffect(() => {
    let active = true;
    if (!session.authenticated) return () => { active = false; };
    void getTelegramNotificationSettings().then((settings) => {
      if (!active) return;
      setTelegramSettings(settings);
      setTelegramSettingsForLinkedState(isTelegramLinked);
      setTelegramSettingsStatus("ready");
    }).catch(() => {
      if (active) {
        setTelegramSettingsForLinkedState(isTelegramLinked);
        setTelegramSettingsStatus("error");
      }
    });
    return () => { active = false; };
  }, [session.authenticated, isTelegramLinked]);

  const handleFaceitLink = async () => {
    if (!nickname.trim()) return;
    setFaceitError(null);
    setFaceitStatus(null);
    setAccountActionBusy(true);
    try {
      const result = await connectFaceit(nickname.trim());
      setFaceitStatus(
        result.linkageStatus === "verified"
          ? "FACEIT ownership verified and linked"
          : "FACEIT account was linked but is not verified",
      );
      setNickname("");
      await onRefresh();
    } catch (error) {
      setFaceitError(
        error instanceof Error ? error.message : "FACEIT_LINK_FAILED",
      );
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleFaceitUnlink = async () => {
    setFaceitError(null);
    setFaceitStatus(null);
    setAccountActionBusy(true);
    try {
      await unlinkProvider("faceit");
      setFaceitStatus("FACEIT account unlinked");
      await onRefresh();
    } catch (error) {
      setFaceitError(
        error instanceof Error ? error.message : "FACEIT_UNLINK_FAILED",
      );
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleTelegramToggle = async () => {
    if (!telegramSettings) return;
    setTelegramSettingsBusy(true);
    setTelegramSettingsError(false);
    try {
      const settings = await setTelegramClipNotifications(
        !telegramSettings.enabled,
      );
      setTelegramSettings(settings);
      setTelegramSettingsStatus("ready");
    } catch {
      setTelegramSettingsError(true);
    } finally {
      setTelegramSettingsBusy(false);
    }
  };

  const refreshTelegramStatus = async () => {
    setTelegramSettingsBusy(true);
    setTelegramSettingsError(false);
    try {
      await onRefresh();
      const settings = await getTelegramNotificationSettings();
      setTelegramSettings(settings);
      setTelegramSettingsForLinkedState(settings.linked);
      setTelegramSettingsStatus("ready");
      if (settings.linked) setTelegramLinkCode(null);
    } catch {
      setTelegramSettingsError(true);
      setTelegramSettingsStatus("error");
    } finally {
      setTelegramSettingsBusy(false);
    }
  };

  const handleTelegramLinkCode = async () => {
    setTelegramLinkBusy(true);
    setTelegramLinkError(false);
    try {
      setTelegramLinkCode(await createTelegramLinkCode());
    } catch {
      setTelegramLinkError(true);
    } finally {
      setTelegramLinkBusy(false);
    }
  };

  const handleTelegramUnlink = async () => {
    if (!window.confirm(t.telegramUnlinkConfirm)) return;
    setTelegramUnlinkBusy(true);
    setTelegramUnlinkError(false);
    try {
      await unlinkProvider("telegram");
      setTelegramLinkCode(null);
      await refreshTelegramStatus();
    } catch {
      setTelegramUnlinkError(true);
    } finally {
      setTelegramUnlinkBusy(false);
    }
  };

  return (
    <div className="clips-page">
      <div className="eyebrow">FRAGSCOPE / PLAYER</div>
      <h1>{title}</h1>
      <p>
        {authStatus === "connecting"
          ? t.connecting
          : authStatus === "authenticated"
            ? t.authenticated
            : authStatus === "error"
              ? t.authError
              : t.disconnected}
      </p>

      {authError ? <p>{authError}</p> : null}

      {accounts.length > 0 ? (
        <div>
          <h2>{t.linkedAccounts}</h2>
          {accounts.map((account) => (
            <p key={`${account.provider}-${account.provider_user_id}`}>
              {account.provider}: {account.display_name ?? account.provider_user_id}
            </p>
          ))}
        </div>
      ) : null}

      {statistics?.steam ? (
        <p>
          Steam: {statistics.steam.persona_name ?? statistics.steam.steam_id}
        </p>
      ) : null}

      <section className="profile-account-section">
          <div className="profile-account-heading">
            <div>
              <div className="eyebrow">LINKED ACCOUNTS</div>
              <h2>Provider accounts</h2>
            </div>
          </div>

          {!session.authenticated ? (
            <p className="profile-account-warning">
              Authentication is required before provider accounts can be linked.
            </p>
          ) : null}

          <div className="provider-link-row">
            <SteamProviderAccount
              t={t}
              authStatus={authStatus}
              session={session}
              onConnectSteam={onConnectSteam}
              onRefresh={onRefresh}
            />
          </div>

          <SteamMatchHistoryCredentials
            t={t}
            authenticated={session.authenticated}
            steamLinked={Boolean(steamAccount)}
          />

          <div className="provider-link-row">
            <div>
              <span className={faceitAccount ? "account-status linked" : "account-status"}>
                {faceitAccount
                  ? faceitAccount.linkage_status === "verified"
                    ? "Verified"
                    : "Linked"
                  : "Not linked"}
              </span>
              <h3>FACEIT</h3>
              {faceitAccount ? (
                <p className="profile-account-note">
                  {faceitAccount.display_name ?? faceitAccount.provider_user_id}
                  {faceitAccount.linkage_status === "verified"
                    ? " · Ownership verified"
                    : " · Verification unavailable"}
                </p>
              ) : (
                <p className="profile-account-note">
                  {steamAccount
                    ? "Enter your nickname to verify ownership through Steam."
                    : "Link Steam first for secure FACEIT ownership verification."}
                </p>
              )}
            </div>
            {faceitAccount ? (
              <button
                type="button"
                onClick={() => void handleFaceitUnlink()}
                disabled={accountActionBusy || !session.authenticated}
              >
                {accountActionBusy ? "Updating..." : "Unlink FACEIT"}
              </button>
            ) : (
              <div className="faceit-link-controls">
                <input
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  placeholder={t.faceitNickname}
                  aria-label={t.faceitNickname}
                  disabled={!session.authenticated}
                />
                <button
                  type="button"
                  onClick={() => void handleFaceitLink()}
                  disabled={accountActionBusy || !steamAccount || !session.authenticated}
                >
                  {accountActionBusy ? "Verifying..." : t.linkFaceit}
                </button>
              </div>
            )}
          </div>

          {faceitStatus ? <p className="profile-account-success">{faceitStatus}</p> : null}
          {faceitError ? <p className="profile-account-error">{faceitError}</p> : null}

          <div className="telegram-notification-settings">
            <div className="profile-account-heading">
              <div>
                <div className="eyebrow">TELEGRAM</div>
                <h2>{t.telegramLinkTitle}</h2>
              </div>
            </div>
            <p className="profile-account-note">
              {t.telegramLinkDescription}
            </p>
            {currentTelegramSettingsStatus === "loading" ? (
              <p className="profile-account-note">{t.loadingStatistics}</p>
            ) : currentTelegramSettingsStatus === "error" ? (
              <p className="profile-account-error">
                {t.telegramNotificationsLoadError}
              </p>
            ) : currentTelegramSettingsStatus === "unauthenticated" ? (
              <p className="profile-account-warning">
                {t.authenticationRequiredDescription}
              </p>
            ) : (
              <>
                <p className="profile-account-note">
                  <span className={telegramSettings?.linked ? "account-status linked" : "account-status"}>
                    {telegramSettings?.linked
                      ? t.telegramNotificationsLinked
                      : t.telegramNotificationsNotLinked}
                  </span>
                </p>
                {telegramSettings?.linked && telegramAccount ? (
                  <p className="profile-account-note">
                    {telegramAccount.display_name ?? telegramAccount.provider_user_id}
                    {telegramAccount.display_name
                      ? ` · ${telegramAccount.provider_user_id}`
                      : ""}
                  </p>
                ) : null}
                {telegramSettings?.linked ? (
                  <button
                    type="button"
                    onClick={() => void handleTelegramUnlink()}
                    disabled={telegramUnlinkBusy}
                  >
                    {telegramUnlinkBusy ? t.telegramUnlinking : t.telegramUnlink}
                  </button>
                ) : (
                  <>
                    <p className="profile-account-warning">
                      {t.telegramLinkInstructions}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleTelegramLinkCode()}
                      disabled={telegramLinkBusy || !telegramSettings?.botConfigured}
                    >
                      {telegramLinkBusy
                        ? t.telegramLinkGenerating
                        : t.telegramLinkCreateCode}
                    </button>
                    {telegramLinkCode ? (
                      <div className="telegram-link-code">
                        <p>{t.telegramLinkCommand}</p>
                        <code>/start {telegramLinkCode.code}</code>
                        <p>
                          <a
                            href={telegramLinkCode.botUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {t.telegramLinkOpenBot}
                          </a>
                        </p>
                        <p>
                          {t.telegramLinkExpires}:{" "}
                          {new Date(telegramLinkCode.expiresAt).toLocaleTimeString()}
                        </p>
                        <button
                          type="button"
                          onClick={() => void refreshTelegramStatus()}
                          disabled={telegramSettingsBusy}
                        >
                          {t.telegramLinkRefresh}
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
                {telegramLinkError || telegramUnlinkError ? (
                  <p className="profile-account-error">{t.telegramLinkError}</p>
                ) : null}
                {telegramSettingsError ? (
                  <p className="profile-account-error">{t.telegramNotificationsLoadError}</p>
                ) : null}
                {!telegramSettings?.botConfigured ? (
                  <p className="profile-account-warning">
                    {t.telegramNotificationsBotUnavailable}
                  </p>
                ) : null}
                <p className="profile-account-note">
                  {t.telegramNotificationsLimit}
                </p>
                <h3>{t.telegramNotificationsTitle}</h3>
                <p className="profile-account-note">
                  {t.telegramNotificationsDescription}
                </p>
                <button
                  type="button"
                  aria-pressed={telegramSettings?.enabled ?? false}
                  onClick={() => void handleTelegramToggle()}
                  disabled={
                    telegramSettingsBusy ||
                    !telegramSettings?.linked ||
                    !telegramSettings.botConfigured
                  }
                >
                  {telegramSettingsBusy
                    ? t.telegramNotificationsSaving
                    : telegramSettings?.enabled
                      ? t.telegramNotificationsDisable
                      : t.telegramNotificationsEnable}
                </button>
                {telegramSettingsError ? (
                  <p className="profile-account-error">
                    {t.telegramNotificationsUpdateError}
                  </p>
                ) : null}
              </>
            )}
          </div>

          <div className="clips-toolbar">
            <button type="button" onClick={() => void onRefresh()}>{t.refreshSession}</button>
            <button type="button" onClick={onLogout}>{t.logout}</button>
          </div>
      </section>
    </div>
  );
}

export default ProfilePage;
