import { useCallback, useDeferredValue, useState } from "react";
import { clipLimitText } from "../clipLimit";
import { useLoad } from "../useLoad";
import { adminApi, type User, type UserDetail } from "./api";
import { agoFrom, errorName, gigabytes } from "./format";
import { ConfirmButton, Failure, Page } from "./parts";
import { ProblemList } from "./ProblemList";
import { useAction } from "./useAction";

const userName = (user: User) => user.steamName ?? user.telegramName ?? "Ismsiz foydalanuvchi";

export function UsersPage({ onOpen }: { onOpen: (id: string) => void }) {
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
                  <span>
                    {user.blocked && <b>Bloklangan, </b>}
                    {user.matches} match, {user.clips} klip
                  </span>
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
                  {item.name}, oyiga {clipLimitText(item.clips)} klip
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
