import type { Translations } from "../../i18n/types";
import type { AuthSessionResponse } from "../../auth/api";
import type { DashboardStatistics } from "../../statistics/api";
import { connectFaceit } from "../../statistics/api";
import { useState } from "react";

type ProfilePageProps = {
  title: string;
  t: Translations;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  session: AuthSessionResponse;
  authError: string | null;
  onConnectSteam: () => void;
  onLogout: () => void;
  onRefresh: () => void;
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

  const handleFaceitLink = async () => {
    if (!nickname.trim()) return;
    setFaceitError(null);
    try {
      await connectFaceit(nickname.trim());
    } catch (error) {
      setFaceitError(
        error instanceof Error ? error.message : "FACEIT_LINK_FAILED",
      );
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

      <div className="clips-toolbar">
        <button onClick={onConnectSteam}>{t.linkSteam}</button>
        {session.authenticated ? (
          <>
            <input
              value={nickname}
              onChange={(event) => setNickname(event.target.value)}
              placeholder={t.faceitNickname}
              aria-label={t.faceitNickname}
            />
            <button onClick={handleFaceitLink}>{t.linkFaceit}</button>
            <button onClick={onRefresh}>{t.refreshSession}</button>
            <button onClick={onLogout}>{t.logout}</button>
          </>
        ) : null}
      </div>
      {faceitError ? <p>{faceitError}</p> : null}
    </div>
  );
}

export default ProfilePage;
