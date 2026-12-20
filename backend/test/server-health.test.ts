import assert from "node:assert/strict";
import test from "node:test";

test("production server registers liveness and PostgreSQL readiness routes", async () => {
  const testEnvironment = {
    NODE_ENV: "test",
    DATABASE_URL: "postgresql://test:test@127.0.0.1:1/fragscope",
    DATABASE_CONNECTION_TIMEOUT_MS: "1000",
    FRONTEND_ORIGIN: "http://localhost:5173",
    SESSION_SECRET: "server-health-test-secret-long-enough",
    STEAM_REALM: "http://localhost:4000",
    STEAM_RETURN_URL: "http://localhost:4000/api/auth/steam/callback",
  };
  const previousEnvironment = Object.fromEntries(
    Object.keys(testEnvironment).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, testEnvironment);

  let app: typeof import("../src/server.js").app | undefined;
  let pool: typeof import("../src/db/pool.js").pool | undefined;
  try {
    ({ app } = await import("../src/server.js"));
    ({ pool } = await import("../src/db/pool.js"));

    const health = await app.inject({ method: "GET", url: "/health" });
    const apiHealth = await app.inject({ method: "GET", url: "/api/health" });
    const ready = await app.inject({ method: "GET", url: "/ready" });
    const apiReady = await app.inject({ method: "GET", url: "/api/ready" });

    assert.equal(health.statusCode, 200);
    assert.equal(apiHealth.statusCode, 200);
    assert.equal(ready.statusCode, 503);
    assert.deepEqual(ready.json(), { status: "not_ready" });
    assert.equal(apiReady.statusCode, 503);
    assert.deepEqual(apiReady.json(), { status: "not_ready" });
  } finally {
    if (app) await app.close();
    if (pool) await pool.end();
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
