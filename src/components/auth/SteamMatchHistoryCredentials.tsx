import { Eye, EyeOff, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  getSteamMatchHistoryCredentialStatus,
  revokeSteamMatchHistoryCredentials,
  saveSteamMatchHistoryCredentials,
} from "../../auth/api";
import { agoText } from "../../dayText";
import type { Translations } from "../../i18n/types";
import ConnectionRow from "./ConnectionRow";
import NoMatchCode from "./NoMatchCode";
import SteamGuide from "./SteamGuide";

type SteamMatchHistoryCredentialsProps = {
  t: Translations;
  steamLinked: boolean;
  onConfigured: (configured: boolean) => void;
};

const rejectedCodes = new Set(["steam_access_denied", "steam_match_code_rejected"]);

function SteamMatchHistoryCredentials({
  t,
  steamLinked,
  onConfigured,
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
    if (!steamLinked) return;
    let active = true;
    void getSteamMatchHistoryCredentialStatus().then((result) => {
      if (!active) return;
      onConfigured(result.configured);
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
  }, [steamLinked, reloadCounter, onConfigured]);

  const status = !steamLinked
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
      onConfigured(result.configured);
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
      onConfigured(false);
    } catch {
      setActionError(t.steamMatchHistoryRevokeError);
    } finally {
      setBusy(false);
    }
  };

  const row = { icon: <KeyRound size={22} color="#ffc53d" />, title: t.steamMatchHistoryTitle };
  if (status === "steam_unlinked") {
    return <ConnectionRow {...row} status={t.steamMatchHistoryLinkSteamFirst} />;
  }
  if (status === "loading") {
    return <ConnectionRow {...row} status={t.steamMatchHistoryLoading} />;
  }
  if (status === "error") {
    return (
      <ConnectionRow {...row} status={t.steamMatchHistoryStatusError} problem open>
        <button type="button" onClick={() => setReloadCounter((value) => value + 1)}>
          {t.steamMatchHistoryRetry}
        </button>
      </ConnectionRow>
    );
  }

  const syncError = configured ? statusResult?.syncErrorCode : null;
  const rejected = Boolean(syncError && rejectedCodes.has(syncError));
  const line = !configured
    ? t.steamMatchHistoryNotConnected
    : syncError
      ? rejected ? t.steamMatchHistoryRejected : t.steamMatchHistorySyncFailed
      : saved
        ? t.steamMatchHistorySaveSuccess
        : statusResult?.lastSyncedAt
          ? `${t.steamMatchHistoryLastSynced}: ${agoText(statusResult.lastSyncedAt, t.languageCode)}`
          : t.steamMatchHistoryNotSynced;

  return (
    <ConnectionRow
      {...row}
      status={line}
      problem={Boolean(syncError)}
      open={!configured || rejected}
    >
      <p>
        {configured ? t.steamMatchHistoryStored : t.steamMatchHistoryDescription}{" "}
        <a
          href="https://help.steampowered.com/en/wizard/HelpWithGameIssue/?appid=730&issueid=128"
          target="_blank"
          rel="noreferrer"
        >
          {t.steamMatchHistoryWhere}
        </a>
      </p>
      {!configured || rejected ? <SteamGuide language={t.languageCode} open /> : null}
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
        {!configured ? <NoMatchCode language={t.languageCode} /> : null}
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
      {actionError ? (
        <p className="profile-account-error" role="alert">{actionError}</p>
      ) : null}
    </ConnectionRow>
  );
}

export default SteamMatchHistoryCredentials;
