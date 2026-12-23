import { z } from "zod";

const responseSchema = z.object({
  result: z.object({ nextcode: z.string() }),
});
const shareCodePattern = /^CSGO(-[A-Za-z0-9]{5}){5}$/;

export class SteamMatchHistoryError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "SteamMatchHistoryError";
  }
}

export type SteamMatchCursor = {
  steamId: string;
  authenticationCode: string;
  knownCode: string;
};

/**
 * Returns the share code of the match played after `knownCode`, or null when
 * there is none. Errors never carry the request URL, because it holds secrets.
 */
export async function fetchNextMatchShareCode(
  apiKey: string,
  cursor: SteamMatchCursor,
  request: typeof fetch = fetch,
): Promise<string | null> {
  const url = new URL(
    "https://api.steampowered.com/ICSGOPlayers_730/GetNextMatchSharingCode/v1",
  );
  url.searchParams.set("key", apiKey);
  url.searchParams.set("steamid", cursor.steamId);
  url.searchParams.set("steamidkey", cursor.authenticationCode);
  url.searchParams.set("knowncode", cursor.knownCode);

  let status: number;
  let body: unknown = null;
  try {
    const response = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    if (response.ok) body = await response.json();
  } catch {
    throw new SteamMatchHistoryError("steam_unavailable");
  }
  if (status === 403) throw new SteamMatchHistoryError("steam_access_denied");
  if (status === 412) throw new SteamMatchHistoryError("steam_match_code_rejected");
  if (status === 429) throw new SteamMatchHistoryError("steam_rate_limited");
  if (body === null) throw new SteamMatchHistoryError("steam_unavailable");

  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) throw new SteamMatchHistoryError("steam_response_invalid");
  const { nextcode } = parsed.data.result;
  if (nextcode === "n/a") return null;
  if (!shareCodePattern.test(nextcode) || nextcode === cursor.knownCode) {
    throw new SteamMatchHistoryError("steam_response_invalid");
  }
  return nextcode;
}
