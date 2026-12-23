import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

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
       pg.Pool.prototype.query = async function () {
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
