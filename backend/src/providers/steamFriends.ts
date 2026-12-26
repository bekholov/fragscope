import { z } from "zod";

/** The whole CS2 history of one account, as Steam counts it. */
export type SteamTotals = {
  kills: number; deaths: number; headshots: number; rounds: number;
  matches: number; wins: number; mvps: number;
};
export type SteamPerson = {
  steamId: string;
  name: string | null;
  avatarUrl: string | null;
  /** Null when the person hides their game details or has no CS2 history. */
  stats: SteamTotals | null;
};
export type SteamCircle =
  | { status: "ok"; you: SteamPerson; friends: SteamPerson[] }
  | { status: "private" | "unavailable" };

/** Each friend costs one request to Steam, so a long list is cut. */
const mostAsked = 60;
const keptFor = 60 * 60_000;
/** Someone who has just opened their list should not wait for an hour. */
const failureKeptFor = 30_000;
const mostKept = 500;

const listSchema = z.object({
  friendslist: z.object({ friends: z.array(z.object({ steamid: z.string() })) }),
});
const peopleSchema = z.object({
  response: z.object({
    players: z.array(z.object({
      steamid: z.string(),
      personaname: z.string().optional(),
      avatarmedium: z.string().optional(),
      lastlogoff: z.number().optional(),
      personastate: z.number().optional(),
      gameid: z.string().optional(),
    })),
  }),
});
const statsSchema = z.object({
  playerstats: z.object({
    stats: z.array(z.object({ name: z.string(), value: z.number() })),
  }),
});

type Get = (path: string, query: Record<string, string>) => Promise<{ status: number; body: unknown }>;

const steamGet = (key: string): Get => async (path, query) => {
  const url = new URL(`https://api.steampowered.com/${path}`);
  url.search = new URLSearchParams({ ...query, key }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  return { status: response.status, body: response.ok ? await response.json() : null };
};

async function readStats(get: Get, steamId: string): Promise<SteamTotals | null> {
  const answer = await get("ISteamUserStats/GetUserStatsForGame/v2/", { steamid: steamId, appid: "730" })
    .catch(() => null);
  const parsed = statsSchema.safeParse(answer?.body);
  if (!parsed.success) return null;
  const values = new Map(parsed.data.playerstats.stats.map(({ name, value }) => [name, value]));
  const read = (name: string) => values.get(name) ?? 0;
  const totals = {
    kills: read("total_kills"), deaths: read("total_deaths"),
    headshots: read("total_kills_headshot"), rounds: read("total_rounds_played"),
    matches: read("total_matches_played"), wins: read("total_matches_won"),
    mvps: read("total_mvps"),
  };
  return totals.kills > 0 && totals.deaths > 0 && totals.rounds > 0 && totals.matches > 0
    ? totals
    : null;
}

export async function readSteamCircle(steamId: string, get: Get): Promise<SteamCircle> {
  const list = await get("ISteamUser/GetFriendList/v1/", { steamid: steamId, relationship: "friend" });
  // Steam answers so when the person hides their friends.
  if (list.status === 401) return { status: "private" };
  const parsedList = listSchema.safeParse(list.body);
  if (!parsedList.success) return { status: "unavailable" };

  const ids = [steamId, ...parsedList.data.friendslist.friends.map(({ steamid }) => steamid)];
  const pages = Array.from({ length: Math.ceil(ids.length / 100) }, (_, page) =>
    get("ISteamUser/GetPlayerSummaries/v2/", {
      steamids: ids.slice(page * 100, page * 100 + 100).join(","),
    }));
  const people = (await Promise.all(pages))
    .flatMap(({ body }) => peopleSchema.parse(body).response.players);
  const own = people.find(({ steamid }) => steamid === steamId);
  // Those in CS2 now, then those online, then the ones seen last.
  const seen = (person: (typeof people)[number]) =>
    person.gameid === "730" ? 3e10 : person.personastate ? 2e10 : person.lastlogoff ?? 0;
  const asked = people.filter(({ steamid }) => steamid !== steamId)
    .sort((left, right) => seen(right) - seen(left))
    .slice(0, mostAsked);

  const [ownStats, ...stats] = await Promise.all(
    [steamId, ...asked.map(({ steamid }) => steamid)].map((id) => readStats(get, id)),
  );
  return {
    status: "ok",
    you: {
      steamId, name: own?.personaname ?? null, avatarUrl: own?.avatarmedium ?? null, stats: ownStats,
    },
    friends: asked.map(({ steamid, personaname, avatarmedium }, index) => ({
      steamId: steamid, name: personaname ?? null, avatarUrl: avatarmedium ?? null,
      stats: stats[index],
    })),
  };
}

const kept = new Map<string, { until: number; circle: Promise<SteamCircle> }>();

/** The friends of an account. Kept in memory only, never written down. */
export async function steamCircle(steamId: string, key: string | undefined): Promise<SteamCircle> {
  if (!key) return { status: "unavailable" };
  const known = kept.get(steamId);
  if (known && known.until > Date.now()) return known.circle;
  const circle = readSteamCircle(steamId, steamGet(key))
    .catch((): SteamCircle => ({ status: "unavailable" }));
  const entry = { until: Date.now() + keptFor, circle };
  kept.delete(steamId);
  kept.set(steamId, entry);
  if (kept.size > mostKept) kept.delete(kept.keys().next().value!);
  const answer = await circle;
  if (answer.status !== "ok" || !answer.you.stats) entry.until = Date.now() + failureKeptFor;
  return answer;
}
