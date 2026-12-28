import { ChevronRight, Search } from "lucide-react";
import { useCallback, useDeferredValue, useState } from "react";
import { limitText } from "../../backend/src/highlights/limitText";
import { clipLimitText } from "../clipLimit";
import { useLoad } from "../useLoad";
import { adminApi, type User, type UserDetail, type UserGroup } from "./api";
import { agoFrom, errorName } from "./format";
import { ConfirmButton, Failure, Page } from "./parts";
import { ProblemList } from "./ProblemList";
import { useAction } from "./useAction";

const userName = (user: User) => user.steamName ?? user.telegramName ?? "Ismsiz foydalanuvchi";

const groups: Array<{ id: UserGroup; label: string }> = [
  { id: "all", label: "Hammasi" },
  { id: "played", label: "Matchi bor" },
  { id: "waiting", label: "Matchi yo‘q" },
  { id: "blocked", label: "Bloklangan" },
];

/** What the person still has to do before a match can appear. */
function missingStep(user: User): string {
  if (!user.steamId) return "Steam ulanmagan";
  if (!user.codesSaved) return "Match kodlari kiritilmagan";
  return "Kodlari bor, match hali topilmagan";
}

function Avatar({ user }: { user: User }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="avatar" aria-hidden="true">
      {user.avatar && !broken
        ? <img src={user.avatar} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : (userName(user).match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase()}
    </span>
  );
}

export function UsersPage({ onOpen }: { onOpen: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<UserGroup>("all");
  const [page, setPage] = useState(0);
  const query = useDeferredValue(search.trim());
  const load = useCallback(
    async (signal: AbortSignal) => {
      // Waits until typing stops; every new letter cancels the previous wait.
      await new Promise((resolve) => setTimeout(resolve, query ? 300 : 0));
      signal.throwIfAborted();
      return adminApi.users(query, group, page, signal);
    },
    [query, group, page],
  );
  const { data, error, loading, reload } = useLoad(load);
  return (
    <Page title="Odamlar" count={data?.counts?.all} loading={loading} reload={reload}>
      <div className="search">
        <Search size={20} aria-hidden="true" />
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
      </div>
      {data?.counts && (
        <div className="groups" role="group" aria-label="Kimlar ko‘rinsin">
          {groups
            .filter(({ id }) => id !== "blocked" || group === id || data.counts!.blocked > 0)
            .map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={group === id}
                onClick={() => {
                  setGroup(id);
                  setPage(0);
                }}
              >
                {label} <b>{data.counts![id]}</b>
              </button>
            ))}
        </div>
      )}
      {error && <Failure code={error} onRetry={reload} />}
      {data && (data.users.length > 0
        ? (
          <ul className="users">
            {data.users.map((user) => (
              <li key={user.id}>
                <button type="button" onClick={() => onOpen(user.id)}>
                  <Avatar user={user} />
                  <span className="user-name">
                    <strong>{userName(user)}</strong>
                    <span>
                      {user.blocked && <b>Bloklangan. </b>}
                      {user.lastMatchAt
                        ? `Oxirgi match ${agoFrom(user.lastMatchAt)}`
                        : missingStep(user)}
                    </span>
                    <span>
                      Qo‘shilgan: {agoFrom(user.createdAt)}
                      {!user.telegramLinked && ", Telegramsiz"}
                    </span>
                  </span>
                  <span className={`user-count${user.matches ? "" : " is-none"}`}><b>{user.matches}</b> match</span>
                  <span className={`user-count${user.clips ? "" : " is-none"}`}><b>{user.clips}</b> klip</span>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )
        : <p className="empty">{query || group !== "all" ? "Hech kim topilmadi." : "Hali hech kim yo‘q."}</p>)}
      {data && (page > 0 || data.hasNext) && (
        <div className="pages">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Oldingi</button>
          <button type="button" disabled={!data.hasNext} onClick={() => setPage(page + 1)}>Keyingi</button>
        </div>
      )}
    </Page>
  );
}

function UserActions({ user, onChange }: { user: UserDetail; onChange: () => void }) {
  const { busy, error, run } = useAction();
  const [plan, setPlan] = useState(user.planCode ?? "");
  const act = (action: () => Promise<unknown>) =>
    void run(action).then((worked) => { if (worked) onChange(); });
  return (
    <section className="actions">
      <h2 className="group-title">Amallar</h2>
      <div>
        <p>Shu oyga qo‘shimcha klip</p>
        <div className="row-actions">
          {[1, 5, 10].map((count) => (
            <button
              key={count}
              type="button"
              className="quiet"
              disabled={busy}
              onClick={() => act(() => adminApi.addBonus(user.id, count))}
            >
              +{count}
            </button>
          ))}
        </div>
      </div>
      {user.plans.length > 1 && (
        <div>
          <label htmlFor="plan">Tarif</label>
          <div className="row-actions">
            <select id="plan" value={plan} onChange={(event) => setPlan(event.target.value)}>
              {!user.planCode && <option value="">tanlanmagan</option>}
              {user.plans.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}, {!item.days ? "oyiga" : item.days === 1 ? "kuniga" : `${item.days} kunda`}{" "}
                  {clipLimitText(item.clips)} klip
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy || !plan || plan === user.planCode}
              onClick={() => act(() => adminApi.setPlan(user.id, plan))}
            >
              Saqlash
            </button>
          </div>
        </div>
      )}
      <div>
        <p>
          {user.blocked
            ? "Bloklangan: saytga kira olmaydi, klip yarata olmaydi."
            : "Bloklansa, saytdan chiqariladi va klip yarata olmaydi."}
        </p>
        {user.blocked
          ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => act(() => adminApi.setBlocked(user.id, false))}
            >
              Blokdan chiqarish
            </button>
          )
          : (
            <ConfirmButton
              label="Bloklash"
              question="Bloklansinmi?"
              busy={busy}
              onConfirm={() => act(() => adminApi.setBlocked(user.id, true))}
            />
          )}
      </div>
      {error && <p className="is-error" role="alert">{error}</p>}
    </section>
  );
}

export function UserPage({ id }: { id: string }) {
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
              <dt>{limitText.uz.usage(user.clipDays ?? null)}</dt>
              <dd>{user.clipsUsed}{user.clipLimit !== null && ` / ${clipLimitText(user.clipLimit)}`}</dd>
            </div>
            <div><dt>Matchlar</dt><dd>{user.matches}</dd></div>
            <div><dt>Kliplar</dt><dd>{user.clips}</dd></div>
            <div><dt>Videolar hajmi</dt><dd>{limitText.uz.size(user.storageBytes)}</dd></div>
          </dl>
          {user.syncError && (
            <p className="health has-problem">Match topishda xato. {errorName(user.syncError)}</p>
          )}
          <UserActions key={user.planCode} user={user} onChange={reload} />
          {user.problems.length > 0 && (
            <>
              <h2 className="group-title">Muammolari</h2>
              <ProblemList problems={user.problems} />
            </>
          )}
        </>
      )}
    </Page>
  );
}
