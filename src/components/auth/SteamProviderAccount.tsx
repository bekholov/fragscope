import { useState } from "react";
import type { AuthSessionResponse } from "../../auth/api";
import { unlinkProvider } from "../../auth/api";
import type { Translations } from "../../i18n/types";
import ConnectionRow from "./ConnectionRow";
import { SteamIcon } from "./providerIcons";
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

  if (account) {
    return (
      <ConnectionRow
        icon={<SteamIcon />}
        title="Steam"
        status={account.display_name ?? account.provider_user_id}
      >
        <div className="connection-identity">
          {account.avatar_url ? (
            <img src={account.avatar_url} alt="" referrerPolicy="no-referrer" />
          ) : null}
          <p>{t.steamAccountLinked}<br />Steam ID: {account.provider_user_id}</p>
        </div>
        {message === "error" ? (
          <p className="profile-account-error" role="alert">{t.steamUnlinkError}</p>
        ) : null}
        <button type="button" onClick={() => void unlinkSteam()} disabled={busy}>
          {busy ? t.updatingAccount : t.steamUnlinkButton}
        </button>
      </ConnectionRow>
    );
  }

  const failed = authStatus === "error" ||
    (authStatus === "authenticated" && !session.authenticated);
  if (failed) return <p className="profile-account-error" role="alert">{t.steamAccountLoadError}</p>;
  if (authStatus === "connecting") {
    return <p className="profile-account-note" role="status">{t.connecting}</p>;
  }

  const login = (
    <SteamLoginPanel
      t={t}
      authStatus={authStatus}
      authSession={session}
      onConnectSteam={onConnectSteam}
    />
  );
  if (authStatus === "disconnected") return login;
  return (
    <ConnectionRow
      icon={<SteamIcon />}
      title="Steam"
      status={message === "success" ? t.steamUnlinkSuccess : t.steamAccountNotLinked}
      open
    >
      {login}
    </ConnectionRow>
  );
}

export default SteamProviderAccount;
