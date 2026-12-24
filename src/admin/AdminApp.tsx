import { clipLimitText } from "../clipLimit";
import { WebApp } from "../telegramWebApp";
import { Activity, RefreshCw, TriangleAlert, Users } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useState, type ReactNode } from "react";
import { TelegramRequestError } from "../telegramRequest";
import { useLoad } from "../useLoad";
import { adminApi, type FailedClip, type Overview, type User } from "./api";
import { DayBars } from "./DayBars";
import { ago, agoFrom, errorName, gigabytes, momentName } from "./format";

type Tab = "state" | "problems" | "users";

const tabs = [
  { id: "state", label: "Holat", icon: Activity },
  { id: "problems", label: "Xatolar", icon: TriangleAlert },
  { id: "users", label: "Odamlar", icon: Users },
] as const;

// These need Telegram 6.1; older apps only print a warning.
const hasModernTelegram = () => WebApp.isVersionAtLeast?.("6.1") ?? false;

function feel(kind: "success" | "error") {
  if (hasModernTelegram()) WebApp.HapticFeedback.notificationOccurred(kind);
}

function Failure({ code, onRetry }: { code: string; onRetry: () => void }) {
  const access: Record<string, string> = {
    telegram_sign_in_required: "Kirish muddati tugadi. Panelni yoping va botdan qayta oching.",
    not_an_admin: "Bu panel faqat FRAGSCOPE egasi uchun.",
    admin_panel_not_configured: "Panel serverda hali yoqilmagan.",
  };
  return (
    <div className="message" role="alert">
      <p>{access[code] ?? (code === "network" ? errorName(code) : "Ma’lumotni yuklab bo‘lmadi.")}</p>
      {!access[code] && <button type="button" onClick={onRetry}>Qayta urinish</button>}
    </div>
  );
}

function Page({ title, loading, reload, children }: {
  title: string;
  loading: boolean;
  reload: () => void;
  children: ReactNode;
}) {
  return (
    <main aria-busy={loading}>
      <div className="page-title">
        <h1>{title}</h1>
        <button type="button" className="reload" onClick={reload} aria-label="Yangilash">
          <RefreshCw size={20} className={loading ? "is-turning" : ""} aria-hidden="true" />
        </button>
      </div>
      {children}
    </main>
  );
}

function warnings(overview: Overview): string[] {
  const list: string[] = [];
  if (overview.errorsToday > 0) list.push(`24 soatda ${overview.errorsToday} ta xato bo‘ldi.`);
  if (overview.oldestRenderMinutes !== null && overview.oldestRenderMinutes >= 15) {
    list.push(`Klip ${overview.oldestRenderMinutes} daqiqadan beri kutmoqda. Klip yozadigan kompyuter ishlayaptimi?`);
  }
  return list;
}

function StatePage({ onProblems }: { onProblems: () => void }) {
  const { data, error, loading, reload } = useLoad(adminApi.overview);
  const overview = data?.overview;
  const alerts = overview ? warnings(overview) : [];
  return (
    <Page title="Holat" loading={loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {data && overview && (
        <>
          {alerts.length > 0 ? (
            <button type="button" className="health has-problem" onClick={onProblems}>
              {alerts.map((text) => <span key={text}>{text}</span>)}
              <em>Xatolarni ko‘rish</em>
            </button>
          ) : (
            <p className="health">Hammasi joyida. 24 soatda xato bo‘lmadi.</p>
          )}

          <DayBars
            title="Odamlar"
            total={overview.users}
            days={data.days.map((item) => ({ day: item.day, value: item.users }))}
          />
          <DayBars
            title="Tahlil qilingan matchlar"
            total={overview.matches}
            days={data.days.map((item) => ({ day: item.day, value: item.matches }))}
          />
          <DayBars
            title="Tayyor kliplar"
            total={overview.clips}
            days={data.days.map((item) => ({ day: item.day, value: item.clips }))}
          />

          <h2 className="group-title">Hozir navbatda</h2>
          <dl className="facts">
            <div><dt>Demo</dt><dd>{overview.demosWaiting}</dd></div>
            <div><dt>Klip</dt><dd>{overview.rendersWaiting}</dd></div>
            <div><dt>Telegram’ga yuborish</dt><dd>{overview.deliveriesWaiting}</dd></div>
          </dl>

          <h2 className="group-title">Bot va xotira</h2>
          <dl className="facts">
            <div><dt>Botni ochgan</dt><dd>{overview.botUsers}</dd></div>
            <div><dt>Akkauntini ulagan</dt><dd>{overview.botLinked}</dd></div>
            <div><dt>Botni bloklagan</dt><dd>{overview.botBlocked}</dd></div>
            <div><dt>Videolar hajmi</dt><dd>{gigabytes(overview.storageBytes)}</dd></div>
          </dl>
        </>
      )}
    </Page>
  );
}

function FailedClipRow({ clip, showOwner }: { clip: FailedClip; showOwner: boolean }) {
  const [state, setState] = useState<"idle" | "sending" | "queued">("idle");
  const [error, setError] = useState<string | null>(null);
  const retry = async () => {
    setState("sending");
    setError(null);
    try {
      await adminApi.retryClip(clip.id);
      setState("queued");
      feel("success");
    } catch (reason) {
      setError(errorName(reason instanceof TelegramRequestError ? reason.code : null));
      setState("idle");
      feel("error");
    }
  };
  const map = clip.mapName?.replace(/^(de|cs|ar)_/, "");
  return (
    <li>
      <div>
        <strong>{momentName(clip.momentType)}</strong>
        <span className="place">
          {map && <span className="map">{map}, </span>}{clip.roundNumber}-raund
        </span>
        {showOwner && <p>{clip.userName ?? "Ismsiz foydalanuvchi"}, {agoFrom(clip.failedAt)}</p>}
        <p className={error ? "is-error" : ""} role={error ? "alert" : undefined}>
          {error ?? errorName(clip.errorCode)}
        </p>
      </div>
      {state === "queued"
        ? <span className="done" role="status">Navbatda</span>
        : clip.errorCode !== "demo_expired" && (
          <button type="button" onClick={retry} disabled={state === "sending"}>
            {state === "sending" ? "Yuborilmoqda" : "Qayta yozish"}
          </button>
        )}
    </li>
  );
}

function ProblemsPage() {
  const { data, error, loading, reload } = useLoad(adminApi.problems);
  return (
    <Page title="Xatolar" loading={loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {data && (
        <>
          <h2 className="group-title">Yozilmagan kliplar</h2>
          {data.clips.length > 0
            ? (
              <ul className="clips">
                {data.clips.map((clip) => <FailedClipRow key={clip.id} clip={clip} showOwner />)}
              </ul>
            )
            : <p className="empty">Yozilmay qolgan klip yo‘q.</p>}

          <h2 className="group-title">Oxirgi 7 kundagi xatolar</h2>
          {data.errors.length > 0
            ? (
              <ul className="errors">
                {data.errors.map((item) => (
                  <li key={`${item.stage}${item.code}`}>
                    <strong>{item.stage}</strong>
                    <span>{item.count} marta</span>
                    <p>{errorName(item.code)}</p>
                    <p>Oxirgisi {ago(item.minutesAgo)}</p>
                  </li>
                ))}
              </ul>
            )
            : <p className="empty">Xato yo‘q.</p>}
        </>
      )}
    </Page>
  );
}

const userName = (user: User) => user.steamName ?? user.telegramName ?? "Ismsiz foydalanuvchi";

function UsersPage({ onOpen }: { onOpen: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const query = useDeferredValue(search.trim());
  const load = useCallback(
    async (signal: AbortSignal) => {
      // Waits until typing stops; every new letter cancels the previous wait.
      await new Promise((resolve) => setTimeout(resolve, query ? 300 : 0));
      signal.throwIfAborted();
      return adminApi.users(query, page, signal);
    },
    [query, page],
  );
  const { data, error, loading, reload } = useLoad(load);
  return (
    <Page title="Odamlar" loading={loading} reload={reload}>
      <input
        type="search"
        value={search}
        maxLength={100}
        placeholder="Ism yoki Steam ID"
        aria-label="Ism yoki Steam ID bo‘yicha qidirish"
        onChange={(event) => {
          setSearch(event.target.value);
          setPage(0);
        }}
      />
      {error && <Failure code={error} onRetry={reload} />}
      {data && (data.users.length > 0
        ? (
          <ul className="users">
            {data.users.map((user) => (
              <li key={user.id}>
                <button type="button" onClick={() => onOpen(user.id)}>
                  <strong>{userName(user)}</strong>
                  <span>{user.matches} match, {user.clips} klip</span>
                  <span>
                    {user.lastMatchAt
                      ? `Oxirgi match ${agoFrom(user.lastMatchAt)}`
                      : `Match yo‘q, qo‘shilgan: ${agoFrom(user.createdAt)}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
        : <p className="empty">{query ? "Hech kim topilmadi." : "Hali hech kim yo‘q."}</p>)}
      {data && (page > 0 || data.hasNext) && (
        <div className="pages">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Oldingi</button>
          <button type="button" disabled={!data.hasNext} onClick={() => setPage(page + 1)}>Keyingi</button>
        </div>
      )}
    </Page>
  );
}

function UserPage({ id }: { id: string }) {
  const load = useCallback((signal: AbortSignal) => adminApi.user(id, signal), [id]);
  const { data, error, loading, reload } = useLoad(load);
  const user = data?.user;
  return (
    <Page title={user ? userName(user) : "Foydalanuvchi"} loading={loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {user && (
        <>
          <dl className="facts">
            <div><dt>Qo‘shilgan</dt><dd>{agoFrom(user.createdAt)}</dd></div>
            <div><dt>Steam ID</dt><dd className="selectable">{user.steamId ?? "ulanmagan"}</dd></div>
            <div><dt>Match kodlari</dt><dd>{user.codesSaved ? "kiritilgan" : "kiritilmagan"}</dd></div>
            {user.lastSyncedAt && (
              <div><dt>Matchlar tekshirilgan</dt><dd>{agoFrom(user.lastSyncedAt)}</dd></div>
            )}
            <div>
              <dt>Telegram</dt>
              <dd>{user.telegramLinked ? user.telegramName ?? "ulangan" : "ulanmagan"}</dd>
            </div>
            <div><dt>Tarif</dt><dd>{user.plan ?? "yo‘q"}</dd></div>
            <div>
              <dt>Shu oydagi kliplar</dt>
              <dd>{user.clipsUsed}{user.clipLimit !== null && ` / ${clipLimitText(user.clipLimit)}`}</dd>
            </div>
            <div><dt>Matchlar</dt><dd>{user.matches}</dd></div>
            <div><dt>Kliplar</dt><dd>{user.clips}</dd></div>
            <div><dt>Videolar hajmi</dt><dd>{gigabytes(user.storageBytes)}</dd></div>
          </dl>
          {user.syncError && (
            <p className="health has-problem">Match topishda xato. {errorName(user.syncError)}</p>
          )}
          {user.failedClips.length > 0 && (
            <>
              <h2 className="group-title">Yozilmagan kliplar</h2>
              <ul className="clips">
                {user.failedClips.map((clip) =>
                  <FailedClipRow key={clip.id} clip={clip} showOwner={false} />)}
              </ul>
            </>
          )}
        </>
      )}
    </Page>
  );
}

export function AdminApp() {
  const [tab, setTab] = useState<Tab>("state");
  const [userId, setUserId] = useState<string | null>(null);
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

  useEffect(() => { window.scrollTo(0, 0); }, [tab, userId]);

  if (!WebApp.initData) {
    return (
      <main>
        <div className="message">
          <p>Bu panel faqat Telegram ichida ochiladi. Botga /admin yuboring.</p>
        </div>
      </main>
    );
  }
  return (
    <>
      {userId
        ? (
          <>
            {!telegramBack && (
              <button type="button" className="back" onClick={() => setUserId(null)}>Orqaga</button>
            )}
            <UserPage id={userId} />
          </>
        )
        : tab === "state" ? <StatePage onProblems={() => setTab("problems")} />
        : tab === "problems" ? <ProblemsPage />
        : null}
      {/* Stays mounted, so the search is still there after closing a person. */}
      <div hidden={tab !== "users" || userId !== null}>
        {(tab === "users" || userId) && <UsersPage onOpen={setUserId} />}
      </div>
      <nav aria-label="Bo‘limlar">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-current={tab === id ? "page" : undefined}
            onClick={() => {
              setUserId(null);
              setTab(id);
            }}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
    </>
  );
}
