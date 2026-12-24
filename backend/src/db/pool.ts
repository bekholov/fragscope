import pg from "pg";
import { config } from "../config.js";

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DATABASE_SSL_MODE === "verify" ? { rejectUnauthorized: true } : false,
  connectionTimeoutMillis: config.DATABASE_CONNECTION_TIMEOUT_MS,
  keepAlive: true,
});

// Without a listener, a database restart would end the whole process. The pool
// opens a new connection for the next query by itself.
pool.on("error", () => {
  console.error(JSON.stringify({ stage: "database_pool", code: "idle_connection_lost" }));
});
