import { useState } from "react";
import { TelegramRequestError } from "../telegramRequest";
import { WebApp } from "../telegramWebApp";
import { errorName } from "./format";

// These need Telegram 6.1; older apps only print a warning.
export const hasModernTelegram = () =>
  Boolean(WebApp.initData) && (WebApp.isVersionAtLeast?.("6.1") ?? false);

/** Runs one action at a time and keeps the reason when it did not work. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    let worked = true;
    try {
      await action();
    } catch (reason) {
      worked = false;
      setError(errorName(reason instanceof TelegramRequestError ? reason.code : null));
    }
    setBusy(false);
    if (hasModernTelegram()) {
      WebApp.HapticFeedback.notificationOccurred(worked ? "success" : "error");
    }
    return worked;
  };
  return { busy, error, run };
}
