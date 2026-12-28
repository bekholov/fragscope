import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { pool } from "../src/db/pool.js";
import { getAchievements } from "../src/statistics/achievements.js";
import { listFriends } from "../src/statistics/friends.js";
import { getSaves } from "../src/statistics/saves.js";

test("achievements and friends are counted from the user's own matches", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const unique = String(Date.now()).slice(-9);
  const [me, mate, enemy, stranger] = ["1", "2", "3", "4"].map((digit) => `7656119${unique}${digit}`);
  const [userId, mateId] = [randomUUID(), randomUUID()];
  const codes: string[] = [];

  // The last one is the same recording as the one before it.
  const addMatch = async (index: number, sha: string, owner = userId, player = me) => {
    const code = `friends-${unique}-${index}`;
    codes.push(code);
    const [job, demo, parse] = [randomUUID(), randomUUID(), randomUUID()];
    const match = await pool.query<{ id: string }>(
      "INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id", [code],
    );
    await pool.query(
      `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
       VALUES ($1, $2, $3, 'steam', $4, 'completed', 'rendering', 100)`,
      [job, owner, match.rows[0].id, code],
    );
    await pool.query(
      `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
         storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
       VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
      [demo, owner, match.rows[0].id, code, randomUUID(), sha],
    );
    await pool.query(
      `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
         file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, parsed_at)
       VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_ancient', 64, 2, 10, NOW() + $6::int * INTERVAL '1 minute')`,
      [parse, job, demo, owner, sha, index],
    );
    await pool.query(
      `INSERT INTO faceit_demo_players (parse_id, steam_id, player_name, team_number,
         kills, deaths, damage, rounds_won, assists, kast_rounds)
       VALUES ($1, $2, 'Me', 2, 9, 1, 300, 2, 0, 2), ($1, $3, $5, 2, 1, 2, 100, 2, 1, 1),
              ($1, $4, 'Enemy', 3, 0, 2, 0, 0, 0, 0)`,
      [parse, player, mate, enemy, `Mate ${index}`],
    );
    await pool.query(
      `INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick)
       VALUES ($1, 1, 0, 900), ($1, 2, 1000, 2000)`,
      [parse],
    );
    // An ace, then four kills after the mate's opening one.
    const weapons = ["knife_karambit", "taser", "hegrenade", "inferno"];
    const kills = [
      ...Array.from({ length: 5 }, () => ({ round: 1, killer: player, weapon: "ak47" })),
      { round: 2, killer: mate, weapon: "awp" },
      ...Array.from({ length: 4 }, (_, kill) => ({ round: 2, killer: player, weapon: weapons[kill] })),
    ];
    for (const [event, { round, killer, weapon }] of kills.entries()) {
      await pool.query(
        `INSERT INTO faceit_demo_kill_events (parse_id, event_index, round_number, tick, timestamp_ms,
           killer_steam_id, victim_steam_id, killer_team, victim_team, weapon, is_headshot)
         VALUES ($1, $2, $3, $4, 0, $5, $6, 'CT', 'TERRORIST', $7, $8)`,
        [parse, event, round, event * 10, killer, enemy, weapon, event < 3],
      );
    }
    for (const [key, type] of [["a", "clutch_1v3"], ["b", "ace"]]) {
      await pool.query(
        `INSERT INTO faceit_demo_moments (parse_id, round_number, moment_key, moment_type,
           player_steam_id, weapon, kill_count, headshot_count, tick, timestamp_ms, evidence)
         VALUES ($1, 1, $2, $3, $4, 'ak47', 5, 3, 50, 0, '{"killTags": {"2": "wallbang"}}')`,
        [parse, key, type, player],
      );
    }
    // The first match was analysed before saves were counted.
    await pool.query("UPDATE faceit_demo_parses SET saves_known = $2 WHERE id = $1", [parse, index > 1]);
    if (index === 1) return;
    await pool.query(
      `INSERT INTO faceit_demo_saves (parse_id, event_index, saver_steam_id, saved_steam_id,
         round_number, health_left, reaction_ms)
       VALUES ($1, 0, $2, $3, 1, $4, 400), ($1, 5, $3, $2, 2, 50, 900), ($1, 7, $3, $5, 2, 1, 0)`,
      [parse, player, mate, 10 * index, enemy],
    );
  };

  try {
    await pool.query("INSERT INTO users (id) VALUES ($1)", [userId]);
    assert.equal((await getAchievements(userId)).matches, 0);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'steam', $2, NOW())`,
      [userId, me],
    );
    await addMatch(1, "a".repeat(64));
    await addMatch(2, "b".repeat(64));
    // Steam does not show the list, so teammates stand in.
    const teammates = async (id: string) =>
      (await listFriends(id, async () => ({ status: "private" }))).friends;
    const [early] = await teammates(userId);
    assert.deepEqual([early.matches, early.comparison.friend.matches], [2, 2]);
    await addMatch(3, "c".repeat(64));
    await addMatch(4, "c".repeat(64));

    assert.deepEqual(await getAchievements(userId), {
      matches: 3, name: "Me", bestClutch: 3,
      counts: {
        ace: 3, clutch: 3, quad: 3, knife: 3, zeus: 3, grenade: 3, fire: 3, noscope: 0, wallbang: 3,
      },
    });
    // The copy counts once, and what others did for each other does not count.
    assert.deepEqual(await getSaves(userId), {
      name: "Me", matches: 2, saved: 2, savedMe: 2, closest: 20,
      last: { name: "Mate 4", map: "Ancient", round: 1, health: 40, reactionMs: 400 },
      people: [{ name: "Mate 4", saved: 2, savedMe: 2 }],
      savers: [{ name: "Mate 4", count: 2, map: "Ancient", round: 2 }],
    });
    assert.equal((await getSaves(randomUUID())).matches, 0);
    const friends = await teammates(userId);
    assert.equal(friends.length, 1, "opponents are not friends");
    assert.deepEqual(
      [friends[0].steamId, friends[0].name, friends[0].matches, friends[0].wins],
      [mate, "Mate 4", 3, 3],
    );
    const shown = Object.fromEntries(
      friends[0].comparison.rows.map(({ metric, you, friend }) => [metric, [you, friend]]),
    );
    assert.deepEqual(shown.openings, [50, 50]);
    assert.deepEqual(shown.headshots, [33, 0]);
    assert.deepEqual(shown.clutches, [1, 0]);

    // The mate signs up: their match without the user counts, a shared one counts once.
    await pool.query("INSERT INTO users (id) VALUES ($1)", [mateId]);
    await pool.query(
      `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
       VALUES ($1, 'steam', $2, NOW())`,
      [mateId, mate],
    );
    await addMatch(5, "d".repeat(64), mateId, stranger);
    await addMatch(6, "a".repeat(64), mateId);
    const [grown] = await teammates(userId);
    assert.deepEqual(
      [grown.matches, grown.comparison.you.matches, grown.comparison.friend.matches], [3, 3, 4],
    );
    assert.deepEqual(
      (await teammates(mateId)).map(({ steamId, matches }) => [steamId, matches]),
      [[me, 1], [stranger, 1]],
    );
    assert.deepEqual(await listFriends(randomUUID()), { friends: [], note: null });
    const person = (steamId: string) => ({ steamId, name: "Steam", avatarUrl: null, stats: null });
    assert.deepEqual(
      (await listFriends(mateId, async (steamId) => ({
        status: "ok", you: person(steamId), friends: [person(stranger)],
      }))).friends.map(({ steamId, name }) => [steamId, name]),
      [[stranger, "Steam"]],
    );
  } finally {
    await pool.query("DELETE FROM matches WHERE provider_match_id = ANY($1)", [codes]);
    await pool.query("DELETE FROM users WHERE id = ANY($1)", [[userId, mateId]]);
    await pool.end();
  }
});
