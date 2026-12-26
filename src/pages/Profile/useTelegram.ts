import { useEffect, useState } from "react";
import { unlinkProvider } from "../../auth/api";
import type { Translations } from "../../i18n/types";
import {
  createTelegramLinkCode,
  getTelegramNotificationSettings,
  setTelegramClipNotifications,
  type TelegramLinkCode,
  type TelegramNotificationSettings,
} from "../../statistics/api";

/** The Telegram connection and whether finished clips go to the bot. */
export function useTelegram(
  t: Translations,
  accountLinked: boolean,
  onRefresh: () => Promise<void>,
) {
  const [settings, setSettings] =
    useState<TelegramNotificationSettings | null>(null);
  const [loadStatus, setLoadStatus] =
    useState<"loading" | "ready" | "error">("loading");
  const [settingsFor, setSettingsFor] =
    useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsError, setSettingsError] = useState(false);
  const [linkCode, setLinkCode] =
    useState<TelegramLinkCode | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const [unlinkError, setUnlinkError] = useState(false);
  const status = settingsFor === accountLinked ? loadStatus : "loading";

  useEffect(() => {
    let active = true;
    void getTelegramNotificationSettings().then((next) => {
      if (!active) return;
      setSettings(next);
      setSettingsFor(accountLinked);
      setLoadStatus("ready");
    }).catch(() => {
      if (active) {
        setSettingsFor(accountLinked);
        setLoadStatus("error");
      }
    });
    return () => { active = false; };
  }, [accountLinked]);

  const toggle = async () => {
    if (!settings) return;
    setBusy(true);
    setSettingsError(false);
    try {
      const next = await setTelegramClipNotifications(
        !settings.enabled,
      );
      setSettings(next);
      setLoadStatus("ready");
    } catch {
      setSettingsError(true);
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    setSettingsError(false);
    try {
      await onRefresh();
      const next = await getTelegramNotificationSettings();
      setSettings(next);
      setSettingsFor(next.linked);
      setLoadStatus("ready");
      if (next.linked) setLinkCode(null);
    } catch {
      setSettingsError(true);
      setLoadStatus("error");
    } finally {
      setBusy(false);
    }
  };

  const link = async () => {
    setLinkBusy(true);
    setLinkError(false);
    try {
      setLinkCode(await createTelegramLinkCode());
    } catch {
      setLinkError(true);
    } finally {
      setLinkBusy(false);
    }
  };

  const unlink = async () => {
    if (!window.confirm(t.telegramUnlinkConfirm)) return;
    setUnlinkBusy(true);
    setUnlinkError(false);
    try {
      await unlinkProvider("telegram");
      setLinkCode(null);
      await check();
    } catch {
      setUnlinkError(true);
    } finally {
      setUnlinkBusy(false);
    }
  };

  return {
    settings, status, busy, settingsError,
    linkCode, linkBusy, linkError, unlinkBusy, unlinkError,
    toggle, check, link, unlink,
  };
}
