import type { Translations } from "../../i18n/types";
import type { AuthAccount, AuthSessionResponse } from "../../auth/api";

export type SteamLoginState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "disconnected" }
  | { status: "connected"; account: AuthAccount };

export function resolveSteamLoginState(
  authStatus: "connecting" | "authenticated" | "disconnected" | "error",
  session: AuthSessionResponse,
): SteamLoginState {
  if (authStatus === "connecting") return { status: "loading" };
  if (authStatus === "error") return { status: "error" };
  if (!session.authenticated) return { status: "disconnected" };
  const account = session.user.accounts.find((candidate) =>
    candidate.provider === "steam" &&
    (
      candidate.linkage_status === "verified" ||
      Boolean(candidate.verified_at)
    ),
  );
  return account
    ? { status: "connected", account }
    : { status: "disconnected" };
}

export function getSteamLoginActions(
  t: Translations,
  onConnectSteam: () => void,
) {
  return [
    {
      id: "qr",
      label: t.steamLoginQrPrimary,
      onClick: onConnectSteam,
      primary: true,
    },
    {
      id: "password",
      label: t.steamLoginSecondary,
      onClick: onConnectSteam,
      primary: false,
    },
  ];
}
