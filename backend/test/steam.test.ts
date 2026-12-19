import assert from "node:assert/strict";
import test from "node:test";
import { extractSteamId } from "../src/auth/steam.js";

test("extracts a Steam ID from a valid OpenID claimed identity", () => {
  const params = new URLSearchParams({
    "openid.mode": "id_res",
    "openid.claimed_id":
      "https://steamcommunity.com/openid/id/76561198000000000",
  });

  assert.equal(extractSteamId(params), "76561198000000000");
});

test("rejects a Steam OpenID response with the wrong mode", () => {
  const params = new URLSearchParams({
    "openid.mode": "cancel",
    "openid.claimed_id":
      "https://steamcommunity.com/openid/id/76561198000000000",
  });

  assert.equal(extractSteamId(params), null);
});

test("rejects a non-Steam OpenID identity", () => {
  const params = new URLSearchParams({
    "openid.mode": "id_res",
    "openid.claimed_id": "https://example.com/openid/id/123",
  });

  assert.equal(extractSteamId(params), null);
});
