import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import test from "node:test";
import { getMutationSecurityError } from "../src/auth/requestSecurity.js";
import { registerProviderAccountRoutes } from "../src/auth/providerRoutes.js";

function createApp() {
  const app = Fastify();
  app.register(cookie, { secret: "test-session-cookie-secret" });
  app.addHook("preHandler", async (request, reply) => {
    const error = getMutationSecurityError({
      method: request.method,
      url: request.url,
      origin: request.headers.origin,
      csrfHeader: request.headers["x-fragscope-csrf"],
      csrfCookie: request.cookies?.fragscope_csrf,
    }, "https://fragscope.example");
    if (error) return reply.code(403).send({ error });
  });
  const unlinked: Array<{ userId: string; provider: string }> = [];
  registerProviderAccountRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer session"
        ? "current-user"
        : null,
    unlink: async (userId, provider) => {
      unlinked.push({ userId, provider });
      return { ok: true };
    },
  });
  return { app, unlinked };
}

test("Steam unlink requires an authenticated session", async () => {
  const { app, unlinked } = createApp();
  try {
    const response = await app.inject({
      method: "DELETE",
      url: "/api/accounts/steam",
      headers: {
        origin: "https://fragscope.example",
        cookie: "fragscope_csrf=csrf",
        "x-fragscope-csrf": "csrf",
      },
    });
    assert.equal(response.statusCode, 401);
    assert.deepEqual(unlinked, []);
  } finally {
    await app.close();
  }
});

test("Steam unlink rejects requests without a valid CSRF token", async () => {
  const { app, unlinked } = createApp();
  try {
    const response = await app.inject({
      method: "DELETE",
      url: "/api/accounts/steam",
      headers: { authorization: "Bearer session" },
    });
    assert.equal(response.statusCode, 403);
    assert.equal(response.json().error, "Invalid CSRF token");
    assert.deepEqual(unlinked, []);
  } finally {
    await app.close();
  }
});

test("Steam unlink delegates only the current session owner and Steam provider", async () => {
  const { app, unlinked } = createApp();
  try {
    const response = await app.inject({
      method: "DELETE",
      url: "/api/accounts/steam",
      headers: {
        authorization: "Bearer session",
        origin: "https://fragscope.example",
        cookie: "fragscope_csrf=csrf",
        "x-fragscope-csrf": "csrf",
      },
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { unlinked: true });
    assert.deepEqual(unlinked, [{ userId: "current-user", provider: "steam" }]);
  } finally {
    await app.close();
  }
});

test("Telegram unlink requires the authenticated session and CSRF token", async () => {
  const { app, unlinked } = createApp();
  try {
    const unauthenticated = await app.inject({
      method: "DELETE",
      url: "/api/accounts/telegram",
      headers: {
        origin: "https://fragscope.example",
        cookie: "fragscope_csrf=csrf",
        "x-fragscope-csrf": "csrf",
      },
    });
    assert.equal(unauthenticated.statusCode, 401);

    const csrfRejected = await app.inject({
      method: "DELETE",
      url: "/api/accounts/telegram",
      headers: { authorization: "Bearer session" },
    });
    assert.equal(csrfRejected.statusCode, 403);
    assert.deepEqual(unlinked, []);
  } finally {
    await app.close();
  }
});

test("Telegram unlink delegates only the current session owner and Telegram provider", async () => {
  const { app, unlinked } = createApp();
  try {
    const response = await app.inject({
      method: "DELETE",
      url: "/api/accounts/telegram",
      headers: {
        authorization: "Bearer session",
        origin: "https://fragscope.example",
        cookie: "fragscope_csrf=csrf",
        "x-fragscope-csrf": "csrf",
      },
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { unlinked: true });
    assert.deepEqual(unlinked, [{ userId: "current-user", provider: "telegram" }]);
  } finally {
    await app.close();
  }
});

test("CSRF validation rejects foreign origins", () => {
  assert.equal(getMutationSecurityError({
    method: "DELETE",
    url: "/api/accounts/steam",
    origin: "https://attacker.example",
    csrfHeader: "csrf",
    csrfCookie: "csrf",
  }, "https://fragscope.example"), "Invalid request origin");
});

test("only the signed-in person can delete the account, and it ends the session", async () => {
  const app = Fastify();
  const removed: string[] = [];
  let fail = false;
  let ended = 0;
  registerProviderAccountRoutes(app, {
    getUserId: async (request) => request.headers.authorization ? "current-user" : null,
    remove: async (userId) => {
      if (fail) throw new Error("r2_unreachable");
      removed.push(userId);
      return true;
    },
    endSession: () => { ended += 1; },
  });
  try {
    const send = (headers = {}) => app.inject({ method: "DELETE", url: "/api/account", headers });
    assert.equal((await send()).statusCode, 401);
    fail = true;
    assert.equal((await send({ authorization: "Bearer session" })).json().code, "account_deletion_failed");
    assert.equal(ended, 0);
    fail = false;
    assert.deepEqual((await send({ authorization: "Bearer session" })).json(), { deleted: true });
    assert.deepEqual({ removed, ended }, { removed: ["current-user"], ended: 1 });
  } finally {
    await app.close();
  }
  assert.equal(getMutationSecurityError(
    { method: "DELETE", url: "/api/account" }, "https://fragscope.example",
  ), "Invalid CSRF token");
});
