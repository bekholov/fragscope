import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  getSteamMatchHistoryCredentialStatus,
  revokeSteamMatchHistoryCredentials,
  saveSteamMatchHistoryCredentials,
} from "../../auth/api";
import type { Translations } from "../../i18n/types";

type SteamMatchHistoryCredentialsProps = {
  t: Translations;
  authenticated: boolean;
  steamLinked: boolean;
};

const rejectedCodes = new Set(["steam_access_denied", "steam_match_code_rejected"]);

function SteamMatchHistoryCredentials({
  t,
  authenticated,
  steamLinked,
}: SteamMatchHistoryCredentialsProps) {
  const [statusResult, setStatusResult] = useState<{
    requestId: number;
    state: "ready" | "error";
    configured: boolean;
    lastSyncedAt?: string | null;
    syncErrorCode?: string | null;
  } | null>(null);
  const [reloadCounter, setReloadCounter] = useState(0);
  const [authenticationCode, setAuthenticationCode] = useState("");
  const [matchToken, setMatchToken] = useState("");
  const [showAuthenticationCode, setShowAuthenticationCode] = useState(false);
  const [showMatchToken, setShowMatchToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!authenticated || !steamLinked) return;
    let active = true;
    void getSteamMatchHistoryCredentialStatus().then((result) => {
      if (!active) return;
      setStatusResult({
        requestId: reloadCounter,
        state: "ready",
        configured: result.configured,
        lastSyncedAt: result.lastSyncedAt,
        syncErrorCode: result.syncErrorCode,
      });
    }).catch(() => {
      if (!active) return;
      setStatusResult({
        requestId: reloadCounter,
        state: "error",
        configured: false,
      });
    });
    return () => {
      active = false;
    };
  }, [authenticated, steamLinked, reloadCounter]);

  const status = !authenticated
    ? "unauthenticated"
    : !steamLinked
      ? "steam_unlinked"
      : statusResult?.requestId === reloadCounter
        ? statusResult.state
        : "loading";
  const configured = status === "ready" && statusResult?.configured === true;

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setActionError(null);
    setSaved(false);
    try {
      const result = await saveSteamMatchHistoryCredentials(
        authenticationCode,
        matchToken,
      );
      setAuthenticationCode("");
      setMatchToken("");
      setStatusResult({
        requestId: reloadCounter,
        state: "ready",
        configured: result.configured,
        lastSyncedAt: result.lastSyncedAt,
        syncErrorCode: result.syncErrorCode,
      });
      setSaved(true);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      setActionError(
        code === "steam_match_credentials_encryption_not_configured"
          ? t.steamMatchHistoryEncryptionUnavailable
          : code === "invalid_steam_match_credentials"
            ? t.steamMatchHistoryInvalidCredentials
            : t.steamMatchHistorySaveError,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (!window.confirm(t.steamMatchHistoryDisconnectConfirm)) return;
    setBusy(true);
    setActionError(null);
    setSaved(false);
    try {
      await revokeSteamMatchHistoryCredentials();
      setAuthenticationCode("");
      setMatchToken("");
      setStatusResult({
        requestId: reloadCounter,
        state: "ready",
        configured: false,
      });
    } catch {
      setActionError(t.steamMatchHistoryRevokeError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="steam-match-history">
      <div className="profile-account-heading">
        <div>
          <h2>{t.steamMatchHistoryTitle}</h2>
        </div>
        <span className="steam-match-history-icon">
          <KeyRound size={17} />
        </span>
      </div>
      <p className="profile-account-note">
        {t.steamMatchHistoryDescription}{" "}
        <a
          href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
          target="_blank"
          rel="noreferrer"
        >
          {t.steamMatchHistoryWhere}
        </a>
      </p>

      {status === "unauthenticated" ? (
        <p className="profile-account-warning">
          {t.authenticationRequiredDescription}
        </p>
      ) : status === "steam_unlinked" ? (
        <p className="profile-account-warning">
          {t.steamMatchHistoryLinkSteamFirst}
        </p>
      ) : status === "loading" ? (
        <p className="profile-account-note" role="status">
          {t.steamMatchHistoryLoading}
        </p>
      ) : status === "error" ? (
        <div>
          <p className="profile-account-error">
            {t.steamMatchHistoryStatusError}
          </p>
          <button
            type="button"
            onClick={() => setReloadCounter((value) => value + 1)}
          >
            {t.steamMatchHistoryRetry}
          </button>
        </div>
      ) : (
        <>
          <p className="steam-match-history-status">
            <ShieldCheck size={15} />
            {configured
              ? t.steamMatchHistoryStored
              : t.steamMatchHistoryNotConnected}
          </p>
          <form
            className="steam-match-history-form"
            onSubmit={(event) => void handleSave(event)}
          >
            <label>
              <span>{t.steamMatchHistoryAuthCodeLabel}</span>
              <div className="steam-secret-input">
                <input
                  type={showAuthenticationCode ? "text" : "password"}
                  autoComplete="off"
                  maxLength={512}
                  required
                  value={authenticationCode}
                  onChange={(event) => setAuthenticationCode(event.target.value)}
                />
                <button
                  type="button"
                  aria-label={showAuthenticationCode
                    ? t.steamMatchHistoryHide
                    : t.steamMatchHistoryShow}
                  onClick={() =>
                    setShowAuthenticationCode((visible) => !visible)
                  }
                >
                  {showAuthenticationCode
                    ? <EyeOff size={16} />
                    : <Eye size={16} />}
                </button>
              </div>
            </label>
            <label>
              <span>{t.steamMatchHistoryTokenLabel}</span>
              <div className="steam-secret-input">
                <input
                  type={showMatchToken ? "text" : "password"}
                  autoComplete="off"
                  maxLength={512}
                  pattern="CSGO-[A-Za-z0-9-]+"
                  required
                  value={matchToken}
                  onChange={(event) => setMatchToken(event.target.value)}
                />
                <button
                  type="button"
                  aria-label={showMatchToken
                    ? t.steamMatchHistoryHide
                    : t.steamMatchHistoryShow}
                  onClick={() => setShowMatchToken((visible) => !visible)}
                >
                  {showMatchToken
                    ? <EyeOff size={16} />
                    : <Eye size={16} />}
                </button>
              </div>
            </label>
            <div className="steam-match-history-actions">
              <button type="submit" disabled={busy}>
                {busy
                  ? t.steamMatchHistorySaving
                  : configured
                    ? t.steamMatchHistoryUpdate
                    : t.steamMatchHistoryConnect}
              </button>
              {configured ? (
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => void handleRevoke()}
                  disabled={busy}
                >
                  {t.steamMatchHistoryDisconnect}
                </button>
              ) : null}
            </div>
          </form>
          {saved ? (
            <p className="profile-account-success" role="status">
              {t.steamMatchHistorySaveSuccess}
            </p>
          ) : null}
          {actionError ? (
            <p className="profile-account-error" role="alert">
              {actionError}
            </p>
          ) : null}
          {!configured ? null : statusResult?.syncErrorCode ? (
            <p className="profile-account-error" role="alert">
              {rejectedCodes.has(statusResult.syncErrorCode)
                ? t.steamMatchHistoryRejected
                : t.steamMatchHistorySyncFailed}
            </p>
          ) : (
            <p className="profile-account-note">
              {statusResult?.lastSyncedAt
                ? `${t.steamMatchHistoryLastSynced}: ${new Date(statusResult.lastSyncedAt).toLocaleString()}`
                : t.steamMatchHistoryNotSynced}
            </p>
          )}
        </>
      )}
    </section>
  );
}

export default SteamMatchHistoryCredentials;
