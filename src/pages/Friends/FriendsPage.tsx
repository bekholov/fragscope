import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import {
  friendsText,
  metricLabels,
  metricText,
  type FriendsText,
} from "../../../backend/src/statistics/friendsText";
import InviteCard from "../../components/invite/InviteCard";
import { pepper } from "../../components/moments/pepper";
import type { AppLanguage } from "../../miniapp/api";
import type { Friend, Invite } from "../../statistics/api";
import "./friends.css";

/** The site and the mini app ask the server in different ways. */
export type FriendsApi = {
  friends: () => Promise<{ friends: Friend[]; matchesToCompare: number }>;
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

const Face = ({ name, side }: { name: string | null; side: "you" | "friend" }) => (
  <span className={`friends-face is-${side}`} aria-hidden="true">{initial(name)}</span>
);

function Comparison({ t, friend, language, api }: {
  t: FriendsText;
  friend: Friend;
  language: AppLanguage;
  api: FriendsApi;
}) {
  const [picture, setPicture] = useState<"idle" | "working" | "error" | "sent">("idle");
  const { comparison } = friend;
  if (!comparison) return null;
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
    <section className="friends-duel">
      <div className="friends-score">
        <div><Face name={comparison.yourName} side="you" /><b>{t.friendsYou}</b></div>
        <p>
          <span className="is-you">{comparison.you}</span>
          <i aria-hidden="true">:</i>
          <span className="is-friend">{comparison.friend}</span>
        </p>
        <div><Face name={friend.name} side="friend" /><b>{name}</b></div>
      </div>
      <table>
        <thead>
          <tr><th>{t.friendsYou}</th><th>{t.friendsMetric}</th><th>{name}</th></tr>
        </thead>
        <tbody>
          {comparison.rows.map(({ metric, you, friend: theirs, winner }) => (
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
        {t.friendsTogether.replace("{n}", String(friend.matches))
          .replace("{wins}", String(friend.wins))}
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
    </section>
  );
}

function FriendsPage({ language, api, mascot }: {
  language: AppLanguage;
  api: FriendsApi;
  mascot: string;
}) {
  const t = friendsText[language];
  const [state, setState] = useState<
    { status: "loading" | "error" } | { status: "ready"; friends: Friend[]; needed: number }
  >({ status: "loading" });
  const [chosen, setChosen] = useState<string | null>(null);
  const load = useCallback(() => api.friends().then(
    ({ friends, matchesToCompare }) =>
      setState({ status: "ready", friends, needed: matchesToCompare }),
    () => setState({ status: "error" }),
  ), [api]);
  useEffect(() => { void load(); }, [load]);

  const friends = state.status === "ready" ? state.friends : [];
  const compared = friends.filter((friend) => friend.comparison !== null);
  const waiting = friends.filter((friend) => friend.comparison === null);
  const open = compared.find((friend) => friend.steamId === chosen) ?? compared[0];

  return (
    <div className="dash friends">
      <header className="dash-head">
        <h1>{t.friendsTitle}</h1>
        <p>{t.friendsText}</p>
      </header>

      {state.status === "loading" ? (
        <p className="dash-empty" role="status">{t.friendsLoading}</p>
      ) : state.status === "error" ? (
        <div className="inline-alert" role="alert">
          {t.friendsError}{" "}
          <button type="button" className="text-button" onClick={() => void load()}>
            {t.friendsRetry}
          </button>
        </div>
      ) : state.status === "ready" && state.friends.length === 0 ? (
        <div className="dash-empty">
          {t.friendsEmpty}
        </div>
      ) : null}

      {compared.length > 1 ? (
        <div className="friends-list" role="group" aria-label={t.friendsTitle}>
          {compared.map((friend) => (
            <button
              key={friend.steamId}
              type="button"
              aria-pressed={friend === open}
              onClick={() => setChosen(friend.steamId)}
            >
              <Face name={friend.name} side="friend" />
              <span>
                {friend.name ?? t.friendsNoName}
                <small>{t.friendsMatches.replace("{n}", String(friend.matches))}</small>
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {open ? (
        <Comparison key={open.steamId} t={t} friend={open} language={language} api={api} />
      ) : null}

      <InviteCard language={language} load={api.invite} mascot={mascot} />

      {waiting.length > 0 && state.status === "ready" ? (
        <section className="dash-section">
          <h2>{t.friendsWaiting}</h2>
          <p className="friends-lead">
            {t.friendsWaitingText.replace("{n}", String(state.needed))}
          </p>
          <ul className="friends-waiting">
            {waiting.map((friend) => (
              <li key={friend.steamId}>
                <Face name={friend.name} side="friend" />
                <span>
                  {friend.name ?? t.friendsNoName}
                  <small>
                    {t.friendsMore.replace("{n}", String(state.needed - friend.matches))}
                  </small>
                </span>
                <span className="friends-steps" aria-hidden="true">
                  {Array.from({ length: state.needed }, (_, index) => (
                    <Pepper key={index} className={index < friend.matches ? "is-friend" : ""} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default FriendsPage;
