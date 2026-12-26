import { useState } from "react";
import { deleteAccount } from "../../auth/api";
import type { Translations } from "../../i18n/types";

// Typed by hand, so nobody deletes everything with one stray click.
const word = "NISHON";

type Props = { t: Translations; authenticated: boolean; onDeleted: () => void };

function DeleteAccount({ t, authenticated, onDeleted }: Props) {
  const [state, setState] = useState<"closed" | "open" | "busy" | "error" | "deleted">("closed");
  const [typed, setTyped] = useState("");

  if (state === "deleted") {
    return <p className="profile-account-success" role="status">{t.deleteAccountDone}</p>;
  }
  if (!authenticated) return null;
  if (state === "closed") {
    return (
      <button type="button" className="delete-account-open" onClick={() => setState("open")}>
        {t.deleteAccount}
      </button>
    );
  }

  const busy = state === "busy";
  const remove = async () => {
    setState("busy");
    try {
      await deleteAccount();
      setState("deleted");
      onDeleted();
    } catch {
      setState("error");
    }
  };

  return (
    <form
      className="delete-account"
      onSubmit={(event) => {
        event.preventDefault();
        if (typed.trim().toUpperCase() === word) void remove();
      }}
    >
      <h3>{t.deleteAccountTitle}</h3>
      <p>{t.deleteAccountWarning}</p>
      <label>
        {t.deleteAccountType.replace("{word}", word)}
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          autoComplete="off"
          autoFocus
          disabled={busy}
        />
      </label>
      {state === "error" ? (
        <p className="profile-account-error" role="alert">{t.deleteAccountError}</p>
      ) : null}
      <div>
        <button
          type="submit"
          className="delete-account-final"
          disabled={busy || typed.trim().toUpperCase() !== word}
        >
          {busy ? t.deleteAccountBusy : t.deleteAccountConfirm}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => { setState("closed"); setTyped(""); }}
        >
          {t.deleteAccountCancel}
        </button>
      </div>
    </form>
  );
}

export default DeleteAccount;
