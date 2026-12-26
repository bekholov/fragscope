import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * A hint for pages that do not ask the server: this cookie lives exactly as long
 * as the session. It opens nothing, the server still checks every request.
 */
export const hasSessionCookie = (cookies: string): boolean =>
  cookies.split("; ").some((item) => /^nishon_csrf=./.test(item));

/** A session the server no longer knows must not look signed in on other pages. */
export const forgetSessionCookie = (): void => {
  document.cookie = "nishon_csrf=; path=/; max-age=0";
};

/** False in the pre-rendered page, which is the same for everybody. */
export const useSignedIn = (): boolean =>
  useSyncExternalStore(never, () => hasSessionCookie(document.cookie), () => false);
