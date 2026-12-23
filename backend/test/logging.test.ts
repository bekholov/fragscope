import assert from "node:assert/strict";
import test from "node:test";
import {
  sensitiveLogPaths,
  serializeErrorForLog,
  serializeRequestForLog,
} from "../src/logging.js";

test("request serialization omits query strings and headers", () => {
  const serialized = serializeRequestForLog({
    method: "GET",
    url: "/api/auth/steam/callback?openid.sig=secret&state=state-token",
    headers: {
      host: "app.fragscope.example",
      cookie: "session-secret",
      authorization: "Bearer private-token",
    },
    socket: { remoteAddress: "127.0.0.1" },
  });

  assert.deepEqual(serialized, {
    method: "GET",
    url: "/api/auth/steam/callback",
    hostname: "app.fragscope.example",
    remoteAddress: "127.0.0.1",
  });
  assert(!JSON.stringify(serialized).includes("secret"));
  assert(sensitiveLogPaths.includes("req.headers.cookie"));
  assert(sensitiveLogPaths.includes("req.headers.authorization"));
});

test("error serialization omits messages, stacks, and unsafe codes", () => {
  const error = Object.assign(
    new Error("https://steam.invalid/?key=private-api-key"),
    { code: "private-token-value", statusCode: 502 },
  );

  assert.deepEqual(serializeErrorForLog(error), {
    type: "Error",
    message: "[REDACTED]",
    stack: "[REDACTED]",
    code: undefined,
    statusCode: 502,
  });
});
