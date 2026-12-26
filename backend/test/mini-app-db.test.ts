import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("the mini app shows and changes only the signed person's own data", async (context) => {
  if (process.env.RUN_DATABASE_TESTS !== "true") {
    context.skip("Set RUN_DATABASE_TESTS=true to run PostgreSQL integration coverage");
    return;
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    context.skip("Set a fake TELEGRAM_BOT_TOKEN");
    return;
  }
  const directory = await mkdtemp(join(tmpdir(), "fragscope-mini-app-"));
  process.env.VIDEO_STORAGE_DIR = directory;
  const { app } = await import("../src/server.js");
  const { pool } = await import("../src/db/pool.js");

  const unique = String(Date.now());
  const content = Buffer.from("mp4-content");
  const people = ["1", "2"].map((digit) => ({
    userId: randomUUID(), telegramId: `${unique}${digit}`, steamId: `765${unique}${digit}`,
    matchId: "", momentId: randomUUID(), videoId: randomUUID(),
  }));
  const sign = (telegramId: string) => {
    const params = new URLSearchParams({
      auth_date: String(Math.floor(Date.now() / 1000)),
      user: JSON.stringify({ id: Number(telegramId), language_code: "en" }),
    });
    const text = [...params].sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`).join("\n");
    const secret = createHmac("sha256", "WebAppData").update(token).digest();
    params.set("hash", createHmac("sha256", secret).update(text).digest("hex"));
    return { authorization: `tma ${params}` };
  };

  try {
    for (const person of people) {
      const code = `mini-${person.telegramId}`;
      const job = randomUUID(), demo = randomUUID(), parse = randomUUID();
      const render = randomUUID(), storage = randomUUID(), sha = "a".repeat(64);
      await pool.query("INSERT INTO users (id) VALUES ($1)", [person.userId]);
      await pool.query(
        `INSERT INTO provider_accounts (user_id, provider, provider_user_id, display_name, verified_at)
         VALUES ($1, 'steam', $2, 'Player', NOW()), ($1, 'telegram', $3, 'tg', NOW())`,
        [person.userId, person.steamId, person.telegramId],
      );
      person.matchId = (await pool.query<{ id: string }>(
        "INSERT INTO matches (provider, provider_match_id) VALUES ('steam', $1) RETURNING id", [code],
      )).rows[0].id;
      await pool.query(
        "INSERT INTO match_players (match_id, provider, provider_player_id) VALUES ($1, 'steam', $2)",
        [person.matchId, person.steamId],
      );
      await pool.query(
        `INSERT INTO highlight_jobs (id, user_id, match_id, source_provider, provider_match_id, status, stage, progress)
         VALUES ($1, $2, $3, 'steam', $4, 'completed', 'rendering', 100)`,
        [job, person.userId, person.matchId, code],
      );
      await pool.query(
        `INSERT INTO faceit_demo_acquisitions (id, user_id, match_id, provider_match_id, status,
           storage_id, file_size_bytes, sha256, downloaded_at, expires_at)
         VALUES ($1, $2, $3, $4, 'downloaded', $5, 1024, $6, NOW(), NOW() + INTERVAL '1 day')`,
        [demo, person.userId, person.matchId, code, randomUUID(), sha],
      );
      await pool.query(
        `INSERT INTO faceit_demo_parses (id, highlight_job_id, acquisition_id, user_id, demo_sha256,
           file_size_bytes, parser_name, parser_version, map_name, tick_rate, round_count, kill_count, parsed_at)
         VALUES ($1, $2, $3, $4, $5, 1024, 't', '1', 'de_mirage', 64, 20, 3, NOW())`,
        [parse, job, demo, person.userId, sha],
      );
      await pool.query(
        "INSERT INTO faceit_demo_players (parse_id, steam_id, player_name) VALUES ($1, $2, 'Player')",
        [parse, person.steamId],
      );
      await pool.query(
        "INSERT INTO faceit_demo_rounds (parse_id, round_number, start_tick, end_tick) VALUES ($1, 9, 0, 2000)",
        [parse],
      );
      await pool.query(
        `INSERT INTO faceit_demo_moments (id, parse_id, round_number, moment_key, moment_type,
           player_steam_id, weapon, kill_count, headshot_count, tick, timestamp_ms, clip_start_tick, clip_end_tick)
         VALUES ($1, $2, 9, 'k', 'ace', $3, 'ak47', 5, 1, 500, 7000, 100, 900)`,
        [person.momentId, parse, person.steamId],
      );
      await pool.query(
        `INSERT INTO highlight_render_jobs (id, highlight_job_id, moment_id, parse_id, user_id,
           source_provider, status, quota_period_start)
         VALUES ($1, $2, $3, $4, $5, 'steam', 'completed', date_trunc('month', NOW())::date)`,
        [render, job, person.momentId, parse, person.userId],
      );
      await pool.query(
        `INSERT INTO highlight_videos (id, render_job_id, moment_id, user_id, source_provider, storage_id,
           file_size_bytes, sha256, duration_ms, width, height, video_codec, capture_adapter_version)
         VALUES ($1, $2, $3, $4, 'steam', $5, $6, $7, 15000, 1280, 720, 'h264', 't')`,
        [person.videoId, render, person.momentId, person.userId, storage, content.length,
          createHash("sha256").update(content).digest("hex")],
      );
      await mkdir(join(directory, person.userId), { recursive: true });
      await writeFile(join(directory, person.userId, `${storage}.mp4`), content);
    }

    const [first, second] = people;
    const headers = sign(first.telegramId);
    const me = (await app.inject({ url: "/api/app/me", headers })).json();
    assert.equal(me.language, "en");
    assert.equal(me.account.steamLinked, true);

    const { matches } = (await app.inject({ url: "/api/app/matches", headers })).json();
    assert.equal(matches.length, 1);
    assert.equal(matches[0].state, "ready");
    assert.deepEqual(matches[0].moments.map((item: { id: string }) => item.id), [first.momentId]);

    const { clips } = (await app.inject({ url: "/api/app/clips", headers })).json();
    assert.deepEqual(clips.map((clip: { id: string }) => clip.id), [first.videoId]);
    assert.equal(clips[0].momentId, first.momentId);

    // A <video> element sends no headers, only the address.
    const video = await app.inject({ url: clips[0].video, headers: { range: "bytes=0-2" } });
    assert.equal(video.statusCode, 206);
    assert.equal(video.body, "mp4");
    const stolen = clips[0].video.replace(first.videoId, second.videoId);
    assert.equal((await app.inject({ url: stolen })).statusCode, 401);
    assert.equal((await app.inject({ url: clips[0].video.split("?")[0] })).statusCode, 401);

    const post = (url: string, payload?: object) =>
      app.inject({ method: "POST", url, headers, payload });
    assert.equal((await post(`/api/app/clips/${second.videoId}/send`)).statusCode, 404);
    assert.equal((await post(`/api/app/moments/${second.momentId}/clip`)).statusCode, 404);
    assert.equal((await post("/api/app/settings", {
      language: "ru", delivery: true, autoClips: false,
    })).statusCode, 200);
    const changed = (await app.inject({ url: "/api/app/me", headers })).json();
    assert.equal(changed.language, "ru");
    assert.equal(changed.account.delivery, true);
    assert.equal(changed.account.autoClips, false);
    assert.equal((await post(`/api/app/clips/${first.videoId}/send`)).statusCode, 202);

    // A clip address opens the clip but must never delete it.
    const csrf = { cookie: "fragscope_csrf=x", "x-fragscope-csrf": "x" };
    assert.equal((await app.inject({
      method: "DELETE", url: clips[0].video, headers: csrf,
    })).statusCode, 401);

    // Sharing opens one clip to anyone, closing it kills that address for good.
    const share = (id: string, open: boolean) => post(`/api/app/clips/${id}/share`, { open });
    assert.equal((await share(second.videoId, true)).statusCode, 404);
    assert.equal((await share(second.videoId, false)).statusCode, 404);
    const { sharePath } = (await share(first.videoId, true)).json();
    assert.match(sharePath, /^\/k\/[A-Za-z0-9_-]{16}$/);
    assert.equal((await share(first.videoId, true)).json().sharePath, sharePath);
    assert.equal(
      (await app.inject({ url: "/api/app/clips", headers })).json().clips[0].sharePath, sharePath,
    );
    assert.match((await app.inject(sharePath)).body, /<h1>ACE<\/h1>/);
    const watched = await app.inject({
      url: `${sharePath}/video`, headers: { range: "bytes=0-2" },
    });
    assert.equal(watched.statusCode, 206);
    assert.equal(watched.body, "mp4");
    await pool.query("UPDATE users SET blocked_at = NOW() WHERE id = $1", [first.userId]);
    assert.equal((await app.inject(sharePath)).statusCode, 404);
    await pool.query("UPDATE users SET blocked_at = NULL WHERE id = $1", [first.userId]);
    assert.equal((await share(first.videoId, false)).json().sharePath, null);
    assert.equal((await app.inject(`${sharePath}/video`)).statusCode, 404);
    const reopened = (await share(first.videoId, true)).json().sharePath;
    assert.notEqual(reopened, sharePath);

    await pool.query(
      "INSERT INTO user_video_storage_usage (user_id, stored_video_bytes) VALUES ($1, $2)",
      [first.userId, content.length + 5],
    );
    assert.equal((await post(`/api/app/clips/${second.videoId}/delete`)).statusCode, 404);
    assert.equal((await post(`/api/app/clips/${first.videoId}/delete`)).statusCode, 200);
    assert.equal((await post(`/api/app/clips/${first.videoId}/delete`)).statusCode, 404);
    assert.deepEqual(await readdir(join(directory, first.userId)), []);
    assert.equal((await app.inject(reopened)).statusCode, 404);
    assert.equal((await readdir(join(directory, second.userId))).length, 1);
    const usage = await pool.query(
      "SELECT stored_video_bytes::int AS bytes FROM user_video_storage_usage WHERE user_id = $1",
      [first.userId],
    );
    assert.equal(usage.rows[0].bytes, 5);
    const left = (await app.inject({ url: "/api/app/matches", headers })).json().matches[0].moments[0];
    assert.equal(left.clip, null);
    assert.equal(left.canCreate, true);
  } finally {
    for (const person of people) {
      await pool.query("DELETE FROM users WHERE id = $1", [person.userId]);
      if (person.matchId) await pool.query("DELETE FROM matches WHERE id = $1", [person.matchId]);
      await pool.query("DELETE FROM telegram_bot_users WHERE telegram_user_id = $1", [person.telegramId]);
    }
    await app.close();
    await pool.end();
    await rm(directory, { recursive: true, force: true });
  }
});
