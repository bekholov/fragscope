import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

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

type Scenario = {
  applied?: Array<{ name: string; checksum: "correct" | "crlf" | "incorrect" | "present" | null }>;
  locked?: boolean;
  unlocked?: boolean;
  hasDuplicates?: boolean | null;
  failMigration?: string;
  releaseFiles?: Array<{ name: string; isFile: boolean }>;
  releaseLookupFails?: boolean;
};

type Event = {
  type: string;
  name?: string;
  checksum?: string;
  destroy?: boolean;
  keys?: number[];
};

function runScenario(scenario: Scenario) {
  const result = spawnSync(process.execPath, [
    "--import", "tsx",
    "--input-type=module",
    "-e",
    `import pg from "pg";
     import { createHash } from "node:crypto";
     import { readFileSync } from "node:fs";
     import fsPromises from "node:fs/promises";
     import { syncBuiltinESMExports } from "node:module";
     import { resolve } from "node:path";
     const scenario = JSON.parse(process.env.MIGRATION_TEST_SCENARIO);
     const names = JSON.parse(process.env.MIGRATION_TEST_NAMES);
     if (scenario.releaseFiles || scenario.releaseLookupFails) {
       fsPromises.readdir = async () => {
         if (scenario.releaseLookupFails) throw new Error("private path detail");
         return scenario.releaseFiles.map(({ name, isFile }) => ({
           name, isFile: () => isFile,
         }));
       };
       syncBuiltinESMExports();
     }
     const sqlNames = new Map(names.map((name) => [
       readFileSync(resolve("src/db/migrations", name), "utf8"), name,
     ]));
     const applied = (scenario.applied ?? []).map(({ name, checksum }) => ({
       name,
       checksum: checksum === "correct" || checksum === "crlf"
         ? createHash("sha256").update(
             readFileSync(resolve("src/db/migrations", name), "utf8")
               .replace(/\\r?\\n/g, checksum === "crlf" ? "\\r\\n" : "\\n"),
           ).digest("hex")
         : checksum === "incorrect" ? "incorrect"
         : checksum === "present" ? "a".repeat(64) : null,
     }));
     const events = [];
     const client = {
       async query(text, values) {
         if (text.startsWith("SELECT pg_try_advisory_lock")) {
           events.push({ type: "lock", keys: values });
           return { rows: [{ locked: scenario.locked !== false }] };
         }
         if (text.startsWith("SELECT pg_advisory_unlock")) {
           events.push({ type: "unlock", keys: values });
           return { rows: [{ unlocked: scenario.unlocked !== false }] };
         }
         if (text.includes("CREATE TABLE IF NOT EXISTS migrations")) {
           events.push({ type: "tracking-create" });
         } else if (text.startsWith("ALTER TABLE migrations")) {
           events.push({ type: "tracking-alter" });
         } else if (text === "SELECT name, checksum FROM migrations") {
           events.push({ type: "tracking-read" });
           return { rows: applied };
         } else if (text === "LOCK TABLE user_subscriptions IN SHARE MODE") {
           events.push({ type: "subscription-lock" });
         } else if (text.includes("AS has_duplicates")) {
           events.push({ type: "duplicate-check" });
           return { rows: [{ has_duplicates: scenario.hasDuplicates === null
             ? null : scenario.hasDuplicates === true }] };
         } else if (text.startsWith("INSERT INTO migrations")) {
           events.push({ type: "record", name: values[0], checksum: values[1] });
         } else if (sqlNames.has(text)) {
           const name = sqlNames.get(text);
           events.push({ type: "migration", name });
           if (name === scenario.failMigration) {
             const error = new Error("private database detail");
             error.code = "23505";
             throw error;
           }
         } else {
           events.push({ type: text });
         }
         return { rows: [] };
       },
       release(destroy) { events.push({ type: "release", destroy }); },
     };
     pg.Pool.prototype.connect = async function () {
       events.push({ type: "connect" });
       return client;
     };
     pg.Pool.prototype.end = async function () { events.push({ type: "end" }); };
     console.log = () => {};
     process.once("beforeExit", () => process.stdout.write(JSON.stringify(events)));
     await import("./src/db/migrate.ts");`,
  ], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://test:test@127.0.0.1:1/test",
      DATABASE_SSL_MODE: "verify",
      FRONTEND_ORIGIN: "http://localhost:5173",
      SESSION_SECRET: "migration-test-secret-long-enough",
      STEAM_REALM: "http://localhost:4000",
      STEAM_RETURN_URL: "http://localhost:4000/api/auth/steam/callback",
      MIGRATION_TEST_SCENARIO: JSON.stringify(scenario),
      MIGRATION_TEST_NAMES: JSON.stringify(migrationNames),
    },
    encoding: "utf8",
  });
  assert.ifError(result.error);
  return {
    status: result.status,
    events: JSON.parse(result.stdout) as Event[],
    error: result.stderr ? JSON.parse(result.stderr) as Record<string, string> : null,
  };
}

test("migration failures log only allowlisted diagnostics", () => {
  const databaseUrl = "postgresql://test-user:test-password@private-db.example:5432/test";
  const errorCases = [
    { name: "Error", code: "SELF_SIGNED_CERT_IN_CHAIN", expected: { errorName: "Error", errorCode: "SELF_SIGNED_CERT_IN_CHAIN" } },
    ...["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].map((code) => ({
      name: "Error",
      code,
      expected: { errorName: "Error", errorCode: code },
    })),
    { name: "private-db.example", code: "TEST_PASSWORD", expected: {} },
    { name: "TEST_PASSWORD", code: "private-db.example", expected: {} },
    { name: "Error", code: "EISDIR", expected: { errorName: "Error" } },
  ];
  for (const errorCase of errorCases) {
    const environment: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: "test",
      DATABASE_URL: databaseUrl,
      DATABASE_SSL_MODE: "verify",
      FRONTEND_ORIGIN: "http://localhost:5173",
      SESSION_SECRET: "migration-test-secret-long-enough",
      STEAM_REALM: "http://localhost:4000",
      STEAM_RETURN_URL: "http://localhost:4000/api/auth/steam/callback",
      TEST_ERROR_NAME: errorCase.name,
      TEST_ERROR_CODE: errorCase.code,
    };
    const result = spawnSync(process.execPath, [
      "--import", "tsx",
      "--input-type=module",
      "-e",
      `import pg from "pg";
       pg.Pool.prototype.connect = async function () {
         const error = new Error("connection failed: " + process.env.DATABASE_URL);
         error.name = process.env.TEST_ERROR_NAME;
         error.code = process.env.TEST_ERROR_CODE;
         error.detail = "private connection detail";
         throw error;
       };
       await import("./src/db/migrate.ts");`,
    ], { cwd: process.cwd(), env: environment, encoding: "utf8" });

    assert.equal(result.status, 1, result.error?.message);
    for (const sensitive of [
      databaseUrl,
      "private-db.example",
      "test-user",
      "test-password",
      "TEST_PASSWORD",
      "private connection detail",
      "connection failed",
    ]) {
      assert.equal(result.stderr.includes(sensitive), false);
    }
    assert.deepEqual(JSON.parse(result.stderr), errorCase.expected);
  }
});

test("migration lock contention stops before database changes", () => {
  const result = runScenario({ locked: false });
  assert.equal(result.status, 1);
  assert.deepEqual(result.error, { errorCode: "MIGRATION_LOCK_UNAVAILABLE" });
  assert.deepEqual(result.events.map((event) => event.type), [
    "connect", "lock", "release", "end",
  ]);
});

test("legacy and mismatched checksums stop before any migration begins", () => {
  for (const [checksum, errorCode] of [
    [null, "MIGRATION_CHECKSUM_MISSING"],
    ["incorrect", "MIGRATION_CHECKSUM_MISMATCH"],
  ] as const) {
    const name = migrationNames[13];
    const result = runScenario({ applied: [{ name, checksum }] });
    assert.equal(result.status, 1);
    assert.deepEqual(result.error, { errorCode, migrationName: name });
    assert.equal(result.events.some((event) => event.type === "BEGIN"), false);
    assert.deepEqual(result.events.slice(-3).map((event) => event.type), [
      "unlock", "release", "end",
    ]);
  }
  const unknownLegacy = runScenario({
    applied: [{ name: "private-database-detail", checksum: null }],
  });
  assert.equal(unknownLegacy.status, 1);
  assert.deepEqual(unknownLegacy.error, {
    errorCode: "MIGRATION_UNKNOWN_APPLIED",
    migrationName: "[REDACTED]",
  });
});

test("unknown applied migrations stop before SQL and log only trusted filenames", () => {
  const name = "015_unregistered_migration.sql";
  const result = runScenario({
    applied: [
      { name: migrationNames[0], checksum: null },
      { name, checksum: "present" },
    ],
    releaseFiles: [{ name, isFile: true }],
  });
  assert.equal(result.status, 1);
  assert.deepEqual(result.error, { errorCode: "MIGRATION_UNKNOWN_APPLIED", migrationName: name });
  assert.deepEqual(result.events.map((event) => event.type), [
    "connect", "lock", "tracking-create", "tracking-alter", "tracking-read",
    "unlock", "release", "end",
  ]);
});

test("unknown filenames are redacted if the release lookup fails", () => {
  const result = runScenario({
    applied: [{ name: "private-database-detail", checksum: "present" }],
    releaseLookupFails: true,
  });
  assert.equal(result.status, 1);
  assert.deepEqual(result.error, {
    errorCode: "MIGRATION_UNKNOWN_APPLIED",
    migrationName: "[REDACTED]",
    diagnostic: "MIGRATION_NAME_LOOKUP_FAILED",
  });
  assert.equal(result.events.some((event) => event.type === "BEGIN"), false);
  assert.deepEqual(result.events.slice(-3).map((event) => event.type), [
    "unlock", "release", "end",
  ]);
});

test("duplicate or unverifiable subscriptions roll back before migration 010 runs", () => {
  const applied = migrationNames.slice(0, 9).map((name) => ({
    name,
    checksum: "correct" as const,
  }));
  for (const [hasDuplicates, errorCode] of [
    [true, "MIGRATION_DUPLICATE_ACTIVE_SUBSCRIPTIONS"],
    [null, "MIGRATION_DUPLICATE_CHECK_FAILED"],
  ] as const) {
    const result = runScenario({ applied, hasDuplicates });
    assert.equal(result.status, 1);
    assert.deepEqual(result.error, { errorCode, migrationName: migrationNames[9] });
    assert.deepEqual(result.events.map((event) => event.type), [
      "connect", "lock", "tracking-create", "tracking-alter", "tracking-read",
      "BEGIN", "subscription-lock", "duplicate-check", "ROLLBACK",
      "unlock", "release", "end",
    ]);
  }
});

test("new migrations record the content checksum in their transaction", () => {
  const applied = migrationNames.slice(0, 9).map((name) => ({
    name,
    checksum: "correct" as const,
  }));
  const result = runScenario({ applied });
  assert.equal(result.status, 0);
  assert.equal(result.error, null);
  const types = result.events.map((event) => event.type);
  assert.ok(types.indexOf("subscription-lock") < types.indexOf("duplicate-check"));
  const firstMigration = result.events.findIndex((event) => event.type === "migration");
  assert.deepEqual(types.slice(firstMigration - 3, firstMigration + 3), [
    "BEGIN", "subscription-lock", "duplicate-check", "migration", "record", "COMMIT",
  ]);
  for (const name of migrationNames.slice(9)) {
    const recorded = result.events.find((event) => event.type === "record" && event.name === name);
    const expected = createHash("sha256")
      .update(readFileSync(resolve("src/db/migrations", name), "utf8").replaceAll("\r\n", "\n"))
      .digest("hex");
    assert.equal(recorded?.checksum, expected);
  }
  assert.deepEqual(
    result.events.find((event) => event.type === "lock")?.keys,
    result.events.find((event) => event.type === "unlock")?.keys,
  );
  assert.deepEqual(types.slice(-3), ["unlock", "release", "end"]);
});

test("checksums recorded from either line ending are accepted", () => {
  const applied = migrationNames.map((name, index) => ({
    name,
    checksum: index % 2 ? "crlf" as const : "correct" as const,
  }));
  const result = runScenario({ applied });
  assert.equal(result.error, null);
  assert.equal(result.status, 0);
  assert.equal(result.events.some((event) => event.type === "BEGIN"), false);
});

test("migration failure rolls back and releases the advisory lock", () => {
  const result = runScenario({ failMigration: migrationNames[0] });
  assert.equal(result.status, 1);
  assert.deepEqual(result.error, { errorName: "Error", errorCode: "23505" });
  assert.deepEqual(result.events.slice(-5).map((event) => event.type), [
    "migration", "ROLLBACK", "unlock", "release", "end",
  ]);
});

test("failed advisory unlock discards the client and reports the failure", () => {
  const applied = migrationNames.map((name) => ({ name, checksum: "correct" as const }));
  const result = runScenario({ applied, unlocked: false });
  assert.equal(result.status, 1);
  assert.deepEqual(result.error, { errorCode: "MIGRATION_LOCK_RELEASE_FAILED" });
  assert.deepEqual(result.events.slice(-3).map((event) => event.type), [
    "unlock", "release", "end",
  ]);
  assert.equal(result.events.at(-2)?.destroy, true);
});
