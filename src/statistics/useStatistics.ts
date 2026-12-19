import { useEffect, useState } from "react";
import {
  getDashboardStatistics,
  syncStatistics,
  type DashboardStatistics,
} from "./api";

export type StatisticsState =
  | "loading"
  | "ready"
  | "empty"
  | "error"
  | "disconnected";

export function useStatistics(enabled: boolean) {
  const [status, setStatus] = useState<StatisticsState>(
    enabled ? "loading" : "disconnected",
  );
  const [data, setData] = useState<DashboardStatistics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!enabled) {
      setStatus("disconnected");
      return;
    }
    setStatus("loading");
    setError(null);
    try {
      const next = await getDashboardStatistics("30d");
      setData(next);
      setStatus(next.faceit || next.steam ? "ready" : "empty");
    } catch (loadError) {
      if (
        loadError instanceof Error &&
        loadError.message === "AUTHENTICATION_REQUIRED"
      ) {
        setStatus("disconnected");
      } else {
        setStatus("error");
        setError(
          loadError instanceof Error
            ? loadError.message
            : "STATISTICS_UNAVAILABLE",
        );
      }
    }
  };

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    async function bootstrap() {
      try {
        const next = await getDashboardStatistics("30d");
        if (cancelled) return;
        setData(next);
        setStatus(next.faceit || next.steam ? "ready" : "empty");
      } catch (loadError) {
        if (cancelled) return;
        if (
          loadError instanceof Error &&
          loadError.message === "AUTHENTICATION_REQUIRED"
        ) {
          setStatus("disconnected");
        } else {
          setStatus("error");
          setError(
            loadError instanceof Error
              ? loadError.message
              : "STATISTICS_UNAVAILABLE",
          );
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const sync = async () => {
    try {
      await syncStatistics("30d");
      await load();
    } catch (syncError) {
      setStatus("error");
      setError(
        syncError instanceof Error
          ? syncError.message
          : "STATISTICS_SYNC_FAILED",
      );
    }
  };

  return { status, data, error, reload: load, sync };
}
