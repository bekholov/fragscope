import pg from "pg";
import { config } from "../config.js";

export const pool = new pg.Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DATABASE_SSL_MODE === "verify" ? { rejectUnauthorized: true } : false,
});
