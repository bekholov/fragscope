const STEAM_OPENID_ENDPOINT = "https://steamcommunity.com/openid/login";
const STEAM_OPENID_NAMESPACE = "http://specs.openid.net/auth/2.0";
const STEAM_IDENTIFIER_SELECT =
  "http://specs.openid.net/auth/2.0/identifier_select";
const MAX_NONCE_AGE_MS = 10 * 60 * 1000;
const MAX_NONCE_FUTURE_SKEW_MS = 60 * 1000;

export type SteamOpenIdFailureStage =
  | "invalid_mode"
  | "invalid_namespace"
  | "invalid_identity"
  | "invalid_endpoint"
  | "invalid_return_to"
  | "invalid_nonce"
  | "invalid_signature_fields"
  | "invalid_realm"
  | "realm_mismatch"
  | "verification_request_failed"
  | "verification_http_error"
  | "verification_rejected";

export type SteamOpenIdVerification =
  | { steamId: string; failureStage: null }
  | { steamId: null; failureStage: SteamOpenIdFailureStage };

function failure(
  failureStage: SteamOpenIdFailureStage,
): SteamOpenIdVerification {
  return { steamId: null, failureStage };
}

function oneValue(params: URLSearchParams, name: string) {
  const values = params.getAll(name);
  return values.length === 1 ? values[0] : null;
}

export function extractSteamId(params: URLSearchParams) {
  if (params.get("openid.mode") !== "id_res") return null;

  const claimedId = oneValue(params, "openid.claimed_id");
  const identity = oneValue(params, "openid.identity");
  if (!claimedId || !identity || claimedId !== identity) return null;

  const match = claimedId.match(
    /^https:\/\/steamcommunity\.com\/openid\/id\/(\d+)$/,
  );
  return match?.[1] ?? null;
}

export function buildSteamReturnTo(returnUrl: string, state: string) {
  const url = new URL(returnUrl);
  url.searchParams.set("state", state);
  return url.toString();
}

export function buildSteamAuthorizationUrl(
  returnUrl: string,
  realm: string,
  state: string,
) {
  const authorizationUrl = new URL(STEAM_OPENID_ENDPOINT);
  const params = authorizationUrl.searchParams;
  params.set("openid.ns", STEAM_OPENID_NAMESPACE);
  params.set("openid.mode", "checkid_setup");
  params.set("openid.claimed_id", STEAM_IDENTIFIER_SELECT);
  params.set("openid.identity", STEAM_IDENTIFIER_SELECT);
  params.set("openid.return_to", buildSteamReturnTo(returnUrl, state));
  params.set("openid.realm", realm);
  return authorizationUrl.toString();
}

function validResponseNonce(nonce: string) {
  const match = nonce.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z).*/);
  if (!match) return false;

  const timestamp = Date.parse(match[1]);
  if (!Number.isFinite(timestamp)) return false;
  if (
    new Date(timestamp).toISOString().replace(/\.\d{3}Z$/, "Z") !== match[1]
  ) {
    return false;
  }
  const age = Date.now() - timestamp;
  return age <= MAX_NONCE_AGE_MS && age >= -MAX_NONCE_FUTURE_SKEW_MS;
}

export async function verifySteamOpenId(
  assertion: URLSearchParams,
  expectedReturnTo: string,
  realm: string,
): Promise<SteamOpenIdVerification> {
  if (oneValue(assertion, "openid.mode") !== "id_res") {
    return failure("invalid_mode");
  }
  if (oneValue(assertion, "openid.ns") !== STEAM_OPENID_NAMESPACE) {
    return failure("invalid_namespace");
  }

  const steamId = extractSteamId(assertion);
  if (!steamId) return failure("invalid_identity");

  if (
    oneValue(assertion, "openid.op_endpoint") !== STEAM_OPENID_ENDPOINT
  ) {
    return failure("invalid_endpoint");
  }

  const returnTo = oneValue(assertion, "openid.return_to");
  if (!returnTo || returnTo !== expectedReturnTo) {
    return failure("invalid_return_to");
  }

  const nonce = oneValue(assertion, "openid.response_nonce");
  if (!nonce || !validResponseNonce(nonce)) {
    return failure("invalid_nonce");
  }

  const signature = oneValue(assertion, "openid.sig");
  const signedFields = oneValue(assertion, "openid.signed");
  if (
    !signature ||
    !signedFields ||
    !["claimed_id", "identity", "op_endpoint", "return_to", "response_nonce"]
      .every((field) => signedFields.split(",").includes(field))
  ) {
    return failure("invalid_signature_fields");
  }

  let expectedOrigin: string;
  let actualOrigin: string;
  try {
    expectedOrigin = new URL(realm).origin;
    actualOrigin = new URL(returnTo).origin;
  } catch {
    return failure("invalid_realm");
  }
  if (actualOrigin !== expectedOrigin) return failure("realm_mismatch");

  const verificationParams = new URLSearchParams();
  for (const [key, value] of assertion) {
    if (key.startsWith("openid.")) verificationParams.append(key, value);
  }
  verificationParams.set("openid.mode", "check_authentication");

  let response: Response;
  try {
    response = await fetch(STEAM_OPENID_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: verificationParams,
    });
  } catch {
    return failure("verification_request_failed");
  }
  if (!response.ok) return failure("verification_http_error");

  const text = await response.text();
  const values = new Map(
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line): [string, string] => {
        const separator = line.indexOf(":");
        return separator >= 0
          ? [line.slice(0, separator), line.slice(separator + 1)]
          : [line, ""];
      }),
  );
  if (values.get("is_valid") !== "true") {
    return failure("verification_rejected");
  }

  return { steamId, failureStage: null };
}
