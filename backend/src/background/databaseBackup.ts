import { spawn } from "node:child_process";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { config } from "../config.js";
import { digestFile, type R2Bucket } from "../storage/r2.js";

export const backupPrefix = "backups/";
export const keptBackups = 14;
const backupIntervalMs = 24 * 60 * 60_000;
const checkIntervalMs = 60 * 60_000;

type Bucket = Pick<R2Bucket, "list" | "upload" | "delete">;

function backupName(time: Date): string {
  return `${backupPrefix}nishon-${time.toISOString().slice(0, 19).replaceAll(":", "-")}Z.dump`;
}

export function backupTime(name: string): number {
  const parts = /^backups\/(?:nishon|fragscope)-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)Z\.dump$/.exec(name);
  return parts ? Date.parse(`${parts[1]}T${parts[2]}:${parts[3]}:${parts[4]}Z`) : Number.NaN;
}

// Newest first. Anything else kept under the same prefix is left alone.
export async function listBackups(bucket: Pick<Bucket, "list">): Promise<string[]> {
  return (await bucket.list(backupPrefix))
    .filter((name) => Number.isFinite(backupTime(name)))
    .sort((left, right) => backupTime(right) - backupTime(left));
}

export async function dumpDatabase(destination: string): Promise<void> {
  const url = new URL(config.DATABASE_URL);
  const exitCode = await new Promise<number | null>((resolve, reject) => {
    const child = spawn(
      config.PG_DUMP_PATH,
      ["--format=custom", "--no-owner", "--no-acl", "--no-password", `--file=${destination}`],
      {
        stdio: "ignore",
        windowsHide: true,
        timeout: 30 * 60_000,
        // The password goes through the environment: arguments are visible to
        // every process. The program gets none of the server's other secrets.
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          PGHOST: url.hostname.replace(/^\[|\]$/g, ""),
          PGPORT: url.port || "5432",
          PGUSER: decodeURIComponent(url.username),
          PGPASSWORD: decodeURIComponent(url.password),
          PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
          PGSSLMODE: config.DATABASE_SSL_MODE === "verify" ? "verify-full" : "prefer",
          PGSSLROOTCERT: config.DATABASE_SSL_MODE === "verify" ? "system" : undefined,
          PGCONNECT_TIMEOUT: "20",
        },
      },
    );
    child.once("error", () => reject(new Error("pg_dump_not_started")));
    child.once("close", resolve);
  });
  if (exitCode !== 0) throw new Error("pg_dump_failed");
  const file = await open(destination);
  try {
    const { buffer } = await file.read(Buffer.alloc(5), 0, 5, 0);
    if (buffer.toString("latin1") !== "PGDMP") throw new Error("pg_dump_output_invalid");
  } finally {
    await file.close();
  }
}

export async function backUpDatabase(
  bucket: Bucket,
  now = new Date(),
  dump: (destination: string) => Promise<void> = dumpDatabase,
): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), "nishon-backup-"));
  try {
    const path = join(directory, "database.dump");
    await dump(path);
    const name = backupName(now);
    await bucket.upload(name, path, "application/octet-stream", await digestFile(path));
    // Old copies go only after the new one is safely stored.
    for (const old of (await listBackups(bucket)).slice(keptBackups)) await bucket.delete(old);
    return name;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/**
 * Stores a copy once a day. The bucket itself remembers when the last one was
 * made, so restarts neither skip a day nor add extra copies.
 */
export async function runDatabaseBackups(options: {
  bucket: Bucket;
  signal: AbortSignal;
  onDone: (name: string) => void;
  onError: (error: unknown) => void;
  dump?: (destination: string) => Promise<void>;
}): Promise<void> {
  while (!options.signal.aborted) {
    try {
      const newest = (await listBackups(options.bucket))[0];
      if (!newest || Date.now() - backupTime(newest) >= backupIntervalMs) {
        options.onDone(await backUpDatabase(options.bucket, new Date(), options.dump));
      }
    } catch (error) {
      options.onError(error);
    }
    await wait(checkIntervalMs, undefined, { signal: options.signal }).catch(() => undefined);
  }
}
