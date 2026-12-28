import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { PoolClient } from "pg";
import { getDatabaseErrorDiagnostics } from "./errorDiagnostics.js";
import { pool } from "./pool.js";

type MigrationErrorCode =
  | "MIGRATION_LOCK_UNAVAILABLE"
  | "MIGRATION_LOCK_RELEASE_FAILED"
  | "MIGRATION_UNKNOWN_APPLIED"
  | "MIGRATION_CHECKSUM_MISSING"
  | "MIGRATION_CHECKSUM_MISMATCH"
  | "MIGRATION_DUPLICATE_CHECK_FAILED"
  | "MIGRATION_DUPLICATE_ACTIVE_SUBSCRIPTIONS";

class MigrationError extends Error {
  constructor(
    readonly code: MigrationErrorCode,
    readonly migrationName?: string,
    readonly diagnostic?: "MIGRATION_NAME_LOOKUP_FAILED",
  ) {
    super(code);
  }
}

const migrationNames = [
  "001_initial.sql",
  "002_statistics.sql",
  "003_faceit_quality.sql",
  "004_steam_cs2_statistics.sql",
  "005_faceit_match_demos.sql",
  "006_highlight_jobs.sql",
  "007_faceit_demo_acquisitions.sql",
  "008_faceit_demo_parsing.sql",
  "009_scoring_video_library_subscriptions.sql",
  "010_one_active_subscription_per_user.sql",
  "011_telegram_highlight_delivery.sql",
  "012_highlight_library_create_flow.sql",
  "013_telegram_account_linking.sql",
  "014_steam_match_credentials.sql",
  "015_steam_demos.sql",
  "016_free_plan.sql",
  "017_steam_match_sync.sql",
  "018_ai_commentary_and_bot.sql",
  "019_telegram_bot_onboarding.sql",
  "020_bot_notices_and_auto_clips.sql",
  "021_match_reports.sql",
  "022_vertical_clips.sql",
  "023_clip_progress.sql",
  "024_demo_uploads.sql",
  "025_admin_panel.sql",
  "026_deleted_account_usage.sql",
  "027_clip_sharing.sql",
  "028_match_rating.sql",
  "029_welcome_clip.sql",
  "030_invites.sql",
  "031_support.sql",
  "032_saves.sql",
  "033_weekly_paper.sql",
  "034_round_clips.sql",
  "035_clip_voices.sql",
  "036_clip_formats.sql",
  "037_demo_links.sql",
  "039_coach.sql",
  "040_plus_plan.sql",
];

// These keys must remain stable across migration runner versions.
const migrationLock = [0x46524147, 0x53434f50];

function sha256(contents: string): string {
  return createHash("sha256").update(contents).digest("hex");
}

async function applyMigrations(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS migrations (
      name VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum VARCHAR(64)
    )
  `);
  await client.query(
    "ALTER TABLE migrations ADD COLUMN IF NOT EXISTS checksum VARCHAR(64)",
  );

  const applied = await client.query<{ name: string; checksum: string | null }>(
    "SELECT name, checksum FROM migrations",
  );
  const appliedChecksums = new Map(
    applied.rows.map((row) => [row.name, row.checksum]),
  );
  const unknownMigration = applied.rows.find((row) => !migrationNames.includes(row.name));
  if (unknownMigration) {
    const files = await readdir(resolve("src/db/migrations"), { withFileTypes: true })
      .catch(() => {
        throw new MigrationError(
          "MIGRATION_UNKNOWN_APPLIED",
          "[REDACTED]",
          "MIGRATION_NAME_LOOKUP_FAILED",
        );
      });
    const trustedFile = files.find((file) =>
      file.isFile() && file.name.endsWith(".sql") && file.name === unknownMigration.name,
    );
    throw new MigrationError(
      "MIGRATION_UNKNOWN_APPLIED",
      trustedFile?.name ?? "[REDACTED]",
    );
  }
  for (const row of applied.rows) {
    if (row.checksum === null || row.checksum === undefined) {
      throw new MigrationError("MIGRATION_CHECKSUM_MISSING", row.name);
    }
  }
  const migrations = await Promise.all(migrationNames.map(async (name) => {
    const sql = await readFile(resolve("src/db/migrations", name), "utf8");
    // Git checks these files out with CRLF on Windows and LF on Linux. Record
    // the LF checksum, and accept the CRLF one written by earlier Windows runs.
    const normalized = sql.replaceAll("\r\n", "\n");
    return {
      name,
      sql,
      checksum: sha256(normalized),
      crlfChecksum: sha256(normalized.replaceAll("\n", "\r\n")),
    };
  }));

  for (const migration of migrations) {
    if (!appliedChecksums.has(migration.name)) continue;
    const checksum = appliedChecksums.get(migration.name);
    if (checksum !== migration.checksum && checksum !== migration.crlfChecksum) {
      throw new MigrationError("MIGRATION_CHECKSUM_MISMATCH", migration.name);
    }
  }

  for (const migration of migrations) {
    if (appliedChecksums.has(migration.name)) continue;
    await client.query("BEGIN");
    try {
      if (migration.name === "010_one_active_subscription_per_user.sql") {
        await client.query("LOCK TABLE user_subscriptions IN SHARE MODE");
        const duplicates = await client.query<{ has_duplicates: boolean }>(`
          SELECT EXISTS (
            SELECT 1 FROM user_subscriptions
            WHERE status IN ('active', 'trialing')
            GROUP BY user_id
            HAVING COUNT(*) > 1
          ) AS has_duplicates
        `);
        if (duplicates.rows[0]?.has_duplicates === true) {
          throw new MigrationError(
            "MIGRATION_DUPLICATE_ACTIVE_SUBSCRIPTIONS",
            migration.name,
          );
        }
        if (duplicates.rows[0]?.has_duplicates !== false) {
          throw new MigrationError("MIGRATION_DUPLICATE_CHECK_FAILED", migration.name);
        }
      }
      await client.query(migration.sql);
      await client.query(
        "INSERT INTO migrations (name, checksum) VALUES ($1, $2)",
        [migration.name, migration.checksum],
      );
      await client.query("COMMIT");
      console.log(`Applied migration ${migration.name}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }
}

async function migrate() {
  let client: PoolClient | undefined;
  let discardClient = false;
  try {
    client = await pool.connect();
    const lockResult = await client.query<{ locked: boolean }>(
      "SELECT pg_try_advisory_lock($1, $2) AS locked",
      migrationLock,
    );
    if (lockResult.rows[0]?.locked !== true) {
      throw new MigrationError("MIGRATION_LOCK_UNAVAILABLE");
    }

    let failure: { error: unknown } | undefined;
    try {
      await applyMigrations(client);
    } catch (error) {
      failure = { error };
    }
    try {
      const result = await client.query<{ unlocked: boolean }>(
        "SELECT pg_advisory_unlock($1, $2) AS unlocked",
        migrationLock,
      );
      if (result.rows[0]?.unlocked !== true) {
        throw new MigrationError("MIGRATION_LOCK_RELEASE_FAILED");
      }
    } catch (error) {
      discardClient = true;
      failure ??= { error };
    }
    if (failure) throw failure.error;
  } finally {
    client?.release(discardClient);
    await pool.end();
  }
}

migrate().catch((error) => {
  if (error instanceof MigrationError) {
    console.error(JSON.stringify({
      errorCode: error.code,
      ...(error.migrationName ? { migrationName: error.migrationName } : {}),
      ...(error.diagnostic ? { diagnostic: error.diagnostic } : {}),
    }));
  } else {
    console.error(JSON.stringify(getDatabaseErrorDiagnostics(error)));
  }
  process.exitCode = 1;
});
