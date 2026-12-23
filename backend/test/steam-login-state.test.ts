import assert from "node:assert/strict";
import test from "node:test";

Object.assign(process.env, {
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  DATABASE_URL: "postgresql://test:test@127.0.0.1:1/fragscope",
  FRONTEND_ORIGIN: "http://localhost:5173",
  SESSION_SECRET: "steam-login-state-test-secret-long-enough",
  STEAM_REALM: "http://localhost:4000",
  STEAM_RETURN_URL: "http://localhost:4000/api/auth/steam/callback",
  STEAM_API_KEY: "",
});

const { app } = await import("../src/server.js");
const { pool } = await import("../src/db/pool.js");

const steamId = "76561198000000001";

test("Steam login only completes in the browser that started it", async (context) => {
  const queries: string[] = [];
  context.mock.method(pool, "query", async (sql: string) => {
    queries.push(sql);
    if (/FROM auth_states/.test(sql)) {
      return {
        rowCount: 1,
        rows: [{
          id: "state-id",
          user_id: "initiating-user",
          return_origin: "http://localhost:5173",
        }],
      };
    }
    if (/FROM provider_accounts/.test(sql)) return { rowCount: 0, rows: [] };
    return { rowCount: 1, rows: [{ id: "row-id" }] };
  });
  context.mock.method(globalThis, "fetch", async () =>
    new Response("ns:http://specs.openid.net/auth/2.0\nis_valid:true\n"));

  try {
    const start = await app.inject({ method: "GET", url: "/api/auth/steam/start" });
    assert.equal(start.statusCode, 302);
    const cookie = start.cookies.find((entry) => entry.name === "fragscope_steam_state");
    assert.ok(cookie);
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.sameSite, "Lax");
    assert.equal(cookie.path, "/api/auth/steam");

    const returnTo = new URL(String(start.headers.location))
      .searchParams.get("openid.return_to")!;
    const identity = `https://steamcommunity.com/openid/id/${steamId}`;
    const callback = new URL(returnTo);
    for (const [key, value] of Object.entries({
      ns: "http://specs.openid.net/auth/2.0",
      mode: "id_res",
      op_endpoint: "https://steamcommunity.com/openid/login",
      claimed_id: identity,
      identity,
      return_to: returnTo,
      response_nonce: `${new Date().toISOString().replace(/\.\d{3}Z$/, "Z")}nonce`,
      signed: "op_endpoint,claimed_id,identity,return_to,response_nonce",
      sig: "signature",
    })) callback.searchParams.set(`openid.${key}`, value);
    const url = `${callback.pathname}${callback.search}`;

    // A valid assertion opened by a victim who received the link.
    const otherBrowsers: Array<Record<string, string>> = [
      {},
      { fragscope_steam_state: "f".repeat(64) },
    ];
    for (const cookies of otherBrowsers) {
      queries.length = 0;
      const rejected = await app.inject({ method: "GET", url, cookies });
      assert.equal(rejected.statusCode, 400);
      assert.equal(rejected.cookies.length, 0);
      assert.deepEqual(queries, []);
    }

    const accepted = await app.inject({
      method: "GET",
      url,
      cookies: { fragscope_steam_state: cookie.value },
    });
    assert.equal(accepted.statusCode, 302);
    assert.equal(accepted.headers.location, "http://localhost:5173/#dashboard");
    assert.ok(accepted.cookies.some((entry) => entry.name === "fragscope_session"));
    assert.equal(
      accepted.cookies.find((entry) => entry.name === "fragscope_steam_state")?.value,
      "",
    );
    assert.ok(queries.some((sql) => /INSERT INTO provider_accounts/.test(sql)));
  } finally {
    await app.close();
    await pool.end();
  }
});
