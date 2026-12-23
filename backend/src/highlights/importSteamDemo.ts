import { resolve } from "node:path";
import { pool } from "../db/pool.js";
import { DemoAcquisitionError } from "./errors.js";
import { DemoParserProcessError } from "./parserProcess.js";
import { importSteamDemo } from "./steamDemoImport.js";

const [demoPath, steamId] = process.argv.slice(2);

try {
  if (!demoPath || !/^[0-9]{17}$/.test(steamId ?? "")) {
    throw new DemoAcquisitionError("usage_demo_path_and_steam_id", false);
  }
  console.log(JSON.stringify(await importSteamDemo(resolve(demoPath), steamId)));
} catch (error) {
  console.error(JSON.stringify({
    stage: "steam_demo_import",
    code: error instanceof DemoAcquisitionError || error instanceof DemoParserProcessError
      ? error.code
      : "import_failed",
  }));
  process.exitCode = 1;
} finally {
  await pool.end();
}
