import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { test } from "node:test";
import { gzipSync, zstdCompressSync } from "node:zlib";
import cookie from "@fastify/cookie";
import Fastify from "fastify";
import { pool } from "../src/db/pool.js";
import type { DemoParserOutput } from "../src/highlights/demoEventModel.js";
import { registerDemoUploadRoutes } from "../src/highlights/demoUploadRoutes.js";
import { LocalDemoPartStore, uploadPartBytes } from "../src/highlights/demoUploadParts.js";
import {
  claimDemoUpload, cleanDemoUploads, processDemoUpload,
} from "../src/highlights/demoUploadWorker.js";
import { listUserFaceitDemoMoments } from "../src/highlights/momentService.js";
import { LocalPrivateDemoStorage } from "../src/highlights/storage.js";

const enabled = process.env.RUN_DATABASE_TESTS === "true";

/** Bytes that begin like a demo recorded by the named server. */
function fakeDemo(server: string, size: number): Buffer {
  const name = Buffer.from(server);
  const message = Buffer.concat([Buffer.from([0x1a, name.length]), name]);
  const start = Buffer.concat([
    Buffer.from("PBDEMS2\0"), Buffer.alloc(8), Buffer.from([1, 0, message.length]), message,
  ]);
  const demo = Buffer.alloc(size);
  for (let index = 0; index < size; index += 1) demo[index] = (index * 7919 + (index >> 8)) & 0xff;
  start.copy(demo);
  return demo;
}

test("a demo sent in parts becomes the sender's match", { skip: !enabled }, async (context) => {
  const directory = await mkdtemp(join(tmpdir(), "nishon-upload-"));
  const store = new LocalDemoPartStore(directory);
  const storage = new LocalPrivateDemoStorage(join(directory, "demos"));
  const userId = randomUUID();
  const otherId = randomUUID();
  const steamId = `7656119${String(Date.now()).slice(-10)}`;
  const app = Fastify();
  await app.register(cookie);
  registerDemoUploadRoutes(app, {
    store,
    getUserId: async (request) => String(request.headers["x-user"] ?? "") || null,
  });
  context.after(async () => {
    await app.close();
    await pool.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [[userId, otherId]]);
    await pool.query("DELETE FROM matches WHERE id IN (SELECT match_id FROM match_players WHERE provider_player_id = $1)", [steamId]);
    await pool.end();
    await rm(directory, { recursive: true, force: true });
  });
  await pool.query("INSERT INTO users (id) VALUES ($1), ($2)", [userId, otherId]);

  const call = async (method: "GET" | "POST" | "DELETE", path: string, body?: Buffer | object, user: string = userId) => {
    const response = await app.inject({
      method,
      url: `/api/player/demo-uploads${path}`,
      headers: {
        "x-user": user,
        ...(Buffer.isBuffer(body) ? { "content-type": "application/octet-stream" } : {}),
      },
      ...(body ? { payload: body } : {}),
    });
    return { status: response.statusCode, body: response.json() };
  };
  const send = async (file: Buffer) => {
    const started = await call("POST", "", { size: file.length });
    assert.equal(started.status, 200);
    const { id, part_count: count } = started.body.upload;
    for (let part = count - 1; part >= 0; part -= 1) {
      const bytes = file.subarray(part * uploadPartBytes, (part + 1) * uploadPartBytes);
      assert.equal((await call("POST", `/${id}/parts/${part}`, bytes)).status, 200);
    }
    return id as string;
  };
  const demoWith = (...ids: string[]) => ({
    parse: async () => ({
      mapName: "de_mirage", players: ids.map((id) => ({ steamId: id, name: "x", teamNumber: 2 })),
    }) as unknown as DemoParserOutput,
    storage,
  });
  const work = async (options: Parameters<typeof processDemoUpload>[2]) => {
    const upload = await claimDemoUpload();
    assert.ok(upload);
    await processDemoUpload(upload, store, options);
    return (await call("GET", "/latest")).body.upload;
  };

  assert.equal((await call("POST", "", { size: 5000 }, "")).status, 401);
  assert.equal((await call("POST", "", { size: 5000 })).body.code, "steam_account_not_linked");
  await pool.query(
    `INSERT INTO provider_accounts (user_id, provider, provider_user_id, verified_at)
     VALUES ($1, 'steam', $2, NOW())`,
    [userId, steamId],
  );
  assert.equal((await call("POST", "", { size: 5e9 })).body.code, "file_too_large");

  // Refused parts.
  const first = (await call("POST", "", { size: uploadPartBytes + 10 })).body.upload;
  assert.equal((await call("POST", `/${first.id}/parts/1`, Buffer.alloc(11))).body.code, "upload_part_size");
  assert.equal((await call("POST", `/${first.id}/parts/2`, Buffer.alloc(10))).status, 404);
  assert.equal(
    (await call("POST", `/${first.id}/parts/0`, Buffer.alloc(uploadPartBytes))).body.code,
    "unsupported_demo_file",
  );
  assert.equal((await call("POST", `/${first.id}/parts/1`, Buffer.alloc(10), otherId)).status, 404);
  assert.equal((await call("POST", `/${first.id}/complete`)).body.code, "upload_incomplete");
  assert.equal((await call("DELETE", `/${first.id}`, undefined, otherId)).status, 200);
  assert.equal((await call("GET", "/latest")).body.upload.status, "uploading");

  // A new file takes the place of the unfinished one.
  const faceit = fakeDemo("FACEIT.com register to play here", uploadPartBytes * 2 + 123);
  const packed = zstdCompressSync(faceit);
  assert.ok(packed.length > 1024);
  const id = await send(packed);
  assert.equal((await call("POST", `/${id}/complete`)).body.upload.status, "queued");
  assert.equal((await call("POST", "", { size: 5000 })).body.code, "upload_in_progress");
  assert.equal((await work(demoWith(steamId))).status, "completed");
  assert.deepEqual(await readdir(join(directory, "uploads")), []);
  const { processing } = await listUserFaceitDemoMoments(userId);
  assert.equal(processing.length, 1);
  assert.equal(processing[0].is_faceit, true);

  // The same demo again, in another packing, adds nothing.
  await call("POST", `/${await send(gzipSync(faceit))}/complete`);
  assert.equal((await work(demoWith(steamId))).status, "completed");
  assert.equal((await listUserFaceitDemoMoments(userId)).processing.length, 1);
  assert.equal((await readdir(join(directory, "demos", userId))).length, 1);

  // Someone else's match, and an archive that ends too soon.
  await call("POST", `/${await send(fakeDemo("Valve", 9000))}/complete`);
  const strange = await work(demoWith("76561190000000000"));
  assert.deepEqual([strange.status, strange.error_code], ["failed", "player_not_in_demo"]);
  await call("POST", `/${await send(packed.subarray(0, packed.length - 500))}/complete`);
  const broken = await work(demoWith(steamId));
  assert.deepEqual([broken.status, broken.error_code], ["failed", "demo_archive_broken"]);
  assert.equal((await readdir(join(directory, "demos", userId))).length, 1);

  // By FACEIT's download link.
  const link = `https://demos-europe-central-faceit-cdn.s3.eu-central-003.backblazeb2.com/cs2/1-${randomUUID()}-1-1.dem.zst`;
  const beat = await pool.query("DELETE FROM service_heartbeats WHERE name = 'parser' RETURNING *");
  assert.equal(beat.rowCount, 0);
  assert.equal((await call("POST", "/link", { url: link })).body.code, "demo_link_unavailable");
  await pool.query("INSERT INTO service_heartbeats (name, started_at) VALUES ('parser', NOW())");
  assert.equal((await call("POST", "/link", { url: "https://example.com/a.dem" })).body.code, "demo_link_not_allowed");
  assert.equal((await call("POST", "/link", { url: link }, otherId)).body.code, "steam_account_not_linked");
  const linked = async (statusCode: number, bytes: Buffer) => {
    const queued = (await call("POST", "/link", { url: link })).body.upload;
    assert.equal(queued.status, "queued");
    assert.ok(!JSON.stringify(queued).includes("backblaze"));
    assert.equal(await claimDemoUpload(), null);
    const upload = await claimDemoUpload("link");
    assert.ok(upload);
    await processDemoUpload(upload, store, {
      ...demoWith(steamId),
      transport: async () => ({
        statusCode, headers: { "content-length": String(bytes.length) },
        body: Readable.from([bytes], { objectMode: false }),
      }),
    });
    const kept = await pool.query("SELECT source_url FROM demo_uploads WHERE id = $1", [upload.id]);
    assert.equal(kept.rows[0].source_url, null);
    return (await call("GET", "/latest")).body.upload;
  };
  const late = await linked(403, Buffer.from("expired"));
  assert.deepEqual([late.status, late.error_code], ["failed", "demo_link_expired"]);
  const arrived = await linked(200, zstdCompressSync(fakeDemo("FACEIT.com register to play here", 7000)));
  assert.deepEqual([arrived.status, arrived.percent], ["completed", 100]);
  assert.equal((await listUserFaceitDemoMoments(userId)).processing.length, 2);
  await pool.query("DELETE FROM service_heartbeats WHERE name = 'parser'");

  // Left halfway.
  const left = (await call("POST", "", { size: 5000 })).body.upload.id;
  await pool.query("UPDATE demo_uploads SET updated_at = NOW() - INTERVAL '2 hours' WHERE id = $1", [left]);
  await cleanDemoUploads(store);
  assert.equal((await call("GET", "/latest")).body.upload.error_code, "upload_abandoned");

  await pool.query(
    `INSERT INTO demo_uploads (user_id, byte_size, part_count, status)
     SELECT $1, 5000, 1, 'failed' FROM generate_series(1, 10)`,
    [userId],
  );
  assert.equal((await call("POST", "", { size: 5000 })).body.code, "daily_upload_limit_reached");
});
