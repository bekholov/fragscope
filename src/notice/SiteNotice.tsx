import { useCallback } from "react";
import { apiBaseUrl } from "../telegramRequest";
import { useLoad } from "../useLoad";

type Notice = { uz: string; ru: string; en: string };

/** What the owner wrote for everyone in the admin panel, if anything. */
export function SiteNotice({ language }: { language: "uz" | "ru" | "en" }) {
  const { data } = useLoad(useCallback(async (signal: AbortSignal) => {
    const response = await fetch(`${apiBaseUrl}/api/notice`, { signal });
    if (!response.ok) return null;
    return (await response.json() as { notice: Notice | null }).notice;
  }, []));
  return data ? <p className="site-notice" role="status">{data[language]}</p> : null;
}
