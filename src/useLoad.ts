import { useCallback, useEffect, useState } from "react";
import { TelegramRequestError } from "./telegramRequest";

type Loaded<T> = {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
};

// Loads on open and on demand. Old data stays on screen while new data loads.
// "load" must be stable: wrap it in useCallback when it depends on anything.
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>): Loaded<T> {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{
    data: T | null;
    error: string | null;
    settled: number;
    source: unknown;
  }>({ data: null, error: null, settled: -1, source: null });

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setState({ data, error: null, settled: version, source: load });
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({
          ...previous,
          error: error instanceof TelegramRequestError ? error.code : "unknown",
          settled: version,
          source: load,
        }));
      },
    );
    return () => controller.abort();
  }, [load, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return {
    data: state.data,
    error: state.error,
    loading: state.settled !== version || state.source !== load,
    reload,
  };
}
