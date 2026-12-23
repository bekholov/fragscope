import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import { registerSecurityHeaders } from "../src/securityHeaders.js";

test("adds security headers and keeps document policy off redirects", async () => {
  const app = Fastify({ logger: false });
  registerSecurityHeaders(app, true);
  app.get("/json", async () => ({ status: "ok" }));
  app.get("/redirect", async (_request, reply) => reply.redirect("https://steamcommunity.com"));

  try {
    const json = await app.inject({ method: "GET", url: "/json" });
    assert.equal(
      json.headers["content-security-policy"],
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    const response = await app.inject({ method: "GET", url: "/redirect" });
    assert.equal(response.statusCode, 302);
    assert.equal(response.headers["content-security-policy"], undefined);
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(response.headers["x-frame-options"], "DENY");
    assert.equal(response.headers["referrer-policy"], "no-referrer");
    assert.equal(response.headers["strict-transport-security"], "max-age=31536000");
  } finally {
    await app.close();
  }
});
