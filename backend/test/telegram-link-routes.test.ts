import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import test from "node:test";
import { getMutationSecurityError } from "../src/auth/requestSecurity.js";
import { registerTelegramLinkRoutes } from "../src/highlights/telegramLinkRoutes.js";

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
  registerTelegramLinkRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer session"
        ? "current-user"
        : null,
    isBotConfigured: () => true,
    createCode: async (userId) => ({
      code: "A".repeat(43),
      expiresAt: "2030-01-01T00:10:00.000Z",
      botUrl: `https://t.me/nishoncs2_bot?start=${userId}`,
    }),
  });
  return app;
}

test("Telegram linking code requires an authenticated session", async () => {
  const app = createApp();
  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/player/telegram/link-code",
      headers: {
        origin: "https://fragscope.example",
        cookie: "fragscope_csrf=csrf",
        "x-fragscope-csrf": "csrf",
      },
    });
    assert.equal(response.statusCode, 401);
  } finally {
    await app.close();
  }
});

test("Telegram linking code enforces CSRF and returns only safe one-time link details", async () => {
  const app = createApp();
  try {
    const rejected = await app.inject({
      method: "POST",
      url: "/api/player/telegram/link-code",
      headers: { authorization: "Bearer session" },
    });
    assert.equal(rejected.statusCode, 403);

    const response = await app.inject({
      method: "POST",
      url: "/api/player/telegram/link-code",
      headers: {
        authorization: "Bearer session",
        origin: "https://fragscope.example",
        cookie: "fragscope_csrf=csrf",
        "x-fragscope-csrf": "csrf",
      },
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      code: "A".repeat(43),
      expiresAt: "2030-01-01T00:10:00.000Z",
      botUrl: "https://t.me/nishoncs2_bot?start=current-user",
    });
    assert.equal(JSON.stringify(response.json()).includes("token"), false);
  } finally {
    await app.close();
  }
});
