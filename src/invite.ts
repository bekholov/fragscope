// The server reads this cookie when a new account is created
// (backend/src/statistics/invites.ts).
const cookieName = "nishon_invite";
const keptDays = 30;

/** The code in an invite link, or null. */
export function inviteCodeFrom(search: string): string | null {
  const code = new URLSearchParams(search).get("invite");
  return code && /^[a-z2-9]{8}$/.test(code) ? code : null;
}

/** Keeps the code of an opened invite link until the person signs in. */
export function rememberInvite(): void {
  const code = inviteCodeFrom(window.location.search);
  if (!code) return;
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  document.cookie =
    `${cookieName}=${code}; path=/; max-age=${keptDays * 86_400}; samesite=lax${secure}`;
  const address = new URL(window.location.href);
  address.searchParams.delete("invite");
  window.history.replaceState(null, "", address);
}

export const wasInvited = (): boolean =>
  document.cookie.split("; ").some((item) => item.startsWith(`${cookieName}=`));
