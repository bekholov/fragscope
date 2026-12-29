import assert from "node:assert/strict";
import { countSaves, type SaveRow } from "../src/statistics/saves.js";
import { lastSaveText, timesText } from "../src/statistics/savesText.js";
import Fastify from "fastify";
import test from "node:test";
import { growthOf } from "../src/statistics/growth.js";
import { readSteamCircle, type SteamPerson, type SteamTotals } from "../src/providers/steamFriends.js";
import { registerFriendRoutes } from "../src/statistics/friendRoutes.js";
import {
  groupFriends, levelOf, mergeFriends, type SharedMatchRow,
} from "../src/statistics/friends.js";
import { friendsImageSvg, printableName } from "../src/statistics/friendsImage.js";

const me = "76561198000000001";
const mate = "76561198000000002";
const once = "76561198000000003";

const row = (steamId: string, more: Partial<SharedMatchRow> = {}): SharedMatchRow => ({
  steam_id: steamId, player_name: `Player <${steamId.at(-1)}>`,
  is_own: steamId === me, together: true, round_count: 20, rounds_won: 13, kills: 20, deaths: 10, assists: 4,
  damage: 1800, kast_rounds: 15, headshots: 8, openings: 2, clutches: 0, ...more,
});
const weaker = { kills: 10, damage: 1000, headshots: 6, clutches: 1 };
const rows = [
  row(me), row(mate, { ...weaker, rounds_won: 7 }), row(once),
  row(me), row(mate, weaker),
  // One without the other.
  row(mate, { ...weaker, together: false }),
];

test("friends are compared over all matches of each", () => {
  const [friend, stranger] = groupFriends(rows);
  assert.equal(friend.steamId, mate);
  assert.deepEqual([friend.matches, friend.wins], [2, 1]);
  const winners = Object.fromEntries(
    friend.comparison.rows.map(({ metric, winner }) => [metric, winner]),
  );
  assert.deepEqual(winners, {
    rating: "you", adr: "you", kd: "you", kast: null,
    headshots: "friend", openings: null, clutches: "friend",
  });
  const { you, friend: theirs } = friend.comparison;
  assert.deepEqual([you.score, you.matches, theirs.score, theirs.matches], [3, 2, 2, 3]);
  assert.ok(you.level > theirs.level);
  assert.deepEqual([stranger.steamId, stranger.matches], [once, 1]);
});

const totals = (more: Partial<SteamTotals> = {}): SteamTotals => ({
  kills: 1000, deaths: 1000, headshots: 400, rounds: 1500, matches: 100, wins: 50, mvps: 200, ...more,
});
const person = (steamId: string, stats: SteamTotals | null): SteamPerson =>
  ({ steamId, name: `Steam ${steamId.at(-1)}`, avatarUrl: null, stats });
const other = "76561198000000004";
const closed = "76561198000000005";

test("Steam friends come with their matches or with Steam's own numbers", () => {
  const circle = {
    status: "ok" as const,
    you: person(me, totals()),
    friends: [person(closed, null), person(other, totals({ kills: 1200, wins: 40 })), person(mate, totals())],
  };
  const { friends, note } = mergeFriends(groupFriends(rows), circle);
  assert.equal(note, null);
  // A teammate who is not a Steam friend and a friend with hidden numbers are left out.
  assert.deepEqual(friends.map(({ steamId, source, name }) => [steamId, source, name]), [
    [mate, "matches", "Steam 2"], [other, "steam", "Steam 4"],
  ]);
  assert.deepEqual(
    friends[1].comparison.rows.map(({ metric, you, friend, winner }) => [metric, you, friend, winner]),
    [
      ["kd", 1, 1.2, "friend"], ["killsRound", 0.67, 0.8, "friend"], ["headshots", 40, 33, "you"],
      ["winRate", 50, 40, "you"], ["mvps", 2, 2, null],
    ],
  );
  assert.match(friendsImageSvg(friends[1], "uz"), /Har raundda kill/);

  const hidden = mergeFriends(groupFriends(rows), { ...circle, you: person(me, null) });
  assert.deepEqual([hidden.friends.length, hidden.note], [1, "private_stats"]);
});

test("the friends list is read from Steam", async () => {
  const stats = (kills: number) => ({
    playerstats: {
      stats: Object.entries({
        total_kills: kills, total_deaths: 10, total_kills_headshot: 5, total_rounds_played: 40,
        total_matches_played: 2, total_matches_won: 1, total_mvps: 3,
      }).map(([name, value]) => ({ name, value })),
    },
  });
  const answer = (list: { status: number; body: unknown }) =>
    async (path: string, query: Record<string, string>) => {
      if (path.includes("GetFriendList")) return list;
      if (path.includes("GetPlayerSummaries")) {
        assert.equal(query.steamids, [me, mate, other].join(","));
        return {
          status: 200,
          body: {
            response: {
              players: [
                { steamid: mate, personaname: "Away", lastlogoff: 5 },
                { steamid: other, personaname: "Playing", personastate: 1, gameid: "730" },
                { steamid: me, personaname: "Me", avatarmedium: "https://a.test/me.jpg" },
              ],
            },
          },
        };
      }
      // Steam answers 400 for a person without CS2.
      return query.steamid === mate ? { status: 400, body: null } : { status: 200, body: stats(20) };
    };
  const list = { friendslist: { friends: [{ steamid: mate }, { steamid: other }] } };
  const circle = await readSteamCircle(me, answer({ status: 200, body: list }));
  assert.ok(circle.status === "ok");
  assert.equal(circle.you.stats?.kills, 20);
  assert.deepEqual(circle.friends.map(({ name, stats: known }) => [name, known !== null]),
    [["Playing", true], ["Away", false]]);
  assert.equal((await readSteamCircle(me, answer({ status: 401, body: null }))).status, "private");
  assert.equal((await readSteamCircle(me, answer({ status: 503, body: null }))).status, "unavailable");
});

test("the level follows the rating", () => {
  assert.deepEqual([0, 0.79, 0.8, 1, 1.1, 1.29, 1.3, 2].map(levelOf), [1, 1, 2, 3, 4, 4, 5, 5]);
});

test("only matches where the user's own totals are known count", () => {
  assert.deepEqual(groupFriends(rows.filter((item) => !item.is_own)), []);
});

test("the shared picture names both and survives any name", () => {
  const svg = friendsImageSvg(groupFriends(rows)[0], "uz");
  assert.match(svg, /Player &lt;1>/);
  assert.match(svg, /Afsona/);
  assert.equal(printableName("玩家🔥", "Do‘sti"), "Do‘sti");
  assert.equal(printableName("a".repeat(40), "x").length, 16);
});

const saveRows: SaveRow[] = [
  { own_name: "Ali", mine: true, mate: "a", name: "Olim", map_name: "de_inferno", round_number: 13, health_left: 57, reaction_ms: 700 },
  { own_name: "Ali", mine: false, mate: "b", name: null, map_name: "de_inferno", round_number: 4, health_left: 9, reaction_ms: 100 },
  { own_name: "Ali", mine: true, mate: "a", name: "Old name", map_name: null, round_number: 1, health_left: 3, reaction_ms: 0 },
];

test("saves become totals and words", () => {
  const saves = countSaves(4, saveRows);
  assert.deepEqual(saves, {
    name: "Ali", matches: 4, saved: 2, savedMe: 1, closest: 3,
    last: { name: "Olim", map: "Inferno", round: 13, health: 57, reactionMs: 700 },
    people: [{ name: "Olim", saved: 2, savedMe: 0 }, { name: null, saved: 0, savedMe: 1 }],
    savers: [{ name: null, count: 1, map: "Inferno", round: 4 }],
  });
  assert.match(lastSaveText(saves.last!, "uz"), /^Oxirgisi: Inferno, 13-raund\. Olim: 57 jon .* 0,7 soniyada/);
  assert.deepEqual([1, 2, 5, 11, 22].map((count) => timesText(count, "ru").split(" ")[0]),
    ["раз", "раза", "раз", "раз", "раза"]);
  assert.deepEqual(countSaves(1, []), {
    name: null, matches: 1, saved: 0, savedMe: 0, last: null, closest: null, people: [], savers: [],
  });
});

test("the comparison belongs to the signed-in user", async () => {
  const app = Fastify();
  const drills: Array<string | null> = [];
  registerFriendRoutes(app, {
    getUserId: async (request) => request.headers.authorization ? "user" : null,
    achievements: async () => ({
      matches: 1, name: "Ali", bestClutch: 0,
      counts: {
        ace: 1, clutch: 0, quad: 0, knife: 0, zeus: 0, grenade: 0, fire: 0, noscope: 0, wallbang: 0,
      },
    }),
    saves: async () => countSaves(1, saveRows),
    friends: async () => ({ friends: groupFriends(rows), note: null }),
    coach: async (userId) => ({ matches: { [userId]: { praise: [], fault: null, mistakes: [] } }, drill: null, goals: {} }),
    startDrill: async (_userId, kind) => {
      drills.push(kind);
      return { matches: {}, drill: null, goals: {} };
    },
    growth: async () => growthOf([], [], true),
    invite: async () => ({ url: "https://nishon.test/?invite=abcdefgh", joined: 1, rewarded: 0 }),
  });
  const get = (url: string, signedIn = true) =>
    app.inject({ url, headers: signedIn ? { authorization: "yes" } : {} });
  try {
    for (const url of ["achievements", "saves", "coach", "growth", "invite", "friends", `friends/${mate}/picture`]) {
      assert.equal((await get(`/api/player/${url}`, false)).statusCode, 401);
    }
    assert.equal((await get("/api/player/friends")).json().friends.length, 2);
    assert.equal((await get("/api/player/saves")).json().saved, 2);
    assert.deepEqual(Object.keys((await get("/api/player/coach")).json().matches), ["user"]);
    assert.equal((await get("/api/player/growth")).json().locked, true);
    const drill = (payload: object, signedIn = true) => app.inject({
      method: "POST", url: "/api/player/coach", payload,
      headers: signedIn ? { authorization: "yes" } : {},
    });
    assert.equal((await drill({ kind: "opening" }, false)).statusCode, 401);
    assert.equal((await drill({ kind: "winning" })).statusCode, 400);
    assert.equal((await drill({})).statusCode, 400);
    assert.equal((await drill({ kind: "opening" })).statusCode, 200);
    assert.equal((await drill({ kind: null })).statusCode, 200);
    assert.deepEqual(drills, ["opening", null]);
    const picture = await get(`/api/player/friends/${mate}/picture?language=ru`);
    assert.equal(picture.headers["content-type"], "image/png");
    assert.equal(picture.rawPayload.subarray(1, 4).toString(), "PNG");
    assert.equal((await get(`/api/player/friends/${once}/picture`)).statusCode, 200);
    assert.equal((await get("/api/player/friends/76561198000000009/picture")).statusCode, 404);
    assert.equal((await get("/api/player/friends/me/picture")).statusCode, 400);
  } finally {
    await app.close();
  }
});
