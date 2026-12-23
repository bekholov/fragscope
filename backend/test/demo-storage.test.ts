import assert from "node:assert/strict";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import test from "node:test";
import { DemoAcquisitionError } from "../src/highlights/errors.js";
import { LocalPrivateDemoStorage } from "../src/highlights/storage.js";

const userId = "9c6d87fa-e521-4419-91d2-51f65e99a7c3";
const storageId = "a39b53ac-7799-4c1b-a176-3fa364f2398c";
const demoBytes = Buffer.concat([
  Buffer.from("PBDEMS2", "ascii"),
  Buffer.from([0, 1, 2, 3, 4]),
]);

async function withStorage(
  callback: (root: string, storage: LocalPrivateDemoStorage) => Promise<void>,
) {
  const root = await mkdtemp(join(tmpdir(), "fragscope-demo-storage-"));
  try {
    await callback(root, new LocalPrivateDemoStorage(root));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("private storage validates demo format, size and transfer length", async () => {
  await withStorage(async (root, storage) => {
    let validating = false;
    const stored = await storage.put(
      userId,
      storageId,
      Readable.from([demoBytes]),
      {
        maxBytes: 1024,
        expectedBytes: demoBytes.length,
        onDownloaded: async () => { validating = true; },
      },
    );

    assert.equal(validating, true);
    assert.equal(stored.byteSize, demoBytes.length);
    assert.equal(stored.sha256.length, 64);
    assert.deepEqual(
      await readFile(join(root, userId, `${storageId}.dem`)),
      demoBytes,
    );
    assert.equal(
      await storage.verifyStoredDemo(
        userId,
        storageId,
        stored.byteSize,
        stored.sha256,
      ),
      join(root, userId, `${storageId}.dem`),
    );
  });
});

test("private storage detects modifications after acquisition validation", async () => {
  await withStorage(async (root, storage) => {
    const stored = await storage.put(
      userId,
      storageId,
      Readable.from([demoBytes]),
      {
        maxBytes: 1024,
        expectedBytes: demoBytes.length,
        onDownloaded: async () => {},
      },
    );
    await writeFile(
      join(root, userId, `${storageId}.dem`),
      Buffer.concat([demoBytes.subarray(0, -1), Buffer.from([255])]),
    );

    await assert.rejects(
      storage.verifyStoredDemo(userId, storageId, stored.byteSize, stored.sha256),
      /stored_demo_integrity_failed/,
    );
  });
});

test("private storage removes partial files when format or integrity checks fail", async () => {
  await withStorage(async (root, storage) => {
    await assert.rejects(
      storage.put(
        userId,
        storageId,
        Readable.from([Buffer.from("not-a-demo")]),
        {
          maxBytes: 1024,
          expectedBytes: null,
          onDownloaded: async () => {},
        },
      ),
      (error: unknown) =>
        error instanceof DemoAcquisitionError &&
        error.code === "invalid_demo_format",
    );
    await assert.rejects(
      readFile(join(root, userId, `${storageId}.part`)),
    );
    await assert.rejects(
      readFile(join(root, userId, `${storageId}.dem`)),
    );
  });
});

test("private storage enforces configured size and declared content length", async () => {
  await withStorage(async (_root, storage) => {
    await assert.rejects(
      storage.put(
        userId,
        storageId,
        Readable.from([demoBytes]),
        {
          maxBytes: demoBytes.length - 1,
          expectedBytes: null,
          onDownloaded: async () => {},
        },
      ),
      (error: unknown) =>
        error instanceof DemoAcquisitionError &&
        error.code === "file_too_large",
    );
    await assert.rejects(
      storage.put(
        userId,
        storageId,
        Readable.from([demoBytes]),
        {
          maxBytes: 1024,
          expectedBytes: demoBytes.length + 1,
          onDownloaded: async () => {},
        },
      ),
      (error: unknown) =>
        error instanceof DemoAcquisitionError &&
        error.code === "content_length_mismatch",
    );
  });
});

test("local storage isolates users and never accepts path-like identifiers", async () => {
  await withStorage(async (root, storage) => {
    const otherUserId = "01fb3e4c-44b7-46e5-9f62-2da365187d3a";
    await storage.put(userId, storageId, Readable.from([demoBytes]), {
      maxBytes: 1024,
      expectedBytes: demoBytes.length,
      onDownloaded: async () => {},
    });
    await storage.put(otherUserId, storageId, Readable.from([demoBytes]), {
      maxBytes: 1024,
      expectedBytes: demoBytes.length,
      onDownloaded: async () => {},
    });

    assert.deepEqual(await readFile(join(root, userId, `${storageId}.dem`)), demoBytes);
    assert.deepEqual(await readFile(join(root, otherUserId, `${storageId}.dem`)), demoBytes);
    await assert.rejects(
      storage.delete(userId, "..\\outside"),
      /invalid_storage_identifier/,
    );
    await storage.delete(userId, storageId);
    await assert.rejects(readFile(join(root, userId, `${storageId}.dem`)));
  });
});

test("local storage refuses paths inside frontend public directories", () => {
  assert.throws(
    () => new LocalPrivateDemoStorage(resolve(process.cwd(), "public", "private")),
    /outside public frontend directories/,
  );
});

test("local storage removes only old untracked demo files", async () => {
  await withStorage(async (root, storage) => {
    const userDirectory = join(root, userId);
    await mkdir(userDirectory, { recursive: true });
    const orphanId = "65cf6b2b-a8c0-4e50-b759-517b2019b38e";
    await writeFile(join(userDirectory, `${orphanId}.part`), "partial");
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await utimes(join(userDirectory, `${orphanId}.part`), old, old);

    const removed = await storage.removeUntrackedFiles(new Set(), new Date());
    assert.equal(removed, 1);
    await assert.rejects(readFile(join(userDirectory, `${orphanId}.part`)));
  });
});
