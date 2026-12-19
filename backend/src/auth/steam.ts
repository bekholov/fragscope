export type SteamOpenIdParams = {
  "openid.mode": string;
  "openid.claimed_id": string;
  "openid.return_to": string;
  "openid.identity": string;
};

export function extractSteamId(params: URLSearchParams) {
  if (params.get("openid.mode") !== "id_res") return null;

  const identity =
    params.get("openid.claimed_id") ??
    params.get("openid.identity");
  if (!identity) return null;

  const match = identity.match(/^https?:\/\/(?:steamcommunity\.com)\/openid\/id\/(\d+)$/);
  return match?.[1] ?? null;
}

export async function verifySteamOpenId(
  params: URLSearchParams,
  realm: string,
) {
  const steamId = extractSteamId(params);
  if (!steamId) return null;

  params.set("openid.mode", "check_authentication");

  const response = await fetch("https://steamcommunity.com/openid/login", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: params,
  });
  if (!response.ok) return null;

  const text = await response.text();
  const values = new URLSearchParams(text.replace(/\n/g, "&"));
  if (values.get("is_valid") !== "true") return null;

  const returnTo = params.get("openid.return_to");
  if (!returnTo) return null;

  const expectedRealm = new URL(realm).origin;
  const actualOrigin = new URL(returnTo).origin;
  if (actualOrigin !== expectedRealm) return null;

  return steamId;
}
