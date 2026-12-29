import assert from "node:assert/strict";
import test from "node:test";
import type { CoachMatch } from "../src/statistics/coach.js";
import { growthOf, mondayOf, planOf, readMatch, type KillRow } from "../src/statistics/growth.js";
import { growthPeriods, growthText } from "../src/statistics/growthText.js";

const now = new Date("2026-12-29T10:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
const [me, mate, enemy, other] = ["me", "mate", "enemy", "other"];
const kill = (round: number, tick: number, killer: string, victim: string, weapon = "ak47", head = true): KillRow => {
  const side = (id: string) => id === me || id === mate ? "CT" : "TERRORIST";
  return [round, tick, killer, victim, side(killer), side(victim), weapon, head];
};
const read = (days: number, kills: KillRow[], won = 13, map = "de_mirage", friend = mate, tickRate: number | null = 64) =>
  readMatch(
    { id: "p", map_name: map, played_at: ago(days), round_count: 20, tick_rate: tickRate, me, team_number: 3, rounds_won: won },
    [me, friend, enemy, other].map((steam_id) => ({
      parse_id: "p", steam_id, player_name: steam_id, team_number: steam_id === me || steam_id === friend ? 3 : 2,
      kills: 20, deaths: steam_id === me ? 10 : 15, assists: 4, damage: 1800, kast_rounds: 14, clutches: 0,
    })),
    kills,
  );

test("a match is read from its kills in order", () => {
  const match = read(1, [
    kill(1, 100, enemy, me), kill(1, 420, mate, enemy),
    kill(2, 1000, enemy, me), kill(2, 1321, mate, enemy),
    kill(3, 2000, enemy, mate), kill(3, 2010, me, enemy, "awp"), kill(3, 2020, me, other, "knife_karambit", false),
    kill(3, 2100, enemy, me, "planted_c4"),
    // A teammate's bullet is a death, not a fight.
    [4, 3000, mate, me, "CT", "CT", "ak47", true],
  ]);
  assert.equal(match.map, "Mirage");
  assert.equal(match.won, true);
  assert.deepEqual(match.falls, [3, 1, 0, 0, 0]);
  assert.deepEqual([match.shotDeaths, match.answered], [2, 1]);
  assert.deepEqual(
    [match.me.firstKills, match.me.firstDeaths, match.me.avenged, match.me.snipes, match.me.heads], [0, 2, 1, 1, 0],
  );
  const teammate = match.others.find((player) => player.steamId === mate)!;
  assert.deepEqual([teammate.mate, teammate.avenged, teammate.heads], [true, 1, 2]);
  assert.deepEqual(match.weapons, [
    { weapon: "awp", kills: 1, heads: 1 }, { weapon: "knife", kills: 1, heads: 0 },
  ]);
  assert.equal(read(1, [kill(1, 100, enemy, me)], 13, "de_nuke", mate, null).answered, null);
});

test("50 is what the people around do, and too few matches say nothing", () => {
  const kills = Array.from({ length: 12 }, (_, index) => kill(index + 1, index * 1000, index < 9 ? me : enemy, index < 9 ? enemy : me));
  const few = growthOf([read(1, kills), read(2, kills)], [], false, now);
  assert.equal(few.skills, null);
  assert.equal(few.style.id, null);
  const growth = growthOf(Array.from({ length: 12 }, (_, index) => read(index, kills)), [], false, now);
  const score = Object.fromEntries(growth.skills!.items.map((skill) => [skill.id, skill.score]));
  // Everyone was as useful as the player, but the player lives longer and wins the duels.
  assert.equal(score.team, 50);
  assert.ok(score.patience! > 50 && score.attack! > 50);
  assert.equal(growth.style.id, "opener");
  assert.equal(growth.mates.length, 0);
  assert.equal(growth.periods![30].matches, 12);
});

test("a teammate counts with five matches on both sides", () => {
  const list = Array.from({ length: 10 }, (_, index) =>
    read(index, [], index % 5 === 0 ? 7 : 13, "de_nuke", index < 5 ? "ali" : "vali"));
  assert.deepEqual(growthOf(list, [], false, now).mates.map(({ name, together, apart }) => [name, together, apart]), [
    ["ali", 80, 80], ["vali", 80, 80],
  ]);
  assert.equal(growthOf(list.slice(0, 9), [], false, now).mates.length, 0);
});

test("a period is compared with the one before it, and Plus parts stay on the server", () => {
  const list = [1, 2, 9, 40, 41, 42].map((days) => read(days, [], days < 30 ? 13 : 6));
  const { periods } = growthOf(list, [], false, now);
  assert.deepEqual(periods![30].changes.find(({ id }) => id === "wins"), { id: "wins", value: 100, before: 0 });
  assert.equal(periods![30].trend.length, 2);
  assert.deepEqual(periods![90].trend.map(({ matches }) => matches), [3, 3]);
  assert.equal(periods![90].changes.length, 0);
  assert.deepEqual(periods![365].trend.map(({ from }) => from), ["2026-10-31T19:00:00.000Z", "2026-11-30T19:00:00.000Z"]);
  const locked = growthOf(list, [], true, now);
  assert.deepEqual([locked.locked, locked.plan, locked.periods], [true, null, null]);
  assert.ok(locked.skills);
});

const coached = (days: number, change: Partial<CoachMatch> = {}): CoachMatch => ({
  matchId: String(days), map: "Nuke", playedAt: ago(days), rounds: 20, kills: 15, deaths: 14, damage: 1700,
  kastRounds: 15, headshots: 9, sniperKills: 0, shotDeaths: 12, answered: 5, firstKills: [], firstDeaths: 4,
  bestRound: null, costly: [], ...change,
});

test("the weekly plan is made before the week and counted in it", () => {
  assert.equal(mondayOf(now).toISOString(), "2026-12-27T19:00:00.000Z");
  // Monday begins in Tashkent, five hours before it does in Greenwich.
  assert.equal(mondayOf(new Date("2026-12-27T18:59:00Z")).toISOString(), "2026-12-20T19:00:00.000Z");
  const before = [3, 4, 5].map((days) => coached(days));
  const plan = planOf(before, now)!;
  assert.deepEqual(plan.tasks.map(({ kind, value, goal, played }) => [kind, value, goal, played]), [
    ["opening", 4, 1, 0], ["useful", 75, 79, 0], ["damage", 85, 90, 0],
  ]);
  const later = planOf([coached(0.1, { firstDeaths: 1 }), coached(0.2), coached(0.3, { rounds: 8 }), ...before], now)!;
  assert.deepEqual([later.tasks[0].goal, later.tasks[0].played, later.tasks[0].met], [1, 2, 1]);
  assert.equal(planOf([coached(0.1), coached(0.2)], now), null);
  // A newcomer's first three matches make the plan, the next ones count.
  assert.equal(planOf([coached(0.1), coached(0.2), coached(0.3), coached(0.4)], now)!.tasks[0].played, 1);
  assert.equal(planOf([3, 4, 5].map((days) => coached(days, { firstDeaths: 0, damage: 2000, kastRounds: 17 })), now)!.tasks.length, 0);
});

test("the words exist in every language", () => {
  const keys = Object.keys(growthText.uz).sort();
  for (const words of [growthText.ru, growthText.en]) assert.deepEqual(Object.keys(words).sort(), keys);
  for (const words of Object.values(growthText)) for (const days of growthPeriods) assert.ok(words.periods[days]);
  assert.match(growthText.ru.empty(1), /1 матч,/);
});
