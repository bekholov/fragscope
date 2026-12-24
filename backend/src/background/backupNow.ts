import { resolve } from "node:path";
import { r2Bucket } from "../storage/r2.js";
import { backUpDatabase, listBackups } from "./databaseBackup.js";

// npm run backup               stores a copy now
// npm run backup -- --download saves the newest copy in the current folder
if (!r2Bucket) {
  console.error("R2 is not configured");
  process.exitCode = 1;
} else if (process.argv.includes("--download")) {
  const newest = (await listBackups(r2Bucket))[0];
  if (!newest) {
    console.error("There is no backup yet");
    process.exitCode = 1;
  } else {
    const path = resolve(newest.split("/")[1]);
    await r2Bucket.download(newest, path, 20 * 1024 ** 3);
    console.log(`Saved ${path}`);
  }
} else {
  console.log(`Stored ${await backUpDatabase(r2Bucket)}`);
}
