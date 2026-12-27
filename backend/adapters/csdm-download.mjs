// Nishon demo downloader for CS Demo Manager (https://cs-demo-manager.com).
//
// Reads one `nishon-cs2-demo-download-v1` JSON object from stdin, downloads
// the match of the share code and writes the unpacked demo to `outputPath`.
// Exits with a non-zero code and a JSON error code on stderr on failure.
// Requires Windows, Steam running and logged in, and CS Demo Manager.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readdir, rename, rm } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { steamProblem } from "./steam.mjs";

const maxInputBytes = 64_000;
const maxOutputBytes = 1_000_000;

class DownloadError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

async function readRequest() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > maxInputBytes) throw new DownloadError("request_too_large");
    chunks.push(chunk);
  }
  let request;
  try {
    request = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new DownloadError("request_invalid");
  }
  if (
    request?.protocol !== "nishon-cs2-demo-download-v1" ||
    typeof request.shareCode !== "string" ||
    !/^CSGO(-[A-Za-z0-9]{5}){5}$/.test(request.shareCode) ||
    typeof request.outputPath !== "string" ||
    !isAbsolute(request.outputPath) ||
    !request.outputPath.toLowerCase().endsWith(".dem")
  ) {
    throw new DownloadError("request_invalid");
  }
  return request;
}

function run(command, args, environment = process.env) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      env: environment,
      stdio: ["ignore", "pipe", "ignore"],
    });
    const output = [];
    let size = 0;
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size <= maxOutputBytes) output.push(chunk);
    });
    child.once("error", (error) => {
      reject(new DownloadError(
        error.code === "ENOENT" ? "tool_not_found" : "tool_failed",
      ));
    });
    child.once("close", (code) => {
      resolvePromise({ code, output: Buffer.concat(output).toString("utf8") });
    });
  });
}

async function isRunning(imageName) {
  const { code, output } = await run("tasklist.exe", [
    "/FI", `IMAGENAME eq ${imageName}`, "/FO", "CSV", "/NH",
  ]);
  if (code !== 0) throw new DownloadError("tool_failed");
  return output.toLowerCase().includes(imageName);
}

async function download(request) {
  const problem = await steamProblem();
  if (problem) throw new DownloadError(problem);
  // Steam gives match details to one Counter-Strike client at a time.
  if (await isRunning("cs2.exe")) throw new DownloadError("game_already_running");

  const executable = process.env.CSDM_EXECUTABLE || resolve(
    process.env.LOCALAPPDATA ?? "",
    "Programs/cs-demo-manager/cs-demo-manager.exe",
  );
  const directory = resolve(dirname(request.outputPath), `csdm-${randomUUID()}`);
  await mkdir(directory, { mode: 0o700 });
  try {
    // `csdm.cmd` cannot be started without a shell, so call what it wraps.
    const { code, output } = await run(
      executable,
      [
        resolve(dirname(executable), "resources/app.asar/cli.js"),
        "dl-valve", request.shareCode, "--output", directory, "--json", "--quiet",
      ],
      { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    );
    // csdm can exit with 0 even though the download failed.
    const demos = (await readdir(directory)).filter((name) =>
      name.toLowerCase().endsWith(".dem"));
    if (code !== 0 || demos.length !== 1) {
      throw new DownloadError(
        /"error":\s*"Demo (link expired|URL not found)/.test(output)
          ? "link_expired"
          : "download_failed",
      );
    }
    // Steam's own note about the match, it holds the time it was played.
    await copyFile(resolve(directory, `${demos[0]}.info`), `${request.outputPath}.info`)
      .catch(() => {});
    await rename(resolve(directory, demos[0]), request.outputPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

try {
  if (process.platform !== "win32") throw new DownloadError("platform_unsupported");
  await download(await readRequest());
} catch (error) {
  console.error(JSON.stringify({
    code: error instanceof DownloadError ? error.code : "download_failed",
  }));
  process.exitCode = 1;
}
