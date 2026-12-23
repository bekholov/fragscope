import assert from "node:assert/strict";
import Fastify from "fastify";
import test from "node:test";
import { registerDemoRoutes } from "../src/highlights/demoRoutes.js";

function makeApp(userId: string | null) {
  const app = Fastify({ logger: false });
  let serviceCalls = 0;
  registerDemoRoutes(app, {
    getUserId: async () => userId,
    allowedHosts: new Set(["demos.faceit.example"]),
    maxAttempts: 4,
    services: {
      request: async () => {
        serviceCalls += 1;
        return "waiting_for_download";
      },
      getStatus: async () => {
        serviceCalls += 1;
        return "downloaded";
      },
      list: async () => {
        serviceCalls += 1;
        return [];
      },
      listDownloaded: async () => {
        serviceCalls += 1;
        return [{
          provider_match_id: "match-1",
          file_size_bytes: 4096,
          downloaded_at: "2026-12-19T15:00:00.000Z",
        }];
      },
    },
  });
  return { app, getServiceCalls: () => serviceCalls };
}

test("demo acquisition API requires an authenticated user on every route", async () => {
  const { app, getServiceCalls } = makeApp(null);
  try {
    const responses = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/player/matches/match-1/demo-acquisition",
      }),
      app.inject({
        method: "GET",
        url: "/api/player/matches/match-1/demo-acquisition",
      }),
      app.inject({ method: "GET", url: "/api/player/demo-acquisitions" }),
      app.inject({ method: "GET", url: "/api/player/demos" }),
    ]);
    assert.deepEqual(responses.map((response) => response.statusCode), [
      401,
      401,
      401,
      401,
    ]);
    assert.equal(getServiceCalls(), 0);
  } finally {
    await app.close();
  }
});

test("authenticated API requests only the match identifier and returns no storage details", async () => {
  const { app, getServiceCalls } = makeApp("user-1");
  try {
    const queued = await app.inject({
      method: "POST",
      url: "/api/player/matches/match-1/demo-acquisition",
    });
    assert.equal(queued.statusCode, 202);
    assert.deepEqual(queued.json(), {
      match_id: "match-1",
      status: "waiting_for_download",
    });

    const downloaded = await app.inject({
      method: "GET",
      url: "/api/player/demos",
    });
    assert.equal(downloaded.statusCode, 200);
    assert.deepEqual(downloaded.json(), {
      demos: [{
        provider_match_id: "match-1",
        file_size_bytes: 4096,
        downloaded_at: "2026-12-19T15:00:00.000Z",
      }],
    });
    assert.equal(getServiceCalls(), 2);
  } finally {
    await app.close();
  }
});
