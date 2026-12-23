import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { PassThrough } from "node:stream";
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

test("readiness logs only a safe database error name and code", async () => {
  const logStream = new PassThrough();
  const logEntries: string[] = [];
  logStream.on("data", (chunk: Buffer) => logEntries.push(chunk.toString("utf8")));

  const app = Fastify({
    logger: {
      level: "warn",
      stream: logStream,
    },
  });
  registerHealthRoutes(app, {
    async query() {
      throw Object.assign(
        new Error("connection details must not be logged"),
        {
          code: "SELF_SIGNED_CERT_IN_CHAIN",
          detail: "sensitive database detail",
        },
      );
    },
  });

  try {
    const response = await app.inject({ method: "GET", url: "/ready" });
    assert.equal(response.statusCode, 503);
  } finally {
    await app.close();
    logStream.end();
  }

  const serializedLog = logEntries.join("");
  const logEntry = JSON.parse(serializedLog) as Record<string, unknown>;
  assert.equal(logEntry.errorName, "Error");
  assert.equal(logEntry.errorCode, "SELF_SIGNED_CERT_IN_CHAIN");
  assert.equal(logEntry.err, undefined);
  assert.doesNotMatch(serializedLog, /connection details|sensitive database detail/);
});

test("readiness omits unrecognized hostname-like and credential-like error fields", async () => {
  const logStream = new PassThrough();
  const logEntries: string[] = [];
  logStream.on("data", (chunk: Buffer) => logEntries.push(chunk.toString("utf8")));

  const errors = [
    { name: "private-db.example", code: "SYNTHETIC_SECRET" },
    { name: "SYNTHETIC_PASSWORD", code: "private-db.example" },
    ...["ECONNREFUSED", "ETIMEDOUT", "ECONNRESET"].map((code) => ({
      name: "Error",
      code,
    })),
    { name: "Error", code: "EISDIR" },
  ];
  let index = 0;
  const app = Fastify({ logger: { level: "warn", stream: logStream } });
  registerHealthRoutes(app, {
    async query() {
      throw Object.assign(new Error("sensitive connection details"), errors[index++]);
    },
  });

  try {
    while (index < errors.length) {
      const response = await app.inject({ method: "GET", url: "/ready" });
      assert.equal(response.statusCode, 503);
      assert.deepEqual(response.json(), { status: "not_ready" });
    }
  } finally {
    await app.close();
    logStream.end();
  }

  const serializedLog = logEntries.join("");
  assert.doesNotMatch(serializedLog, /private-db\.example|SYNTHETIC_SECRET|SYNTHETIC_PASSWORD|sensitive connection details/);
  const entries = serializedLog.trim().split("\n").map((line) =>
    JSON.parse(line) as Record<string, unknown>,
  );
  assert.equal(entries.length, errors.length);
  for (const entry of entries.slice(0, 2)) {
    assert.equal(entry.errorName, undefined);
    assert.equal(entry.errorCode, undefined);
  }
  assert.deepEqual(entries.slice(2, 5).map((entry) => [entry.errorName, entry.errorCode]), [
    ["Error", "ECONNREFUSED"],
    ["Error", "ETIMEDOUT"],
    ["Error", "ECONNRESET"],
  ]);
  assert.equal(entries[5].errorName, "Error");
  assert.equal(entries[5].errorCode, undefined);
});
