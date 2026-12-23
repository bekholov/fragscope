import { z } from "zod";
import type { SteamApiService, SteamProfile } from "./interfaces.js";

const steamPlayerSchema = z.object({
  steamid: z.string(),
  personaname: z.string().optional(),
  avatarfull: z.string().optional(),
  profileurl: z.string().optional(),
  communityvisibilitystate: z.number().optional(),
});

export class SteamApiError extends Error {
  constructor(readonly status: number) {
    super(`Steam API returned ${status}`);
    this.name = "SteamApiError";
  }
}

export class SteamApi implements SteamApiService {
  constructor(private readonly apiKey: string | undefined) {}

  async getPlayerProfile(steamId: string): Promise<SteamProfile> {
    if (!this.apiKey) {
      throw new Error("STEAM_API_KEY is not configured");
    }

    const url = new URL(
      "https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/",
    );
    url.searchParams.set("key", this.apiKey);
    url.searchParams.set("steamids", steamId);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) {
      throw new SteamApiError(response.status);
    }

    const body = await response.json() as {
      response?: { players?: unknown[] };
    };
    const player = steamPlayerSchema.safeParse(body.response?.players?.[0]);
    if (!player.success) {
      throw new Error("Steam player profile was not found");
    }

    return {
      steamId: player.data.steamid,
      personaName: player.data.personaname ?? null,
      avatarUrl: player.data.avatarfull ?? null,
      profileUrl: player.data.profileurl ?? null,
      communityVisibilityState:
        player.data.communityvisibilitystate ?? null,
      raw: player.data,
    };
  }
}
