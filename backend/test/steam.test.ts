import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSteamAuthorizationUrl,
  buildSteamReturnTo,
  extractSteamId,
  verifySteamOpenId,
} from "../src/auth/steam.js";

const steamId = "76561198000000000";
const callbackUrl =
  "http://localhost:4000/api/auth/steam/callback?state=secure-state";
const realm = "http://localhost:4000";

function makeAssertion(overrides: Record<string, string> = {}) {
  const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  return new URLSearchParams({
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.mode": "id_res",
    "openid.op_endpoint": "https://steamcommunity.com/openid/login",
    "openid.claimed_id": `https://steamcommunity.com/openid/id/${steamId}`,
    "openid.identity": `https://steamcommunity.com/openid/id/${steamId}`,
    "openid.return_to": callbackUrl,
    "openid.response_nonce": `${timestamp}unique-nonce`,
    "openid.assoc_handle": "association",
    "openid.signed":
      "op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    "openid.sig": "signature",
    state: "secure-state",
    ...overrides,
  });
}

test("extracts a Steam ID from a matching claimed and identity URL", () => {
  assert.equal(extractSteamId(makeAssertion()), steamId);
});

test("rejects a Steam OpenID response with the wrong mode", () => {
  assert.equal(
    extractSteamId(makeAssertion({ "openid.mode": "cancel" })),
    null,
  );
});

test("rejects a non-Steam or mismatched OpenID identity", () => {
  assert.equal(
    extractSteamId(makeAssertion({
      "openid.claimed_id": "https://example.com/openid/id/123",
    })),
    null,
  );
  assert.equal(
    extractSteamId(makeAssertion({
      "openid.identity": "https://steamcommunity.com/openid/id/123",
    })),
    null,
  );
});

test("builds the same state-bound callback URL used for OpenID return_to", () => {
  assert.equal(
    buildSteamReturnTo(
      "http://localhost:4000/api/auth/steam/callback",
      "secure-state",
    ),
    callbackUrl,
  );
});

test("builds a Steam OpenID authorization request with required identifier fields", () => {
  const authorizationUrl = new URL(
    buildSteamAuthorizationUrl(
      "http://localhost:4000/api/auth/steam/callback",
      realm,
      "secure-state",
    ),
  );
  const params = authorizationUrl.searchParams;

  assert.equal(authorizationUrl.origin, "https://steamcommunity.com");
  assert.equal(authorizationUrl.pathname, "/openid/login");
  assert.equal(params.get("openid.ns"), "http://specs.openid.net/auth/2.0");
  assert.equal(params.get("openid.mode"), "checkid_setup");
  assert.equal(
    params.get("openid.claimed_id"),
    "http://specs.openid.net/auth/2.0/identifier_select",
  );
  assert.equal(
    params.get("openid.identity"),
    "http://specs.openid.net/auth/2.0/identifier_select",
  );
  assert.equal(params.get("openid.realm"), realm);
  assert.equal(
    params.get("openid.return_to"),
    buildSteamReturnTo(
      "http://localhost:4000/api/auth/steam/callback",
      "secure-state",
    ),
  );
});

test("posts only unchanged OpenID assertion fields to Steam verification", async () => {
  const originalFetch = globalThis.fetch;
  const postedParams: URLSearchParams[] = [];
  globalThis.fetch = (async (_input, init) => {
    postedParams.push(new URLSearchParams(String(init?.body)));
    return new Response(
      "ns:http://specs.openid.net/auth/2.0\nis_valid:true\n",
      { status: 200 },
    );
  }) as typeof fetch;

  try {
    const assertion = makeAssertion();
    const result = await verifySteamOpenId(
      assertion,
      callbackUrl,
      realm,
    );

    assert.deepEqual(result, { steamId, failureStage: null });
    assert.equal(postedParams[0].get("openid.mode"), "check_authentication");
    assert.equal(postedParams[0].get("openid.return_to"), callbackUrl);
    assert.equal(postedParams[0].has("state"), false);
    assert.equal(postedParams[0].get("openid.sig"), "signature");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("accepts a fresh timestamp-only OpenID response nonce", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("is_valid:true\n", { status: 200 })
  ) as typeof fetch;

  try {
    const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const result = await verifySteamOpenId(
      makeAssertion({ "openid.response_nonce": timestamp }),
      callbackUrl,
      realm,
    );
    assert.deepEqual(result, { steamId, failureStage: null });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects a modified return_to before calling Steam verification", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("Steam must not be called for a mismatched return_to");
  }) as typeof fetch;

  try {
    const result = await verifySteamOpenId(
      makeAssertion({
        "openid.return_to":
          "http://localhost:4000/api/auth/steam/callback?state=other-state",
      }),
      callbackUrl,
      realm,
    );
    assert.deepEqual(result, {
      steamId: null,
      failureStage: "invalid_return_to",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("rejects expired OpenID response nonces", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error("Steam must not be called for an expired nonce");
  }) as typeof fetch;

  try {
    const oldTimestamp = new Date(Date.now() - 11 * 60 * 1000)
      .toISOString()
      .replace(/\.\d{3}Z$/, "Z");
    const result = await verifySteamOpenId(
      makeAssertion({
        "openid.response_nonce": `${oldTimestamp}old-nonce`,
      }),
      callbackUrl,
      realm,
    );
    assert.deepEqual(result, {
      steamId: null,
      failureStage: "invalid_nonce",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("reports a rejected Steam signature as a verification failure", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response("is_valid:false\n", { status: 200 })
  ) as typeof fetch;

  try {
    const result = await verifySteamOpenId(
      makeAssertion(),
      callbackUrl,
      realm,
    );
    assert.deepEqual(result, {
      steamId: null,
      failureStage: "verification_rejected",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
