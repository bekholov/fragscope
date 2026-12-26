import { Activity, ScrollText, SlidersHorizontal, TriangleAlert, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { WebApp } from "../telegramWebApp";
import { useLoad } from "../useLoad";
import { adminApi } from "./api";
import { LogPage } from "./LogPage";
import { ProblemsPage } from "./ProblemsPage";
import { SettingsPage } from "./SettingsPage";
import { StatePage } from "./StatePage";
import { hasModernTelegram } from "./useAction";
import { UserPage, UsersPage } from "./UsersPage";

const tabs = [
  { id: "state", label: "Holat", icon: Activity },
  { id: "problems", label: "Muammolar", icon: TriangleAlert },
  { id: "users", label: "Odamlar", icon: Users },
  { id: "settings", label: "Sozlamalar", icon: SlidersHorizontal },
  { id: "log", label: "Jurnal", icon: ScrollText },
] as const;

type Tab = (typeof tabs)[number]["id"];

export function AdminApp() {
  const [tab, setTab] = useState<Tab>("state");
  const [userId, setUserId] = useState<string | null>(null);
  const overview = useLoad(adminApi.overview);
  const problems = useLoad(adminApi.problems);
  const { reload: reloadProblems } = problems;
  const problemCount = problems.data?.problems.length ?? 0;
  // Telegram's own back arrow; without one the page draws its button.
  const telegramBack = hasModernTelegram();

  useEffect(() => {
    if (!telegramBack || !userId) return;
    const back = () => setUserId(null);
    WebApp.BackButton.onClick(back);
    WebApp.BackButton.show();
    return () => {
      WebApp.BackButton.offClick(back);
      WebApp.BackButton.hide();
    };
  }, [telegramBack, userId]);

  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [tab, userId]);

  return (
    <>
      <nav aria-label="Bo‘limlar">
        {/* In Telegram the panel is a page of its own, with no site to go back to. */}
        <a className="admin-brand" href={WebApp.initData ? undefined : "/#dashboard"}>
          <img src="/favicon.svg" alt="" width={30} height={30} />ADMIN
        </a>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => {
              setUserId(null);
              setTab(id);
              if (id === "problems") reloadProblems();
            }}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
            {id === "problems" && problemCount > 0 && <b>{problemCount}</b>}
          </button>
        ))}
        {!WebApp.initData && <a href="/#dashboard">Saytga qaytish</a>}
      </nav>
      <div className="page">
        {userId
          ? (
            <>
              {!telegramBack && (
                <button type="button" className="back" onClick={() => setUserId(null)}>Orqaga</button>
              )}
              <UserPage key={userId} id={userId} />
            </>
          )
          : tab === "state" ? (
            <StatePage
              overview={overview}
              problems={problems}
              onOpenUser={setUserId}
              onAllProblems={() => setTab("problems")}
            />
          )
          : tab === "problems" ? <ProblemsPage problems={problems} onOpenUser={setUserId} />
          : tab === "settings" ? <SettingsPage />
          : tab === "log" ? <LogPage />
          : null}
        {/* Stays mounted, so the search is still there after closing a person. */}
        <div hidden={tab !== "users" || userId !== null}>
          {tab === "users" && <UsersPage onOpen={setUserId} />}
        </div>
      </div>
    </>
  );
}
