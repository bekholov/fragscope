import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { pool } from "../src/db/pool.js";
import { getCoach, startDrill } from "../src/statistics/coach.js";
import { getGrowth } from "../src/statistics/growth.js";

after(() => pool.end());

test("Qoplon counts from the kills and follows one drill", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const unique = String(Date.now()).slice(-9);
  const [me, mate, enemy, other] = ["1", "2", "3", "4"].map((digit) => `7656119${unique}${digit}`);
  const [userId, strangerId] = [randomUUID(), randomUUID()];
  const games: string[] = [];

  // Kills are [round, tick, killer, victim, weapon]; "me" and "mate" are CT.
  type Kill = [number, number, string, string, string?];
  const addMatch = async (hoursAgo: number, kills: Kill[], hash = randomUUID().replaceAll("-", "").repeat(2)) => {
    const [job, demo, parse] = Array.from({ length: 3 }, () => randomUUID());
    const code = `coach-${randomUUID()}`;
    const game = await pool.query<{ id: string }>(
      `INSERT INTO matches (provider, provider_match_id, finished_at)
       VALUES ('steam', $1, NOW() - $2 * INTERVAL '1 hour') RETURNING id`, [code, hoursAgo],
    );
    games.push(game.rows[0].id);
    await pool.query(
      `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
       VALUES ($1, $2, $3, 'steam', $4, 'completed', 'rendering', 100)`,
      [job, userId, game.rows[0].id, code],
    );
    await pool.query(
      `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
         storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
       VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
      [demo, userId, game.rows[0].id, code, randomUUID(), hash],
    );
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count)
       VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 20, $6)`,
      [parse, job, demo, userId, hash, kills.length],
    );
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name, team_number,
         kills, deaths, damage, rounds_won, assists, kast_rounds)
       VALUES ($1, $2, 'Me', 3, 9, 4, 1800, 13, 4, 15), ($1, $3, 'Mate', 3, 1, 1, 100, 13, 1, 5),
              ($1, $4, 'Enemy', 2, 1, 1, 100, 7, 1, 5), ($1, $5, 'Other', 2, 1, 1, 100, 7, 1, 5)`,
      [parse, me, mate, enemy, other],
    );
    await pool.query(
      `INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick, winner_team)
       SELECT $1, round, round * 1000, round * 1000 + 900, 'TERRORIST' FROM generate_series(1, 20) round`, [parse],
    );
    for (const [index, [round, tick, killer, victim, weapon]] of kills.entries()) {
      const side = (id: string) => id === me || id === mate ? "CT" : "TERRORIST";
      await pool.query(
        `INSERT INTO faceit_demo_kill_events (parse_id, event_index, round_number, tick, timestamp_ms,
           killer_steam_id, victim_steam_id, killer_team, victim_team, weapon, is_headshot)
         VALUES ($1, $2, $3, $4, $4, $5, $6, $7, $8, $9, TRUE)`,
        [parse, index, round, tick, killer, victim, side(killer), side(victim), weapon ?? "ak47"],
      );
    }
    return code;
  };
  // Dies first in three rounds; answered in time once, late once, once by nobody.
  const falling: Kill[] = [
    [1, 100, enemy, me], [1, 420, mate, enemy],
    [2, 1000, enemy, me], [2, 1321, mate, enemy],
    [3, 2000, enemy, me], [3, 2010, mate, other],
    [4, 3000, me, enemy], [4, 3010, me, other], [4, 3100, enemy, me, "planted_c4"],
    // A teammate's bullet is not a fight.
    [5, 4000, mate, me], [5, 4100, me, enemy],
  ];
  const safe: Kill[] = [[1, 100, me, enemy], [2, 1000, mate, enemy], [2, 1100, enemy, me]];

  try {
    await pool.query("INSERT INTO users (id) VALUES ($1), ($2)", [userId, strangerId]);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'steam', $2, NOW())`, [userId, me],
    );
    assert.deepEqual(await getCoach(strangerId), { matches: {}, drill: null, goals: {} });
    assert.equal((await startDrill(strangerId, "opening")).drill, null);

    const hash = "c".repeat(64);
    const first = await addMatch(5, falling, hash);
    let coach = await getCoach(userId);
    assert.deepEqual(coach.matches[first], {
      praise: [{ kind: "damage", value: 90 }, { kind: "useful", value: 75 }],
      fault: { kind: "opening", value: 3, goal: 1, answered: 1, deaths: 3, previous: null },
      mistakes: [{ kind: "first", round: 2 }, { kind: "first", round: 3 }],
    });
    assert.deepEqual(coach.goals, { together: 35, opening: 1, headshot: 38, damage: 95, useful: 79 });
    // The same demo again is the same match.
    await addMatch(5, falling, hash);
    assert.equal(Object.keys((await getCoach(userId)).matches).length, 1);

    // The growth page reads the same kills in its own way.
    const early = await getGrowth(userId);
    assert.deepEqual([early.total, early.skills, early.locked], [1, null, false]);
    assert.deepEqual(early.periods?.[30].falls, [5, 0, 0, 0, 0]);
    assert.deepEqual(early.periods?.[30].weapons, [{ weapon: "ak47", kills: 3, heads: 3 }]);
    assert.deepEqual(await getGrowth(strangerId).then(({ total, plan }) => [total, plan]), [0, null]);

    coach = await startDrill(userId, "opening");
    assert.deepEqual(coach.drill, { kind: "opening", goal: 1, before: 3, finished: false, results: [] });
    await pool.query("UPDATE coach_drills SET started_at = NOW() - INTERVAL '4 hours' WHERE user_id = $1", [userId]);
    await addMatch(3, safe);
    await addMatch(2.5, falling);
    await startDrill(userId, "opening");
    coach = await getCoach(userId);
    assert.deepEqual(coach.drill?.results.map(({ met }) => met), [true, false]);
    for (const hours of [2, 1.5, 1]) await addMatch(hours, safe);
    assert.equal((await getCoach(userId)).drill?.finished, true);
    // Finished for good, whatever comes after it.
    await addMatch(-1, falling);
    coach = await getCoach(userId);
    assert.equal(coach.drill?.finished, true);
    assert.equal(coach.drill?.results.length, 5);

    const growth = await getGrowth(userId);
    assert.equal(growth.skills?.items.find(({ id }) => id === "team")?.value, 75);
    assert.equal(growth.plan?.tasks.some(({ kind }) => kind === "opening"), true);

    assert.equal((await startDrill(userId, "damage")).drill?.kind, "damage");
    assert.equal((await startDrill(userId, "useful")).drill?.kind, "useful");
    coach = await startDrill(userId, null);
    assert.equal(coach.drill?.kind, "opening");
    const kept = await pool.query("SELECT kind FROM coach_drills WHERE user_id = $1", [userId]);
    assert.deepEqual(kept.rows, [{ kind: "opening" }]);
  } finally {
    await pool.query("DELETE FROM users WHERE id = ANY($1)", [[userId, strangerId]]);
    await pool.query("DELETE FROM matches WHERE id = ANY($1)", [games]);
  }
});
