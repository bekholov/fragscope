import assert from "node:assert/strict";
import Fastify from "fastify";
import test from "node:test";
import { registerHighlightRenderRoutes } from "../src/highlights/renderRoutes.js";

test("render retry endpoint requires an authenticated owner", async () => {
  const app = Fastify();
  const renderJobId = "11111111-1111-4111-8111-111111111111";
  const owners: string[] = [];
  registerHighlightRenderRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer owner" ? "owner-id" : null,
    retry: async (userId, id) => {
      owners.push(`${userId}:${id}`);
      return { ok: true };
    },
  });

  try {
    const unauthenticated = await app.inject({
      method: "POST",
      url: `/api/player/highlights/render-jobs/${renderJobId}/retry`,
    });
    assert.equal(unauthenticated.statusCode, 401);
    assert.deepEqual(owners, []);

    const authenticated = await app.inject({
      method: "POST",
      url: `/api/player/highlights/render-jobs/${renderJobId}/retry`,
      headers: { authorization: "Bearer owner" },
    });
    assert.equal(authenticated.statusCode, 202);
    assert.deepEqual(owners, [`owner-id:${renderJobId}`]);
    assert.equal(authenticated.body.includes("storage"), false);
  } finally {
    await app.close();
  }
});
