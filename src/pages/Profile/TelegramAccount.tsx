import type { AuthAccount } from "../../auth/api";
import ConnectionRow from "../../components/auth/ConnectionRow";
import { TelegramIcon } from "../../components/auth/providerIcons";
import type { Translations } from "../../i18n/types";
import type { useTelegram } from "./useTelegram";

type TelegramAccountProps = {
  t: Translations;
  account: AuthAccount | undefined;
  telegram: ReturnType<typeof useTelegram>;
};

function TelegramAccount({ t, account, telegram }: TelegramAccountProps) {
  const { settings, status, linkCode } = telegram;
  const row = { icon: <TelegramIcon />, title: t.telegramLinkTitle };
  if (status === "loading") return <ConnectionRow {...row} status={t.connecting} />;
  if (status === "error" || !settings) {
    return (
      <ConnectionRow {...row} status={t.telegramNotificationsLoadError} problem open>
        <button type="button" onClick={() => void telegram.check()} disabled={telegram.busy}>
          {t.steamMatchHistoryRetry}
        </button>
      </ConnectionRow>
    );
  }

  const failed = telegram.linkError || telegram.unlinkError;
  const notes = (
    <>
      {failed ? (
        <p className="profile-account-error" role="alert">{t.telegramLinkError}</p>
      ) : null}
      {!settings.botConfigured ? (
        <p className="profile-account-error">{t.telegramNotificationsBotUnavailable}</p>
      ) : null}
    </>
  );

  if (settings.linked) {
    return (
      <ConnectionRow {...row} status={account?.display_name ?? t.steamAccountLinked}>
        {account ? <p>{t.steamAccountLinked}<br />Telegram ID: {account.provider_user_id}</p> : null}
        {notes}
        <button
          type="button"
          onClick={() => void telegram.unlink()}
          disabled={telegram.unlinkBusy}
        >
          {telegram.unlinkBusy ? t.telegramUnlinking : t.telegramUnlink}
        </button>
      </ConnectionRow>
    );
  }

  return (
    <ConnectionRow {...row} status={t.steamAccountNotLinked} open>
      <p>{t.telegramLinkDescription}{linkCode ? "" : ` ${t.telegramLinkInstructions}`}</p>
      {linkCode ? (
        <>
          <a className="moment-main" href={linkCode.botUrl} target="_blank" rel="noreferrer">
            {t.telegramLinkOpenBot}
          </a>
          <p>{t.telegramLinkCommand} <code>/start {linkCode.code}</code></p>
          <p>
            {t.telegramLinkExpires}:{" "}
            {new Date(linkCode.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </p>
          <button type="button" onClick={() => void telegram.check()} disabled={telegram.busy}>
            {t.telegramLinkRefresh}
          </button>
        </>
      ) : (
        <button
          type="button"
          className="moment-main"
          onClick={() => void telegram.link()}
          disabled={telegram.linkBusy || !settings.botConfigured}
        >
          {telegram.linkBusy ? t.telegramLinkGenerating : t.telegramLinkCreateCode}
        </button>
      )}
      {notes}
    </ConnectionRow>
  );
}

export default TelegramAccount;
