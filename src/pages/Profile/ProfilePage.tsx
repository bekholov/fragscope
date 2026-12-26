import { useState } from "react";
import { Bell } from "lucide-react";
import type { AuthSessionResponse } from "../../auth/api";
import ConnectionRow from "../../components/auth/ConnectionRow";
import DeleteAccount from "../../components/auth/DeleteAccount";
import { FaceitIcon } from "../../components/auth/providerIcons";
import SteamMatchHistoryCredentials from "../../components/auth/SteamMatchHistoryCredentials";
import SteamProviderAccount from "../../components/auth/SteamProviderAccount";
import { faceitEnabled } from "../../features";
import { privacyPaths } from "../../i18n/language";
import type { Translations } from "../../i18n/types";
import type { Language } from "../../types/language";
import FaceitAccount from "./FaceitAccount";
import PlayerPassport from "./PlayerPassport";
import TelegramAccount from "./TelegramAccount";
import { useTelegram } from "./useTelegram";
import "./profile.css";

type SignedInSession = Extract<AuthSessionResponse, { authenticated: true }>;

type ProfilePageProps = {
  title: string;
  t: Translations;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  session: AuthSessionResponse;
  problemCount: number | null;
  authError: string | null;
  onConnectSteam: () => void;
  onLogout: () => void;
  onDeleted: () => void;
  onRefresh: () => Promise<void>;
};

function SignedInProfile({
  t,
  authStatus,
  session,
  problemCount,
  onConnectSteam,
  onLogout,
  onRefresh,
}: Omit<ProfilePageProps, "session" | "title" | "authError" | "onDeleted"> & {
  session: SignedInSession;
}) {
  const [codesSaved, setCodesSaved] = useState<boolean | null>(null);
  const { accounts } = session.user;
  const steam = accounts.find((account) => account.provider === "steam");
  const telegramAccount = accounts.find((account) => account.provider === "telegram");
  const telegram = useTelegram(t, Boolean(telegramAccount), onRefresh);

  return (
    <div className="profile-columns">
      <div>
        <PlayerPassport
          t={t}
          name={steam?.display_name ?? telegramAccount?.display_name ?? "—"}
          avatar={steam?.avatar_url ?? null}
          steam={Boolean(steam)}
          codes={steam ? codesSaved : false}
          telegram={Boolean(telegramAccount)}
        />
        {session.user.admin ? (
          <div className="admin-door">
            <img
              src={problemCount ? "/qoplon-worried.svg" : "/qoplon-calm.svg"}
              alt=""
              width={64}
              height={64}
            />
            <div>
              <h3>{t.adminPanel}</h3>
              <p>
                {problemCount ? `${t.adminProblems}: ${problemCount}. ` : ""}
                {t.adminOnlyYou}
              </p>
            </div>
            <a href="/admin.html">{t.adminOpen}</a>
          </div>
        ) : null}
      </div>

      <div className="profile-settings">
        <section>
          <h2>{t.profileAccounts}</h2>
          <div className="connections">
            <SteamProviderAccount
              t={t}
              authStatus={authStatus}
              session={session}
              onConnectSteam={onConnectSteam}
              onRefresh={onRefresh}
            />
            <SteamMatchHistoryCredentials
              t={t}
              steamLinked={Boolean(steam)}
              onConfigured={setCodesSaved}
            />
            <TelegramAccount t={t} account={telegramAccount} telegram={telegram} />
            {faceitEnabled ? (
              <FaceitAccount
                t={t}
                account={accounts.find((account) => account.provider === "faceit")}
                steamLinked={Boolean(steam)}
                onRefresh={onRefresh}
              />
            ) : (
              <ConnectionRow
                icon={<FaceitIcon />}
                title={t.faceitSoonTitle}
                status={t.profileFaceit}
              />
            )}
          </div>
        </section>

        {telegram.settings?.linked ? (
          <section>
            <h2>{t.profileDelivery}</h2>
            <div className="connections">
              <div className="connection-head">
                <span className="connection-icon" aria-hidden="true">
                  <Bell size={22} color="#94a6ff" />
                </span>
                <span className="connection-text">
                  <strong id="clip-delivery">{t.telegramNotificationsTitle}</strong>
                  <small className={telegram.settingsError ? "is-problem" : undefined}>
                    {telegram.settingsError
                      ? t.telegramNotificationsUpdateError
                      : t.telegramNotificationsLimit}
                  </small>
                </span>
                <button
                  type="button"
                  className="switch"
                  role="switch"
                  aria-checked={telegram.settings.enabled}
                  aria-labelledby="clip-delivery"
                  disabled={telegram.busy || !telegram.settings.botConfigured}
                  onClick={() => void telegram.toggle()}
                />
              </div>
            </div>
          </section>
        ) : null}

        <button type="button" className="profile-logout" onClick={onLogout}>{t.logout}</button>
      </div>
    </div>
  );
}

function ProfilePage({ title, authError, onDeleted, ...rest }: ProfilePageProps) {
  const { t, authStatus, session, onConnectSteam, onRefresh } = rest;
  return (
    <div className="dash profile">
      <header className="dash-head">
        <h1>{title}</h1>
        <p>{t.profileSubtitle}</p>
      </header>

      {authError ? (
        <p className="profile-account-error" role="alert">{t.authError}: {authError}</p>
      ) : null}

      {session.authenticated ? (
        <SignedInProfile {...rest} session={session} />
      ) : (
        <SteamProviderAccount
          t={t}
          authStatus={authStatus}
          session={session}
          onConnectSteam={onConnectSteam}
          onRefresh={onRefresh}
        />
      )}

      <div className="profile-links">
        <a href={privacyPaths[t.languageCode.toUpperCase() as Language]}>{t.privacyPolicy}</a>
        <DeleteAccount t={t} authenticated={session.authenticated} onDeleted={onDeleted} />
      </div>
    </div>
  );
}

export default ProfilePage;
