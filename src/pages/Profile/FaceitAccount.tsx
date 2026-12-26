import { useState } from "react";
import type { AuthAccount } from "../../auth/api";
import { unlinkProvider } from "../../auth/api";
import ConnectionRow from "../../components/auth/ConnectionRow";
import { FaceitIcon } from "../../components/auth/providerIcons";
import type { Translations } from "../../i18n/types";
import { connectFaceit } from "../../statistics/api";

type FaceitAccountProps = {
  t: Translations;
  account: AuthAccount | undefined;
  steamLinked: boolean;
  onRefresh: () => Promise<void>;
};

/** Shown only when FACEIT is switched on in features.ts. */
function FaceitAccount({ t, account, steamLinked, onRefresh }: FaceitAccountProps) {
  const [nickname, setNickname] = useState("");
  const [faceitError, setFaceitError] = useState<string | null>(null);
  const [faceitStatus, setFaceitStatus] = useState<string | null>(null);
  const [accountActionBusy, setAccountActionBusy] = useState(false);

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

  return (
    <ConnectionRow
      icon={<FaceitIcon />}
      title="FACEIT"
      status={account
        ? account.display_name ?? account.provider_user_id
        : steamLinked ? t.steamAccountNotLinked : t.steamMatchHistoryLinkSteamFirst}
      open={!account}
    >
      {account ? (
        <button
          type="button"
          onClick={() => void handleFaceitUnlink()}
          disabled={accountActionBusy}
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
          />
          <button
            type="button"
            onClick={() => void handleFaceitLink()}
            disabled={accountActionBusy || !steamLinked}
          >
            {accountActionBusy ? "Verifying..." : t.linkFaceit}
          </button>
        </div>
      )}
      {faceitStatus ? <p className="profile-account-success">{faceitStatus}</p> : null}
      {faceitError ? <p className="profile-account-error">{faceitError}</p> : null}
    </ConnectionRow>
  );
}

export default FaceitAccount;
