import { rememberMap } from "../components/backdrop/lastMap";
import { useEffect, useState } from "react";
import { WebApp } from "../telegramWebApp";
import { forgetSessionCookie } from "./signedIn";
import {
  authenticateTelegram,
  getAuthSession,
  logout,
  refreshSession,
  startSteamAuthentication,
  type AuthSessionResponse,
} from "./api";

export type AuthStatus =
  | "connecting"
  | "authenticated"
  | "disconnected"
  | "error";

export function useAuth() {
  const [status, setStatus] = useState<AuthStatus>("connecting");
  const [session, setSession] = useState<AuthSessionResponse>({
    authenticated: false,
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      try {
        const initData =
          typeof WebApp.initData === "string"
            ? WebApp.initData
            : "";

        if (initData) {
          // Signing in through Telegram is a shortcut. When it fails, the saved
          // session and the Steam button must still work.
          await authenticateTelegram(initData).catch(() => undefined);
        }

        const nextSession = await getAuthSession();
        if (cancelled) return;
        if (!nextSession.authenticated) forgetSessionCookie();
        setSession(nextSession);
        setStatus(nextSession.authenticated ? "authenticated" : "disconnected");
      } catch (bootstrapError) {
        if (cancelled) return;
        setError(
          bootstrapError instanceof Error
            ? bootstrapError.message
            : "Authentication unavailable",
        );
        setStatus("error");
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  // Back from Steam's page can show this one as it was left, waiting forever.
  useEffect(() => {
    const reload = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", reload);
    return () => window.removeEventListener("pageshow", reload);
  }, []);

  const connectSteam = () => {
    setStatus("connecting");
    setError(null);
    startSteamAuthentication();
  };

  const logOut = async () => {
    try {
      await logout();
      rememberMap(null);
      setSession({ authenticated: false });
      setStatus("disconnected");
      setError(null);
    } catch (logoutError) {
      setError(
        logoutError instanceof Error
          ? logoutError.message
          : "Unable to log out",
      );
      // The person is still signed in, so their pages must stay open.
      setStatus(session.authenticated ? "authenticated" : "error");
    }
  };

  // The account is gone, so there is no session left to end.
  const forget = () => {
    rememberMap(null);
    setSession({ authenticated: false });
    setStatus("disconnected");
    setError(null);
  };

  const refresh = async () => {
    try {
      setStatus("connecting");
      const nextSession = await refreshSession();
      setSession(nextSession);
      setStatus(
        nextSession.authenticated ? "authenticated" : "disconnected",
      );
      setError(null);
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "Unable to refresh session",
      );
      setStatus(session.authenticated ? "authenticated" : "error");
    }
  };

  return {
    status,
    session,
    error,
    connectSteam,
    logout: logOut,
    forget,
    refresh,
  };
}
