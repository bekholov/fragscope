import { useEffect, useState } from "react";
import {
  getSteamCs2Statistics,
  type SteamCs2Statistics,
} from "./api";

export type SteamStatisticsStatus =
  | "loading"
  | "ready"
  | "empty"
  | "error"
  | "disconnected";

export function useSteamStatistics(enabled: boolean) {
  const [status, setStatus] = useState<SteamStatisticsStatus>(
    enabled ? "loading" : "disconnected",
  );
  const [data, setData] = useState<SteamCs2Statistics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    async function load() {
      setStatus("loading");
      setError(null);
      try {
        const result = await getSteamCs2Statistics();
        if (cancelled) return;
        setData(result.linked ? result.data : null);
        setStatus(result.linked ? "ready" : "empty");
      } catch (loadError) {
        if (cancelled) return;
        if (
          loadError instanceof Error &&
          loadError.message === "AUTHENTICATION_REQUIRED"
        ) {
          setData(null);
          setStatus("disconnected");
        } else {
          setStatus("error");
          setError(
            loadError instanceof Error
              ? loadError.message
              : "STEAM_STATISTICS_UNAVAILABLE",
          );
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [enabled, refreshVersion]);

  return {
    status: enabled ? status : "disconnected",
    data: enabled ? data : null,
    error: enabled ? error : null,
    refresh: () => setRefreshVersion((version) => version + 1),
  };
}
