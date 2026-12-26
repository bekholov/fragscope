import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  backUpDatabase,
  backupTime,
  dumpDatabase,
  keptBackups,
  runDatabaseBackups,
} from "../src/background/databaseBackup.js";
import { keepRunning } from "../src/background/keepRunning.js";

function memoryBucket(names: string[] = []) {
  const files = new Set(names);
  return {
    files,
    list: async (prefix: string) => [...files].filter((name) => name.startsWith(prefix)),
    upload: async (name: string) => void files.add(name),
    delete: async (name: string) => void files.delete(name),
  };
}
const day = (number: number) =>
  `backups/nishon-2026-11-${String(number).padStart(2, "0")}T03-00-00Z.dump`;
const dump = (path: string) => writeFile(path, "PGDMP");

test("a stopped background job starts again until it is told to end", async () => {
  const controller = new AbortController();
  const errors: unknown[] = [];
  let runs = 0;
  await keepRunning(async () => {
    runs += 1;
    if (runs === 3) controller.abort();
    if (runs !== 2) throw new Error("lost");
  }, { signal: controller.signal, retryMs: 1, onError: (error) => errors.push(error) });
  assert.equal(runs, 3);
  assert.equal(errors.length, 1);
});

test("the newest copies are kept and other files are left alone", async () => {
  const bucket = memoryBucket([
    ...Array.from({ length: keptBackups }, (_, index) => day(index + 1)),
    "backups/notes.txt", "videos/a.mp4",
  ]);
  const name = await backUpDatabase(bucket, new Date("2026-12-24T10:11:12.345Z"), dump);
  assert.equal(name, "backups/nishon-2026-12-24T10-11-12Z.dump");
  assert.equal(backupTime(name), Date.parse("2026-12-24T10:11:12Z"));
  // Copies made under the old name still count.
  assert.equal(backupTime(name.replace("nishon", "fragscope")), backupTime(name));
  assert.equal(bucket.files.has(day(1)), false);
  assert.equal(bucket.files.has(day(2)), true);
  assert.equal(bucket.files.size, keptBackups + 2);

  const before = [...bucket.files];
  await assert.rejects(backUpDatabase(bucket, new Date(), async () => {
    throw new Error("pg_dump_failed");
  }));
  assert.deepEqual([...bucket.files], before);
});

test("a copy is made only when the last one is a day old", async () => {
  const run = async (names: string[]) => {
    const bucket = memoryBucket(names);
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    const done: string[] = [];
    const errors: unknown[] = [];
    await runDatabaseBackups({
      bucket, dump, signal: controller.signal,
      onDone: (name) => done.push(name), onError: (error) => errors.push(error),
    });
    assert.deepEqual(errors, []);
    return done.length;
  };
  const at = (hoursAgo: number) => `backups/nishon-${new Date(Date.now() - hoursAgo * 3_600_000)
    .toISOString().slice(0, 19).replaceAll(":", "-")}Z.dump`;
  assert.equal(await run([]), 1);
  assert.equal(await run([at(2), at(50)]), 0);
  assert.equal(await run([at(25)]), 1);
});

test("a real dump can be restored", {
  skip: !process.env.TEST_PG_DUMP_RESTORE && "Set TEST_PG_DUMP_RESTORE and PG_DUMP_PATH",
}, async () => {
  const directory = await mkdtemp(join(tmpdir(), "nishon-dump-"));
  try {
    const path = join(directory, "database.dump");
    await dumpDatabase(path);
    assert.equal((await readFile(path)).subarray(0, 5).toString(), "PGDMP");
    const restored = spawnSync(join(dirname(process.env.PG_DUMP_PATH!), "pg_restore"), [
      "--no-owner", "--no-acl", "--exit-on-error", "-d", process.env.TEST_PG_DUMP_RESTORE!, path,
    ], { encoding: "utf8" });
    assert.equal(restored.status, 0, restored.stderr);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
