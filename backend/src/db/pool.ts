import { createHash } from "node:crypto";
import pg from "pg";
import { config } from "../config.js";

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DATABASE_SSL_MODE === "verify" ? { rejectUnauthorized: true } : false,
  connectionTimeoutMillis: config.DATABASE_CONNECTION_TIMEOUT_MS,
  keepAlive: true,
  // A new connection has to plan every statement again.
  idleTimeoutMillis: 5 * 60_000,
});

// Without a listener, a database restart would end the whole process. The pool
// opens a new connection for the next query by itself.
pool.on("error", () => {
  console.error(JSON.stringify({ stage: "database_pool", code: "idle_connection_lost" }));
});

// The pool listens only to idle connections. One lost while in use would end
// the whole program; its query fails and is handled where it was made.
pool.on("connect", (client) => {
  client.on("error", () => {
    console.error(JSON.stringify({ stage: "database_pool", code: "connection_lost" }));
  });
});

/**
 * For statements that run on every page and join many tables: the database
 * spends far longer planning them than running them, so each connection keeps
 * the plan. The text must be constant, values go in `values`.
 */
export const planned = {
  query(text: string, values: unknown[]) {
    const name = createHash("sha1").update(text).digest("hex");
    return pool.query({ name, text, values });
  },
};
