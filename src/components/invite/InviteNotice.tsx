import { useSyncExternalStore } from "react";
import { friendsText } from "../../../backend/src/statistics/friendsText";
import { wasInvited } from "../../invite";
import type { AppLanguage } from "../../miniapp/api";
import "./invite.css";

const never = () => () => {};

/** Greets those who came by a friend's link; the pre-rendered page has none. */
function InviteNotice({ language }: { language: AppLanguage }) {
  const invited = useSyncExternalStore(never, wasInvited, () => false);
  return invited ? <p className="invite-notice">{friendsText[language].inviteWelcome}</p> : null;
}

export default InviteNotice;
