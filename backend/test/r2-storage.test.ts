import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "fastify";
import test from "node:test";
import { parseBackendConfig } from "../src/config.js";
import { R2DemoPartStore } from "../src/highlights/demoUploadParts.js";
import { R2VideoStorage } from "../src/highlights/r2VideoStorage.js";
import { LocalPrivateVideoStorage } from "../src/highlights/videoStorage.js";
import { registerHighlightVideoRoutes } from "../src/highlights/videoRoutes.js";
import { R2Bucket, R2Error } from "../src/storage/r2.js";

// Stands in for the bucket: keeps files in memory and checks what R2 checks.
async function fakeBucket() {
  const files = new Map<string, Buffer>();
  const requests: IncomingMessage[] = [];
  const failures: number[] = [];
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    requests.push(request);
    const failure = failures.shift();
    if (failure) return void response.writeHead(failure).end();
    const url = new URL(request.url!, "http://bucket");
    const key = url.pathname.slice("/clips/".length);
    if (!request.headers.authorization && !url.searchParams.has("X-Amz-Signature")) {
      return void response.writeHead(403).end();
    }
    if (request.method === "PUT") {
      const md5 = createHash("md5").update(body).digest("base64");
      if (request.headers["content-md5"] !== md5) return void response.writeHead(400).end();
      files.set(key, body);
      return void response.end();
    }
    if (request.method === "DELETE") {
      files.delete(key);
      return void response.writeHead(204).end();
    }
    if (url.searchParams.get("list-type") === "2") {
      const names = [...files.keys()]
        .filter((name) => name.startsWith(url.searchParams.get("prefix")!));
      return void response.end(names.map((name) => `<Key>${name}</Key>`).join(""));
    }
    const file = files.get(key);
    if (!file) return void response.writeHead(404).end();
    response.end(file);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const bucket = new R2Bucket({
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    bucket: "clips",
    accessKeyId: "id",
    secretAccessKey: "very-secret",
  }, 1);
  return {
    files, requests, failures, bucket,
    close: () => new Promise((resolve) => {
      server.closeAllConnections();
      server.close(resolve);
    }),
  };
}

test("parts of an uploaded demo pass through the bucket", async () => {
  const fake = await fakeBucket();
  try {
    const store = new R2DemoPartStore(fake.bucket);
    const id = randomUUID();
    await store.write(id, 0, Buffer.from("first"));
    await store.write(id, 1, Buffer.from("second"));
    assert.deepEqual([...fake.files.keys()], [`uploads/${id}/0`, `uploads/${id}/1`]);
    assert.equal((await store.read(id, 1)).toString(), "second");
    await store.remove(id, 2);
    assert.equal(fake.files.size, 0);
    assert.throws(() => store.write("../clips", 0, Buffer.from("x")));
  } finally {
    await fake.close();
  }
});

test("clips are stored in, read from and removed from the bucket", async () => {
  const fake = await fakeBucket();
  const directory = await mkdtemp(join(tmpdir(), "fragscope-r2-"));
  try {
    const storage = new R2VideoStorage(fake.bucket);
    const userId = randomUUID();
    const path = join(directory, "clip.mp4");
    const content = Buffer.alloc(300_000, "clip");
    await writeFile(path, content);

    // A short outage must not cost a finished recording.
    fake.failures.push(503, 500);
    const stored = await storage.storeValidatedFile(userId, path, 1_000_000);
    const name = `videos/${userId}/${stored.storageId}.mp4`;
    assert.deepEqual(fake.files.get(name), content);
    assert.equal(stored.sha256, createHash("sha256").update(content).digest("hex"));
    assert.equal(fake.requests.at(-1)!.headers["content-length"], String(content.length));
    await assert.rejects(storage.storeValidatedFile(userId, path, 10), /size_limit/);

    let used = "";
    const read = await storage.withVerifiedFile(
      userId, stored.storageId, stored.byteSize, stored.sha256,
      async (file) => { used = file; return readFile(file); },
    );
    assert.deepEqual(read, content);
    assert.equal(existsSync(used), false);

    fake.files.set(name, Buffer.alloc(content.length, "other"));
    await assert.rejects(storage.withVerifiedFile(
      userId, stored.storageId, stored.byteSize, stored.sha256, async () => undefined,
    ), /integrity/);
    fake.files.set(name, Buffer.alloc(content.length + 1));
    await assert.rejects(storage.withVerifiedFile(
      userId, stored.storageId, stored.byteSize, stored.sha256, async () => undefined,
    ), /size_limit/);

    await storage.delete(userId, stored.storageId);
    assert.equal(fake.files.size, 0);
    await assert.rejects(storage.withVerifiedFile(
      userId, stored.storageId, stored.byteSize, stored.sha256, async () => undefined,
    ), (error) => error instanceof R2Error && error.status === 404);
    await assert.rejects(storage.delete("../other", stored.storageId), /identifier/);

    fake.failures.push(500, 500, 500, 500);
    await assert.rejects(fake.bucket.list("x"), (error) =>
      error instanceof R2Error && error.status === 500);
  } finally {
    await fake.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test("only the owner is sent to a short-lived link", async () => {
  const fake = await fakeBucket();
  const app = Fastify();
  const videoId = randomUUID();
  const userId = randomUUID();
  const [storageId, thumbnailStorageId] = [randomUUID(), randomUUID()];
  registerHighlightVideoRoutes(app, {
    getUserId: async (request) => request.headers.authorization === "owner" ? userId : null,
    listVideos: async () => [],
    findVideo: async (_user, id) => id === videoId ? {
      videoId, storageId, fileSizeBytes: 5, sha256: "a".repeat(64),
      thumbnailStorageId, thumbnailFileSizeBytes: 5, thumbnailSha256: "a".repeat(64),
      vertical: null,
    } : null,
    storage: new R2VideoStorage(fake.bucket),
  });
  const address = `/api/player/highlights/videos/${videoId}`;
  const get = (url: string, authorization = "owner") =>
    app.inject({ url, headers: { authorization } });
  try {
    assert.equal((await get(address, "someone")).statusCode, 401);
    assert.equal((await get(address.replace(videoId, randomUUID()))).statusCode, 404);

    const watch = await get(address);
    assert.equal(watch.statusCode, 302);
    assert.equal(watch.headers["cache-control"], "private, no-store");
    const link = new URL(watch.headers.location!);
    assert.equal(link.pathname, `/clips/videos/${userId}/${storageId}.mp4`);
    assert.equal(link.searchParams.get("X-Amz-Expires"), "10800");
    assert.ok(link.searchParams.get("X-Amz-Signature"));
    assert.ok(!link.href.includes("very-secret"));
    assert.match(link.searchParams.get("response-content-disposition")!, /^inline/);

    // An older clip has no vertical copy.
    assert.equal((await get(`${address}?format=vertical`)).statusCode, 404);
    const download = new URL((await get(`${address}?download=1`)).headers.location!);
    assert.match(download.searchParams.get("response-content-disposition")!, /^attachment/);
    const picture = new URL((await get(`${address}/thumbnail`)).headers.location!);
    assert.equal(picture.pathname, `/clips/videos/${userId}/${thumbnailStorageId}.jpg`);
  } finally {
    await app.close();
    await fake.close();
  }
});

test("R2 and bot settings are checked together", () => {
  const all = {
    ...process.env,
    R2_ENDPOINT: `https://${"a".repeat(32)}.r2.cloudflarestorage.com`,
    R2_BUCKET: "fragscope", R2_ACCESS_KEY_ID: "id", R2_SECRET_ACCESS_KEY: "secret",
    RUN_TELEGRAM_BOT: "true", RUN_DATABASE_BACKUP: "true", TELEGRAM_BOT_TOKEN: "1:a",
  };
  assert.equal(parseBackendConfig(all).RUN_TELEGRAM_BOT, true);
  assert.throws(() => parseBackendConfig({ ...all, R2_BUCKET: "" }), /R2_BUCKET/);
  assert.throws(() => parseBackendConfig({ ...all, R2_ENDPOINT: "https://evil.example" }), /R2_ENDPOINT/);
  assert.throws(() => parseBackendConfig({ ...all, TELEGRAM_BOT_TOKEN: "" }), /TELEGRAM_BOT_TOKEN/);
  const none = { R2_ENDPOINT: "", R2_BUCKET: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "" };
  assert.throws(() => parseBackendConfig({ ...all, ...none }), /R2_ENDPOINT/);
  const off = parseBackendConfig({
    ...all, ...none, RUN_DATABASE_BACKUP: "false", RUN_TELEGRAM_BOT: "false",
  });
  assert.equal(off.R2_ENDPOINT, undefined);
});

test("all clips of one person are deleted and nobody else's", async () => {
  const fake = await fakeBucket();
  const directory = await mkdtemp(join(tmpdir(), "fragscope-r2-"));
  try {
    const path = join(directory, "clip.mp4");
    await writeFile(path, "clip");
    const [leaving, staying] = [randomUUID(), randomUUID()];
    const storage = new R2VideoStorage(fake.bucket);
    const local = new LocalPrivateVideoStorage(join(directory, "videos"));
    for (let clip = 0; clip < 10; clip += 1) await storage.storeValidatedFile(leaving, path, 100);
    await storage.storeThumbnail(leaving, path, 100);
    await storage.storeValidatedFile(staying, path, 100);
    await storage.deleteAll(leaving);
    assert.equal(fake.files.size, 1);
    assert.match([...fake.files.keys()][0], new RegExp(staying));

    await local.storeValidatedFile(leaving, path, 100);
    await local.storeValidatedFile(staying, path, 100);
    await local.deleteAll(leaving);
    await local.deleteAll(leaving);
    assert.equal(existsSync(join(directory, "videos", leaving)), false);
    assert.equal(existsSync(join(directory, "videos", staying)), true);
    // Never a folder of someone's choosing.
    await assert.rejects(local.deleteAll(".."));
    await assert.rejects(local.deleteAll(""));
    await assert.rejects(storage.deleteAll(""));
  } finally {
    await fake.close();
    await rm(directory, { recursive: true, force: true });
  }
});
