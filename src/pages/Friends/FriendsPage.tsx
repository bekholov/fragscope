import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import {
  friendsNotes,
  friendsText,
  metricLabels,
  metricText,
  steamPrivacyUrl,
  type FriendsText,
} from "../../../backend/src/statistics/friendsText";
import InviteCard from "../../components/invite/InviteCard";
import { pepper } from "../../components/moments/pepper";
import type { AppLanguage } from "../../miniapp/api";
import type { Friend, FriendList, FriendPlayer, Invite } from "../../statistics/api";
import "./friends.css";

/** The site and the mini app ask the server in different ways. */
export type FriendsApi = {
  friends: () => Promise<FriendList>;
  invite: () => Promise<Invite>;
  /** Shares the comparison; true when the picture went to the bot's chat. */
  picture: (friend: Friend, language: AppLanguage) => Promise<boolean>;
  picturesGoToChat: boolean;
};

const initial = (name: string | null): string =>
  ([...(name ?? "")].find((sign) => /[\p{L}\p{N}]/u.test(sign)) ?? "?").toUpperCase();

const Pepper = ({ className }: { className: string }) => (
  <svg className={`friends-pepper ${className}`} viewBox="-18 -34 38 52" aria-hidden="true">
    <path fill="currentColor" fillRule="evenodd" d={pepper} />
  </svg>
);

const Face = ({ name, avatarUrl }: { name: string | null; avatarUrl?: string | null }) =>
  avatarUrl ? <img src={avatarUrl} alt="" /> : initial(name);

function Fighter({ t, name, label, avatarUrl, player, side }: {
  t: FriendsText;
  name: string | null;
  label: string;
  avatarUrl?: string | null;
  player?: FriendPlayer;
  side: "you" | "friend";
}) {
  return (
    <div className={`duel-player is-${side}`}>
      <span className={`friends-face${player ? "" : " is-empty"}`} aria-hidden="true">
        {player || side === "you" ? <Face name={name} avatarUrl={avatarUrl} /> : "?"}
      </span>
      <b>{label}</b>
      {player ? (
        <>
          <span className="duel-peppers" aria-hidden="true">
            {Array.from({ length: t.friendsLevels.length }, (_, index) => (
              <Pepper key={index} className={index < player.level ? `is-${side}` : ""} />
            ))}
          </span>
          <strong>{t.friendsLevels[player.level - 1]}</strong>
          <small>{t.friendsMatches.replace("{n}", String(player.matches))}</small>
        </>
      ) : null}
    </div>
  );
}

function Comparison({ t, friend, language, api }: {
  t: FriendsText;
  friend: Friend;
  language: AppLanguage;
  api: FriendsApi;
}) {
  const [picture, setPicture] = useState<"idle" | "working" | "error" | "sent">("idle");
  const name = friend.name ?? t.friendsNoName;
  const share = async () => {
    setPicture("working");
    try {
      setPicture(await api.picture(friend, language) ? "sent" : "idle");
    } catch {
      setPicture("error");
    }
  };

  return (
    <div className="friends-table">
      <table>
        <thead>
          <tr><th>{t.friendsYou}</th><th>{t.friendsMetric}</th><th>{name}</th></tr>
        </thead>
        <tbody>
          {friend.comparison.rows.map(({ metric, you, friend: theirs, winner }) => (
            <tr key={metric}>
              <td className={winner === "you" ? "is-best" : ""}>
                {winner === "you" ? <Pepper className="is-you" /> : null}
                {metricText(metric, you)}
              </td>
              <th scope="row">{t[metricLabels[metric]]}</th>
              <td className={winner === "friend" ? "is-best" : ""}>
                {metricText(metric, theirs)}
                {winner === "friend" ? <Pepper className="is-friend" /> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="friends-together">
        {friend.source === "steam" ? t.friendsSteamSince : (
          <>
            {t.friendsSince}{" "}
            {t.friendsTogether.replace("{n}", String(friend.matches))
              .replace("{wins}", String(friend.wins))}.
          </>
        )}
      </p>
      <button
        type="button"
        className="moment-main"
        disabled={picture === "working"}
        onClick={() => void share()}
      >
        <Send size={17} aria-hidden="true" />
        {picture === "working"
          ? t.friendsPictureWorking
          : api.picturesGoToChat ? t.friendsToChat : t.friendsPicture}
      </button>
      {picture === "sent" ? <p className="friends-sent" role="status">{t.friendsInChat}</p> : null}
      {picture === "error" ? <p className="friends-error" role="alert">{t.friendsPictureError}</p> : null}
    </div>
  );
}

/** With more friends than this, a search field helps. */
const searchFrom = 8;

function FriendsPage({ language, api, mascot, yourName, yourAvatar }: {
  language: AppLanguage;
  api: FriendsApi;
  mascot: string;
  yourName: string | null;
  yourAvatar?: string | null;
}) {
  const t = friendsText[language];
  const [state, setState] = useState<
    { status: "loading" | "error" } | ({ status: "ready" } & FriendList)
  >({ status: "loading" });
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const load = useCallback(() => api.friends().then(
    (list) => setState({ status: "ready", ...list }),
    () => setState({ status: "error" }),
  ), [api]);
  useEffect(() => { void load(); }, [load]);

  const friends = state.status === "ready" ? state.friends : [];
  const note = state.status === "ready" ? state.note : null;
  const wanted = search.trim().toLowerCase();
  const found = friends.filter(({ name }) =>
    (name ?? t.friendsNoName).toLowerCase().includes(wanted));
  const open = friends.find((friend) => friend.steamId === chosen) ?? friends[0];
  const comparison = open?.comparison;

  return (
    <div className="dash friends">
      <section className="friends-duel">
        <header>
          <h1>{t.friendsTitle}</h1>
          <p>{t.friendsText}</p>
        </header>
        <div className="duel-players">
          <Fighter
            t={t}
            side="you"
            name={comparison?.you.name ?? yourName}
            label={t.friendsYou}
            avatarUrl={yourAvatar}
            player={comparison?.you}
          />
          {comparison ? (
            <p className="duel-score">
              <span className="is-you">{comparison.you.score}</span>
              <i aria-hidden="true">:</i>
              <span className="is-friend">{comparison.friend.score}</span>
            </p>
          ) : <p className="duel-versus" aria-hidden="true">VS</p>}
          <Fighter
            t={t}
            side="friend"
            name={open?.name ?? null}
            label={open?.name ?? t.friendsNoName}
            avatarUrl={open?.avatarUrl}
            player={comparison?.friend}
          />
        </div>
        {state.status === "loading" ? (
          <p className="duel-note" role="status">{t.friendsLoading}</p>
        ) : state.status === "error" ? (
          <p className="duel-note" role="alert">
            {t.friendsError}{" "}
            <button type="button" className="text-button" onClick={() => void load()}>
              {t.friendsRetry}
            </button>
          </p>
        ) : !open && !note ? <p className="duel-note">{t.friendsEmpty}</p> : null}
        {note ? (
          <div className="friends-note">
            <p>{t[friendsNotes[note]]}</p>
            {note === "unavailable" ? null : (
              <a href={steamPrivacyUrl} target="_blank" rel="noreferrer">{t.friendsOpenSteam}</a>
            )}
          </div>
        ) : null}
        {friends.length > searchFrom ? (
          <input
            className="friends-search"
            type="search"
            value={search}
            placeholder={t.friendsSearch}
            aria-label={t.friendsSearch}
            onChange={(event) => setSearch(event.target.value)}
          />
        ) : null}
        {friends.length > 1 ? (
          <div className="friends-list" role="group" aria-label={t.friendsTitle}>
            {found.length === 0 ? <p>{t.friendsNobody}</p> : null}
            {found.map((friend) => (
              <button
                key={friend.steamId}
                type="button"
                aria-pressed={friend === open}
                onClick={() => setChosen(friend.steamId)}
              >
                <span className="friends-chip" aria-hidden="true">
                  <Face name={friend.name} avatarUrl={friend.avatarUrl} />
                </span>
                <span>{friend.name ?? t.friendsNoName}</span>
              </button>
            ))}
          </div>
        ) : null}
        {open ? (
          <Comparison key={open.steamId} t={t} friend={open} language={language} api={api} />
        ) : null}
      </section>

      <InviteCard language={language} load={api.invite} mascot={mascot} />
    </div>
  );
}

export default FriendsPage;
