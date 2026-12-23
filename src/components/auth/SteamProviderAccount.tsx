import { useState } from "react";
import type { AuthSessionResponse } from "../../auth/api";
import { unlinkProvider } from "../../auth/api";
import type { Translations } from "../../i18n/types";
import SteamLoginPanel from "./SteamLoginPanel";
import { confirmSteamUnlink } from "./steamProviderActions";

type SteamProviderAccountProps = {
  t: Translations;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  session: AuthSessionResponse;
  onConnectSteam: () => void;
  onRefresh: () => Promise<void>;
};

function SteamProviderAccount({
  t,
  authStatus,
  session,
  onConnectSteam,
  onRefresh,
}: SteamProviderAccountProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<"success" | "error" | null>(null);
  const account = session.authenticated &&
    authStatus === "authenticated"
    ? session.user.accounts.find((candidate) =>
        candidate.provider === "steam" &&
        (
          candidate.linkage_status === "verified" ||
          Boolean(candidate.verified_at)
        ),
      ) ?? null
    : null;

  const unlinkSteam = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const completed = await confirmSteamUnlink(
        () => window.confirm(t.steamUnlinkConfirm),
        () => unlinkProvider("steam"),
        onRefresh,
      );
      if (completed) setMessage("success");
    } catch {
      setMessage("error");
    } finally {
      setBusy(false);
    }
  };

  const statusLabel = authStatus === "connecting"
    ? t.connecting
    : authStatus === "error"
      ? t.authError
      : authStatus === "authenticated" && !session.authenticated
        ? t.steamAccountLoadError
      : account
        ? t.steamAccountLinked
        : t.steamAccountNotLinked;

  return (
    <>
      <div className="steam-provider-summary">
        <span className={account ? "account-status linked" : "account-status"}>
          {statusLabel}
        </span>
        <h3>Steam</h3>
        {account ? (
          <>
            <p className="profile-account-success">{t.steamLoginSuccess}</p>
            <div className="steam-provider-identity">
              {account.avatar_url ? (
                <img src={account.avatar_url} alt="" referrerPolicy="no-referrer" />
              ) : null}
              <p className="profile-account-note">
                <strong>{account.display_name ?? account.provider_user_id}</strong>
                <span>{account.provider_user_id}</span>
              </p>
            </div>
          </>
        ) : authStatus === "error" ||
          (authStatus === "authenticated" && !session.authenticated) ? (
          <p className="profile-account-error">{t.steamAccountLoadError}</p>
        ) : (
          <p className="profile-account-note">{t.steamLoginPanelDescription}</p>
        )}
        {message === "success" ? (
          <p className="profile-account-success">{t.steamUnlinkSuccess}</p>
        ) : null}
        {message === "error" ? (
          <p className="profile-account-error">{t.steamUnlinkError}</p>
        ) : null}
      </div>
      {account ? (
        <button
          type="button"
          onClick={() => void unlinkSteam()}
          disabled={busy}
        >
          {busy ? t.updatingAccount : t.steamUnlinkButton}
        </button>
      ) : authStatus === "disconnected" ||
        (authStatus === "authenticated" && session.authenticated) ? (
        <SteamLoginPanel
          t={t}
          authStatus={authStatus}
          authSession={session}
          onConnectSteam={onConnectSteam}
        />
      ) : null}
    </>
  );
}

export default SteamProviderAccount;
