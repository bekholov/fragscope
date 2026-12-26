import { useEffect, useState } from "react";
import { Copy, Send } from "lucide-react";
import {
  clipsPerFriend,
  friendsPerMonth,
  friendsText,
  inviteShareUrl,
} from "../../../backend/src/statistics/friendsText";
import type { AppLanguage } from "../../miniapp/api";
import type { Invite } from "../../statistics/api";
import { WebApp } from "../../telegramWebApp";
import "./invite.css";

/** What a friend brings, and the link to send them. */
function InviteCard({ language, load, mascot }: {
  language: AppLanguage;
  load: () => Promise<Invite>;
  mascot: string;
}) {
  const t = friendsText[language];
  const [invite, setInvite] = useState<Invite | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    void load().then((result) => {
      if (active) setInvite(result);
    }).catch(() => {});
    return () => { active = false; };
  }, [load]);
  // Without a personal link there is nothing to send.
  if (!invite) return null;

  const share = inviteShareUrl(invite.url, language);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.url);
      setCopied(true);
    } catch {
      // The address is on the card and can be selected by hand.
    }
  };

  return (
    <section className="invite">
      <h2>
        <span>{t.inviteTitle}</span>
        <strong>{t.inviteReward.replace("{n}", String(clipsPerFriend))}</strong>
      </h2>
      <img src={mascot} alt="" width={138} height={120} />
      <p>{t.inviteTextLong.replace("{n}", String(clipsPerFriend))}</p>
      <div className="invite-actions">
        <a
          href={share}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => {
            // Inside Telegram a plain link would open the browser.
            if (!WebApp.initData || !WebApp.isVersionAtLeast?.("6.1")) return;
            event.preventDefault();
            WebApp.openTelegramLink(share);
          }}
        >
          <Send size={18} aria-hidden="true" /> {t.inviteSend}
        </a>
        <button type="button" onClick={() => void copy()}>
          <Copy size={18} aria-hidden="true" />
          <span aria-live="polite">{copied ? t.inviteCopied : t.inviteCopy}</span>
        </button>
      </div>
      <p className="invite-link">{invite.url}</p>
      {invite.joined > 0 ? (
        <p className="invite-counts">
          {t.inviteCounts.replace("{joined}", String(invite.joined))
            .replace("{clips}", String(invite.rewarded * clipsPerFriend))}
        </p>
      ) : null}
      <small>{t.inviteLimit.replace("{n}", String(friendsPerMonth))}</small>
    </section>
  );
}

export default InviteCard;
