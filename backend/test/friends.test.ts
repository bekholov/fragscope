import assert from "node:assert/strict";
import Fastify from "fastify";
import test from "node:test";
import { registerFriendRoutes } from "../src/statistics/friendRoutes.js";
import { groupFriends, type SharedMatchRow } from "../src/statistics/friends.js";
import { friendsImageSvg, printableName } from "../src/statistics/friendsImage.js";

const me = "76561198000000001";
const mate = "76561198000000002";
const once = "76561198000000003";

const row = (match: number, steamId: string, more: Partial<SharedMatchRow> = {}): SharedMatchRow => ({
  parse_id: `match-${match}`, steam_id: steamId, player_name: `Player <${steamId.at(-1)}>`,
  is_own: steamId === me, round_count: 20, rounds_won: 13, kills: 20, deaths: 10, assists: 4,
  damage: 1800, kast_rounds: 15, headshots: 8, openings: 2, clutches: 0, ...more,
});
const weaker = { kills: 10, damage: 1000, headshots: 6, clutches: 1 };
const rows = [
  row(3, me), row(3, mate, { ...weaker, rounds_won: 7 }), row(3, once),
  row(2, me), row(2, mate, weaker),
  row(1, me), row(1, mate, weaker),
];

test("friends are compared after three matches together", () => {
  const [friend, stranger] = groupFriends(rows);
  assert.equal(friend.steamId, mate);
  assert.deepEqual([friend.matches, friend.wins], [3, 2]);
  const winners = Object.fromEntries(
    friend.comparison!.rows.map(({ metric, winner }) => [metric, winner]),
  );
  assert.deepEqual(winners, {
    rating: "you", adr: "you", kd: "you", kast: null,
    headshots: "friend", openings: null, clutches: "friend",
  });
  assert.deepEqual([friend.comparison!.you, friend.comparison!.friend], [3, 2]);
  assert.deepEqual([stranger.steamId, stranger.matches, stranger.comparison], [once, 1, null]);
});

test("only matches where the user's own totals are known count", () => {
  assert.deepEqual(groupFriends(rows.filter((item) => !item.is_own)), []);
});

test("the shared picture names both and survives any name", () => {
  const svg = friendsImageSvg(groupFriends(rows)[0], "uz");
  assert.match(svg, /Player &lt;1>/);
  assert.match(svg, /Birga 3 match/);
  assert.equal(printableName("玩家🔥", "Do‘sti"), "Do‘sti");
  assert.equal(printableName("a".repeat(40), "x").length, 16);
});

test("the comparison belongs to the signed-in user", async () => {
  const app = Fastify();
  registerFriendRoutes(app, {
    getUserId: async (request) => request.headers.authorization ? "user" : null,
    achievements: async () => ({
      matches: 1, name: "Ali", bestClutch: 0,
      counts: {
        ace: 1, clutch: 0, quad: 0, knife: 0, zeus: 0, grenade: 0, fire: 0, noscope: 0, wallbang: 0,
      },
    }),
    friends: async () => groupFriends(rows),
    invite: async () => ({ url: "https://nishon.test/?invite=abcdefgh", joined: 1, rewarded: 0 }),
  });
  const get = (url: string, signedIn = true) =>
    app.inject({ url, headers: signedIn ? { authorization: "yes" } : {} });
  try {
    for (const url of ["achievements", "invite", "friends", `friends/${mate}/picture`]) {
      assert.equal((await get(`/api/player/${url}`, false)).statusCode, 401);
    }
    assert.equal((await get("/api/player/friends")).json().friends.length, 2);
    const picture = await get(`/api/player/friends/${mate}/picture?language=ru`);
    assert.equal(picture.headers["content-type"], "image/png");
    assert.equal(picture.rawPayload.subarray(1, 4).toString(), "PNG");
    assert.equal((await get(`/api/player/friends/${once}/picture`)).statusCode, 404);
    assert.equal((await get("/api/player/friends/76561198000000009/picture")).statusCode, 404);
    assert.equal((await get("/api/player/friends/me/picture")).statusCode, 400);
  } finally {
    await app.close();
  }
});
