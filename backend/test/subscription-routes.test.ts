import assert from "node:assert/strict";
import Fastify from "fastify";
import test from "node:test";
import { registerSubscriptionRoutes } from "../src/highlights/subscriptionRoutes.js";

test("subscription overview is authenticated and scoped to the session user", async () => {
  const app = Fastify();
  const users: string[] = [];
  registerSubscriptionRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer user-session" ? "user-id" : null,
    getOverview: async (userId) => {
      users.push(userId);
      return {
        billingConfigured: false,
        subscription: null,
        plans: [],
        clips: { used: 0, limit: null, window_days: null, next_day: null },
        storage: null,
        usage: {
          reserved_highlights: 0,
          completed_highlights: 0,
          stored_video_bytes: 0,
          monthly_highlight_limit: null,
          max_storage_bytes: null,
        },
      };
    },
  });

  try {
    const unauthenticated = await app.inject({
      method: "GET",
      url: "/api/player/subscription",
    });
    assert.equal(unauthenticated.statusCode, 401);
    assert.deepEqual(users, []);

    const authenticated = await app.inject({
      method: "GET",
      url: "/api/player/subscription",
      headers: { authorization: "Bearer user-session" },
    });
    assert.equal(authenticated.statusCode, 200);
    assert.deepEqual(users, ["user-id"]);
    assert.equal(authenticated.json().billingConfigured, false);
  } finally {
    await app.close();
  }
});
