import { pool } from "../db/pool.js";

export const services = ["bot", "sender", "parser", "finder", "recorder", "steam"] as const;
export type ServiceName = (typeof services)[number];

const beatMs = 30_000;
// A program that cannot start, for example because another copy runs, ends
// sooner than this and so never counts as alive.
const firstBeatMs = 3_000;

/** `startedAt` is when this run of the program began. */
export function saveBeat(name: ServiceName, startedAt: Date): Promise<unknown> {
  return pool.query(
    `INSERT INTO service_heartbeats (name, started_at) VALUES ($1, $2)
     ON CONFLICT (name) DO UPDATE SET started_at = $2, last_seen_at = NOW()`,
    [name, startedAt],
  );
}

/** Tells the database every half minute that this program is alive while it runs. */
export async function withHeartbeat<T>(name: ServiceName, run: () => Promise<T>): Promise<T> {
  const startedAt = new Date();
  const beat = () => {
    void saveBeat(name, startedAt).catch(() => {
      console.error(JSON.stringify({ stage: "service_heartbeat", code: "not_saved" }));
    });
  };
  const first = setTimeout(beat, firstBeatMs);
  const timer = setInterval(beat, beatMs);
  try {
    return await run();
  } finally {
    clearTimeout(first);
    clearInterval(timer);
  }
}
