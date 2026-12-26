import { useCallback, useEffect, useState } from "react";
import { Send } from "lucide-react";
import { pepper } from "../../components/moments/pepper";
import type { Translations } from "../../i18n/types";
import { telegramShareUrl } from "../../shareLink";
import {
  getFriends,
  getFriendsPicture,
  type Friend,
  type FriendMetric,
} from "../../statistics/api";
import { initial, metricText, splitFriends } from "../../statistics/friends";
import "./friends.css";

const metricLabel = {
  rating: "friendsRating", adr: "friendsAdr", kd: "friendsKd", kast: "friendsKast",
  headshots: "friendsHeadshots", openings: "friendsOpenings", clutches: "friendsClutches",
} as const satisfies Record<FriendMetric, keyof Translations>;

const Pepper = ({ className }: { className: string }) => (
  <svg className={`friends-pepper ${className}`} viewBox="-18 -34 38 52" aria-hidden="true">
    <path fill="currentColor" fillRule="evenodd" d={pepper} />
  </svg>
);

const Face = ({ name, side }: { name: string | null; side: "you" | "friend" }) => (
  <span className={`friends-face is-${side}`} aria-hidden="true">{initial(name)}</span>
);

/** The phone's own share sheet, or a saved file where there is none. */
async function sharePicture(friend: Friend, language: Translations["languageCode"]) {
  const file = new File(
    [await getFriendsPicture(friend.steamId, language)], "nishon.png", { type: "image/png" },
  );
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Some browsers forget the click while the picture loads: save it instead.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function Comparison({ t, friend }: { t: Translations; friend: Friend }) {
  const [picture, setPicture] = useState<"idle" | "working" | "error">("idle");
  const { comparison } = friend;
  if (!comparison) return null;
  const name = friend.name ?? t.friendsNoName;
  const share = async () => {
    setPicture("working");
    try {
      await sharePicture(friend, t.languageCode);
      setPicture("idle");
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
              <th scope="row">{t[metricLabel[metric]]}</th>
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
        {picture === "working" ? t.friendsPictureWorking : t.friendsPicture}
      </button>
      {picture === "error" ? <p className="friends-error" role="alert">{t.friendsPictureError}</p> : null}
    </section>
  );
}

function FriendsPage({ t }: { t: Translations }) {
  const [state, setState] = useState<
    { status: "loading" | "error" } | { status: "ready"; friends: Friend[]; needed: number }
  >({ status: "loading" });
  const [chosen, setChosen] = useState<string | null>(null);
  const load = useCallback(() => getFriends().then(
    ({ friends, matchesToCompare }) =>
      setState({ status: "ready", friends, needed: matchesToCompare }),
    () => setState({ status: "error" }),
  ), []);
  useEffect(() => { void load(); }, [load]);

  const { compared, waiting } = splitFriends(state.status === "ready" ? state.friends : []);
  const open = compared.find((friend) => friend.steamId === chosen) ?? compared[0];

  return (
    <div className="dash friends">
      <header className="dash-head">
        <h1>{t.friends}</h1>
        <p>{t.friendsText}</p>
      </header>

      {state.status === "loading" ? (
        <p className="dash-empty" role="status">{t.friendsLoading}</p>
      ) : state.status === "error" ? (
        <div className="inline-alert" role="alert">
          {t.friendsError}{" "}
          <button type="button" className="text-button" onClick={() => void load()}>
            {t.steamStatsRefresh}
          </button>
        </div>
      ) : state.status === "ready" && state.friends.length === 0 ? (
        <div className="dash-empty">
          <img src="/nishoncha.svg" alt="" width={144} height={136} />
          {t.friendsEmpty}
        </div>
      ) : null}

      {compared.length > 1 ? (
        <div className="friends-list" role="group" aria-label={t.friends}>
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
      {open ? <Comparison key={open.steamId} t={t} friend={open} /> : null}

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

      {state.status === "ready" ? (
        <a
          className="friends-invite"
          href={telegramShareUrl("/")}
          target="_blank"
          rel="noreferrer"
        >
          {t.friendsInvite}
        </a>
      ) : null}
    </div>
  );
}

export default FriendsPage;
