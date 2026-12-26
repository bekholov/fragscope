import { setTimeout as wait } from "node:timers/promises";
import { pool } from "../db/pool.js";
import type { ServiceName } from "./heartbeat.js";

const checkMs = 60_000;
const silentMinutes = 5;

export const serviceTitles: Record<ServiceName, string> = {
  bot: "Telegram bot",
  sender: "Klip yuboruvchi",
  parser: "Demo tahlilchi",
  finder: "Match topuvchi",
  recorder: "Klip yozuvchi",
  steam: "Steam (klip kompyuterida)",
};

/** Texts for the owner about programs that stopped or came back since last time. */
export async function takeServiceAlerts(): Promise<string[]> {
  const stopped = await pool.query<{ name: ServiceName }>(
    `UPDATE service_heartbeats SET alerted_at = NOW()
     WHERE alerted_at IS NULL
       AND last_seen_at < NOW() - ($1::int * INTERVAL '1 minute')
     RETURNING name`,
    [silentMinutes],
  );
  const back = await pool.query<{ name: ServiceName }>(
    `UPDATE service_heartbeats SET alerted_at = NULL
     WHERE alerted_at IS NOT NULL AND last_seen_at > NOW() - INTERVAL '1 minute'
     RETURNING name`,
  );
  return [
    ...stopped.rows.map(({ name }) =>
      `⚠️ ${serviceTitles[name] ?? name} ishlamayapti: ${silentMinutes} daqiqadan beri javob yo‘q.`),
    ...back.rows.map(({ name }) => `✅ ${serviceTitles[name] ?? name} yana ishlayapti.`),
  ];
}

export async function runOwnerAlerts(options: {
  send: (text: string) => Promise<void>;
  signal: AbortSignal;
  onError: (error: unknown) => void;
}): Promise<void> {
  // After a restart the other programs get time to report first.
  let pause = silentMinutes * 60_000;
  while (!options.signal.aborted) {
    await wait(pause, undefined, { signal: options.signal }).catch(() => undefined);
    if (options.signal.aborted) return;
    pause = checkMs;
    try {
      const texts = await takeServiceAlerts();
      if (texts.length > 0) await options.send(texts.join("\n"));
    } catch (error) {
      options.onError(error);
    }
  }
}
