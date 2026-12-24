import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyRequest } from "fastify";
import test from "node:test";
import { createClipKey, readClipKey } from "../src/miniapp/clipKey.js";
import {
  addressRequestsPerMinute,
  personRequestsPerMinute,
  requestLimit,
  requestLimitKey,
} from "../src/requestLimits.js";

const botToken = "123456:test";
const videoId = "00000000-0000-4000-8000-000000000001";

function sign(id: number, token = botToken): string {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id }),
  });
  const text = [...params].map(([key, value]) => `${key}=${value}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  params.set("hash", createHmac("sha256", secret).update(text).digest("hex"));
  return `tma ${params}`;
}

const deps = {
  botToken,
  readClipKey,
  getSession: async (request: FastifyRequest) => {
    if (request.headers.cookie === "broken") throw new Error("database is down");
    return request.headers.cookie === "ali" ? { sessionId: "s", userId: "ali" } : null;
  },
};
const key = (headers: Record<string, string>, url = "/api/x", query = {}) =>
  requestLimitKey({ headers, url, query, ip: "10.0.0.1" } as unknown as FastifyRequest, deps);

test("only a proven identity is counted on its own", async () => {
  assert.equal(await key({ authorization: sign(42) }), "person:telegram:42");
  assert.equal(await key({ cookie: "ali" }), "person:ali");
  const clip = `/api/player/highlights/videos/${videoId}`;
  assert.equal(await key({}, clip, { key: createClipKey(videoId, "vali") }), "person:vali");
  for (const guess of [
    key({ authorization: sign(42, "999:other") }), key({ cookie: "made-up" }),
    key({ cookie: "broken" }), key({}, clip, { key: "1.2.3" }), key({}),
  ]) assert.equal(await guess, "address:10.0.0.1");
});

test("one busy person does not stop the others", async () => {
  const app = Fastify();
  await app.register(rateLimit, {
    max: requestLimit,
    keyGenerator: (request) => requestLimitKey(request, deps),
    timeWindow: "1 minute",
  });
  app.get("/", async () => "ok");
  const get = async (headers: Record<string, string>) =>
    (await app.inject({ url: "/", headers })).statusCode;
  for (let count = 0; count < personRequestsPerMinute; count += 1) {
    assert.equal(await get({ cookie: "ali" }), 200);
  }
  assert.equal(await get({ cookie: "ali" }), 429);
  assert.equal(await get({ authorization: sign(42) }), 200);
  assert.equal(await get({}), 200);
  assert.ok(addressRequestsPerMinute > personRequestsPerMinute);
  await app.close();
});
