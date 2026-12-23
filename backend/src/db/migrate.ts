import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getDatabaseErrorDiagnostics } from "./errorDiagnostics.js";
import { pool } from "./pool.js";

async function migrate() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const migrationNames = [
    "001_initial.sql",
    "002_statistics.sql",
    "003_faceit_quality.sql",
  ];

  for (const name of migrationNames) {
    const applied = await pool.query(
      "SELECT 1 FROM migrations WHERE name = $1",
      [name],
    );
    if (applied.rowCount) continue;

    const sql = await readFile(resolve("src/db/migrations", name), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query(
        "INSERT INTO migrations (name) VALUES ($1)",
        [name],
      );
      await client.query("COMMIT");
      console.log(`Applied migration ${name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  await pool.end();
}

migrate().catch((error) => {
  console.error(JSON.stringify(getDatabaseErrorDiagnostics(error)));
  process.exitCode = 1;
});
