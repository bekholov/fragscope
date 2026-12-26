import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import test from "node:test";
import { pool } from "../src/db/pool.js";

test("pool applies the selected SSL mode to PostgreSQL clients", () => {
  for (const [nodeEnv, sslMode, expected] of [
    ["production", undefined, "verify"],
    ["production", "disable", "disable"],
    ["development", "verify", "verify"],
  ] as const) {
    const environment: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: nodeEnv,
      DATABASE_URL: sslMode === "disable"
        ? "postgresql://test:test@dpg-abcdef012345-a:5432/test"
        : "postgresql://test:test@127.0.0.1:5432/test",
      FRONTEND_ORIGIN: "https://app.nishon.com",
      SESSION_SECRET: "G7!pM2#vR8@qL4$wZ9^xC6&nA3*eT5!k",
      STEAM_REALM: "https://app.nishon.com",
      STEAM_RETURN_URL: "https://app.nishon.com/api/auth/steam/callback",
      TRUST_PROXY: "false",
      EXPECTED_SSL_MODE: expected,
    };
    if (sslMode) environment.DATABASE_SSL_MODE = sslMode;
    else delete environment.DATABASE_SSL_MODE;

    const result = spawnSync(process.execPath, [
      "--import", "tsx",
      "--input-type=module",
      "-e",
      `import assert from "node:assert/strict";
       import pg from "pg";
       const { pool } = await import("./src/db/pool.ts");
       const expected = process.env.EXPECTED_SSL_MODE === "verify"
         ? { rejectUnauthorized: true } : false;
       assert.deepEqual(pool.options.ssl, expected);
       assert.deepEqual(new pg.Client(pool.options).ssl, expected);
       await pool.end();`,
    ], { cwd: process.cwd(), env: environment, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  }
});

test("a connection lost while in use does not end the program", () => {
  const client = new EventEmitter();
  pool.emit("connect", client as never);
  assert.doesNotThrow(() => client.emit("error", new Error("read ECONNRESET")));
});
