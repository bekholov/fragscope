import { setTimeout as wait } from "node:timers/promises";

/**
 * Runs a background job inside the API and starts it again when it stops, so a
 * lost connection to Telegram or the database never ends it for good.
 */
export async function keepRunning(
  run: (signal: AbortSignal) => Promise<void>,
  options: { signal: AbortSignal; retryMs?: number; onError: (error: unknown) => void },
): Promise<void> {
  while (!options.signal.aborted) {
    try {
      await run(options.signal);
    } catch (error) {
      if (!options.signal.aborted) options.onError(error);
    }
    await wait(options.retryMs ?? 15_000, undefined, { signal: options.signal })
      .catch(() => undefined);
  }
}
