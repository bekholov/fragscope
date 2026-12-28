import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import {
  getSteamMatchHistoryCredentialStatus,
  type AuthSessionResponse,
} from "../../auth/api";
import Achievements from "../../components/achievements/Achievements";
import SteamLoginPanel from "../../components/auth/SteamLoginPanel";
import SiteSaves from "../../components/saves/SiteSaves";
import SteamStatisticsSection from "../../components/dashboard/SteamStatisticsSection";
import Footer from "../../components/layout/Footer";
import FaceitSoon from "../../components/layout/FaceitSoon";
import MomentCard from "../../components/moments/MomentCard";
import type { Translations } from "../../i18n/types";
import type { SteamCs2Statistics } from "../../statistics/api";
import { gradeRank, momentGrade } from "../../statistics/momentGrade";
import { momentTitleKey } from "../../statistics/momentLabels";
import { useMoments } from "../../statistics/useMoments";
import type { NavigationId } from "../../types/navigation";

type SteamHomePageProps = {
  t: Translations;
  onNavigate: (id: NavigationId) => void;
  onConnectSteam: () => void;
  authStatus: "connecting" | "authenticated" | "disconnected" | "error";
  authSession: AuthSessionResponse;
  steamStatisticsStatus: "loading" | "ready" | "empty" | "error" | "disconnected";
  steamStatisticsData: SteamCs2Statistics | null;
  onRefreshSteamStatistics: () => void;
};

function SteamHomePage({
  t,
  onNavigate,
  onConnectSteam,
  authStatus,
  authSession,
  steamStatisticsStatus,
  steamStatisticsData,
  onRefreshSteamStatistics,
}: SteamHomePageProps) {
  const authenticated = authSession.authenticated;
  const accounts = authenticated ? authSession.user.accounts : [];
  const steam = accounts.find((account) => account.provider === "steam");
  const telegram = accounts.some((account) => account.provider === "telegram");
  const { status, moments, processing, aiCaster } = useMoments(authenticated);
  // Nothing is said about the codes until the server answers.
  const [codes, setCodes] = useState<"loading" | "saved" | "missing" | "unknown">("loading");

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    void getSteamMatchHistoryCredentialStatus().then((result) => {
      if (active) setCodes(result.configured ? "saved" : "missing");
    }).catch(() => {
      if (active) setCodes("unknown");
    });
    return () => { active = false; };
  }, [authenticated]);

  const rarest = [...moments].sort((left, right) =>
    gradeRank(momentGrade(right.moment_type, right.kill_count)) -
      gradeRank(momentGrade(left.moment_type, left.kill_count)) ||
    (right.score ?? -1) - (left.score ?? -1)
  );
  const ready = status === "ready";
  const stats = [
    {
      label: t.statMatches,
      value: ready
        // Recording a clip changes the job's status; the match stays analysed.
        ? processing.filter((item) => item.parsed_at !== null).length
        : "—",
    },
    { label: t.statMoments, value: ready ? moments.length : "—" },
    {
      label: t.statClips,
      value: ready
        ? moments.filter((moment) => moment.render_status === "completed").length
        : "—",
    },
    {
      label: t.statRarest,
      value: rarest[0] ? t[momentTitleKey[rarest[0].moment_type]] : "—",
    },
  ];
  const steps = [
    { title: t.setupSteam, text: t.setupSteamText, done: Boolean(steam) },
    { title: t.setupCodes, text: t.setupCodesText, done: codes !== "missing" },
    { title: t.setupTelegram, text: t.setupTelegramText, done: telegram },
  ];

  const settingUp = authenticated && codes !== "loading" && steps.some((step) => !step.done);

  return (
    <div className="dash">
      <header className="dash-head">
        <h1>
          {t.welcome}{steam?.display_name ? `, ${steam.display_name}` : ""}
        </h1>
        <p>{t.homeSubtitle}</p>
      </header>

      {authStatus === "disconnected" ? (
        <SteamLoginPanel
          t={t}
          authStatus={authStatus}
          authSession={authSession}
          onConnectSteam={onConnectSteam}
        />
      ) : null}

      {settingUp ? (
        <section className="dash-section">
          <h2>{t.setupTitle}</h2>
          <ol className="setup">
            {steps.map((step) => (
              <li key={step.title} className={step.done ? "done" : ""}>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
                {step.done ? (
                  <span><Check size={16} aria-hidden="true" />{t.setupDone}</span>
                ) : (
                  <button
                    type="button"
                    className="moment-main"
                    onClick={() => onNavigate("profile")}
                  >
                    {t.setupOpen}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {steam ? <SiteSaves language={t.languageCode} held={codes === "loading"} quiet={settingUp} /> : null}

      {authenticated ? (
        <dl className="dash-stats">
          {stats.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <section className="dash-section">
        <div className="dash-section-head">
          <h2>{t.rarestMoments}</h2>
          {rarest.length > 0 ? (
            <button
              type="button"
              className="text-button section-link is-short"
              onClick={() => onNavigate("clips")}
            >
              {t.viewAll}<ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {!authenticated ? (
          <p className="dash-empty">{t.homeSignIn}</p>
        ) : status === "loading" ? (
          <p className="dash-empty" role="status">{t.bestMomentsLoading}</p>
        ) : status === "error" ? (
          <div className="inline-alert" role="alert">{t.bestMomentsError}</div>
        ) : rarest.length > 0 ? (
          <div className="moment-grid">
            {rarest.slice(0, 3).map((moment) => (
              <MomentCard key={moment.moment_id} t={t} moment={moment} aiCaster={aiCaster} />
            ))}
          </div>
        ) : (
          <div className="dash-empty">
            <img src="/nishoncha.svg" alt="" width={144} height={136} />
            {t.homeNoMoments}
          </div>
        )}
      </section>

      {steam ? <Achievements language={t.languageCode} /> : null}

      <FaceitSoon t={t} />

      {authenticated ? (
        <SteamStatisticsSection
          t={t}
          status={steamStatisticsStatus}
          data={steamStatisticsData}
          onRefresh={onRefreshSteamStatistics}
          onConnectSteam={onConnectSteam}
        />
      ) : null}
      {authenticated ? <Footer t={t} /> : null}
    </div>
  );
}

export default SteamHomePage;
