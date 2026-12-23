import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { LocalPrivateVideoStorage } from "../src/highlights/videoStorage.js";

test("private video storage scopes files to an owner and verifies content hashes", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "fragscope-video-storage-"));
  const inputPath = resolve(root, "rendered.mp4");
  const storageRoot = resolve(root, "private");
  const storage = new LocalPrivateVideoStorage(storageRoot);
  const userId = "11111111-1111-4111-8111-111111111111";
  await writeFile(inputPath, Buffer.from("validated-render-output"));

  try {
    const stored = await storage.storeValidatedFile(
      userId,
      inputPath,
      1024,
    );
    assert.equal(stored.byteSize, 23);
    assert.equal(
      stored.sha256,
      createHash("sha256").update("validated-render-output").digest("hex"),
    );
    await storage.resolveVerifiedFile(
      userId,
      stored.storageId,
      stored.byteSize,
      stored.sha256,
    );
    await assert.rejects(
      storage.resolveVerifiedFile(
        "22222222-2222-4222-8222-222222222222",
        stored.storageId,
        stored.byteSize,
        stored.sha256,
      ),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
