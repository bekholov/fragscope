import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { registerHealthRoutes } from "../src/health.js";

test("liveness stays independent from PostgreSQL readiness", async () => {
  let queries = 0;
  const app = Fastify({ logger: false });
  registerHealthRoutes(app, {
    async query() {
      queries += 1;
      throw new Error("database details must not be returned");
    },
  });

  try {
    const live = await app.inject({ method: "GET", url: "/health" });
    const ready = await app.inject({ method: "GET", url: "/ready" });
    assert.equal(live.statusCode, 200);
    assert.equal(ready.statusCode, 503);
    assert.deepEqual(ready.json(), { status: "not_ready" });
    assert.equal(queries, 1);
  } finally {
    await app.close();
  }
});

test("readiness succeeds only after PostgreSQL responds", async () => {
  const app = Fastify({ logger: false });
  registerHealthRoutes(app, {
    async query(query) {
      assert.deepEqual(query, {
        text: "SELECT 1",
        query_timeout: 3_000,
      });
      return { rows: [{ "?column?": 1 }] };
    },
  });

  try {
    const ready = await app.inject({ method: "GET", url: "/ready" });
    assert.equal(ready.statusCode, 200);
    assert.deepEqual(ready.json(), { status: "ready" });
  } finally {
    await app.close();
  }
});
