import assert from "node:assert/strict";
import Fastify from "fastify";
import test from "node:test";
import { registerTelegramNotificationRoutes } from "../src/highlights/telegramNotificationRoutes.js";
import { TelegramDeliveryError } from "../src/highlights/telegramNotifications.js";

test("Telegram notification routes require authentication and only return safe settings", async () => {
  const app = Fastify();
  let update: { userId: string; enabled: boolean } | null = null;
  registerTelegramNotificationRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer owner" ? "owner-id" : null,
    getSettings: async () => ({
      linked: true,
      enabled: false,
      botConfigured: true,
      maxVideoBytes: 49_000_000,
    }),
    setEnabled: async (userId, enabled) => {
      update = { userId, enabled };
      return {
        linked: true,
        enabled,
        botConfigured: true,
        maxVideoBytes: 49_000_000,
      };
    },
  });

  try {
    const unauthenticated = await app.inject({
      method: "GET",
      url: "/api/player/telegram/notifications",
    });
    assert.equal(unauthenticated.statusCode, 401);

    const settings = await app.inject({
      method: "GET",
      url: "/api/player/telegram/notifications",
      headers: { authorization: "Bearer owner" },
    });
    assert.equal(settings.statusCode, 200);
    assert.deepEqual(settings.json(), {
      linked: true,
      enabled: false,
      botConfigured: true,
      maxVideoBytes: 49_000_000,
    });
    assert.equal(JSON.stringify(settings.json()).includes("token"), false);

    const enabled = await app.inject({
      method: "POST",
      url: "/api/player/telegram/notifications",
      headers: {
        authorization: "Bearer owner",
        "content-type": "application/json",
      },
      payload: { enabled: true },
    });
    assert.equal(enabled.statusCode, 200);
    assert.deepEqual(update, { userId: "owner-id", enabled: true });

    const invalid = await app.inject({
      method: "POST",
      url: "/api/player/telegram/notifications",
      headers: {
        authorization: "Bearer owner",
        "content-type": "application/json",
      },
      payload: { enabled: "yes" },
    });
    assert.equal(invalid.statusCode, 400);
  } finally {
    await app.close();
  }
});

test("Telegram notification routes reject enablement without a linked account", async () => {
  const app = Fastify();
  registerTelegramNotificationRoutes(app, {
    getUserId: async () => "owner-id",
    setEnabled: async () => {
      throw new TelegramDeliveryError("telegram_account_not_linked", false);
    },
  });
  try {
    const response = await app.inject({
      method: "POST",
      url: "/api/player/telegram/notifications",
      headers: { "content-type": "application/json" },
      payload: { enabled: true },
    });
    assert.equal(response.statusCode, 409);
    assert.equal(response.json().code, "telegram_account_not_linked");
  } finally {
    await app.close();
  }
});
