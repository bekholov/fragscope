import assert from "node:assert/strict";
import Fastify from "fastify";
import test from "node:test";
import { registerHighlightMomentRoutes } from "../src/highlights/momentRoutes.js";

test("highlight moments require authentication and use the session user", async () => {
  const app = Fastify();
  const requestedUsers: string[] = [];
  registerHighlightMomentRoutes(app, {
    getUserId: async (request) =>
      request.headers.authorization === "Bearer session-user"
        ? "session-user"
        : null,
    list: async (userId) => {
      requestedUsers.push(userId);
      return {
        processing: [],
        moments: [{
          source_provider: "faceit",
          moment_id: "00000000-0000-4000-8000-000000000001",
          match_date: null,
          provider_match_id: "faceit-match",
          map_name: "de_mirage",
          moment_type: "double_kill",
          weapon: "AK-47",
          kill_count: 2,
          headshot_count: 1,
          round_number: 4,
          tick: 12345,
          timestamp_ms: 193_000,
          detection_status: "detected",
          player_name: "Player",
          score: null,
          score_factors: null,
          render_status: null,
          render_stage: null,
          render_job_id: null,
          render_error_code: null,
        }],
      };
    },
  });

  try {
    const unauthenticated = await app.inject({
      method: "GET",
      url: "/api/player/highlights/moments",
    });
    assert.equal(unauthenticated.statusCode, 401);
    assert.deepEqual(requestedUsers, []);

    const authenticated = await app.inject({
      method: "GET",
      url: "/api/player/highlights/moments",
      headers: { authorization: "Bearer session-user" },
    });
    assert.equal(authenticated.statusCode, 200);
    assert.deepEqual(requestedUsers, ["session-user"]);
    assert.deepEqual(authenticated.json().moments[0], {
      source_provider: "faceit",
      moment_id: "00000000-0000-4000-8000-000000000001",
      match_date: null,
      provider_match_id: "faceit-match",
      map_name: "de_mirage",
      moment_type: "double_kill",
      weapon: "AK-47",
      kill_count: 2,
      headshot_count: 1,
      round_number: 4,
      tick: 12345,
      timestamp_ms: 193_000,
      detection_status: "detected",
      player_name: "Player",
      score: null,
      score_factors: null,
      render_status: null,
      render_stage: null,
      render_job_id: null,
      render_error_code: null,
    });
    assert.equal(authenticated.body.includes("storage"), false);
  } finally {
    await app.close();
  }
});
