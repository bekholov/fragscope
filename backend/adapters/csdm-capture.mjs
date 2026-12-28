// Nishon capture adapter for CS Demo Manager (https://cs-demo-manager.com).
//
// Reads one `nishon-cs2-capture-v1` JSON object from stdin, records the tick
// range from the player's point of view with CS2 and writes an MP4 to
// `outputPath`. Exits with a non-zero code and a JSON error code on stderr when
// no video was produced. Requires Windows, CS2, Steam running and logged in,
// and CS Demo Manager with FFmpeg.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, mkdir, readdir, rename, rm } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";
import { writeQuietDemo } from "./demoVoice.mjs";
import { steamProblem } from "./steam.mjs";

const maxInputBytes = 64_000;
const maxOutputBytes = 1_000_000;
// The game starts playing a little before the first recorded tick.
const quietTicksBefore = 64 * 40;
const quietTicksAfter = 64 * 5;

class CaptureError extends Error {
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
    if (size > maxInputBytes) throw new CaptureError("request_too_large");
    chunks.push(chunk);
  }
  let request;
  try {
    request = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new CaptureError("request_invalid");
  }
  const validPath = (value, extension) =>
    typeof value === "string" &&
    isAbsolute(value) &&
    value.toLowerCase().endsWith(extension);
  if (
    request?.protocol !== "nishon-cs2-capture-v1" ||
    !validPath(request.demoPath, ".dem") ||
    !validPath(request.outputPath, ".mp4") ||
    !Number.isSafeInteger(request.startTick) ||
    !Number.isSafeInteger(request.endTick) ||
    request.startTick < 0 ||
    request.endTick <= request.startTick ||
    typeof request.playerSteamId !== "string" ||
    !/^\d{17}$/.test(request.playerSteamId) ||
    !Array.isArray(request.voiceSteamIds ?? []) ||
    !(request.voiceSteamIds ?? []).every((id) => typeof id === "string" && /^\d{17}$/.test(id)) ||
    typeof (request.voiceSound ?? true) !== "boolean"
  ) {
    throw new CaptureError("request_invalid");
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
      reject(new CaptureError(
        error.code === "ENOENT" ? "tool_not_found" : "tool_failed",
      ));
    });
    child.once("close", (code) => {
      resolvePromise({ code, output: Buffer.concat(output).toString("utf8") });
    });
  });
}

// `csdm.cmd` cannot be started without a shell, so call what it wraps.
function csdm(args) {
  const executable = process.env.CSDM_EXECUTABLE || resolve(
    process.env.LOCALAPPDATA ?? "",
    "Programs/cs-demo-manager/cs-demo-manager.exe",
  );
  return run(
    executable,
    [resolve(dirname(executable), "resources/app.asar/cli.js"), ...args],
    { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
  );
}

async function assertGameNotRunning() {
  const { code, output } = await run("tasklist.exe", [
    "/FI", "IMAGENAME eq cs2.exe", "/FO", "CSV", "/NH",
  ]);
  if (code !== 0) throw new CaptureError("game_check_failed");
  if (/cs2\.exe/i.test(output)) throw new CaptureError("game_already_running");
}

async function assertSteamReady() {
  const problem = await steamProblem();
  if (problem) throw new CaptureError(problem);
}

// The queue is shared with the desktop app. Resume it only when that cannot
// start videos queued there by the operator.
async function prepareQueue() {
  const { code, output } = await csdm(["video", "list", "--json"]);
  let queue;
  try {
    queue = JSON.parse(output);
  } catch {
    throw new CaptureError("queue_unavailable");
  }
  if (code !== 0 || !Array.isArray(queue?.videos)) {
    throw new CaptureError("queue_unavailable");
  }
  if (!queue.isPaused) return false;
  if (queue.videos.length > 0) throw new CaptureError("queue_paused");
  if ((await csdm(["video", "resume"])).code !== 0) {
    throw new CaptureError("queue_unavailable");
  }
  return true;
}

async function findVideo(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const videos = entries.filter((entry) =>
    entry.isFile() && entry.name.toLowerCase().endsWith(".mp4"));
  if (videos.length !== 1) throw new CaptureError("video_not_created");
  const path = resolve(videos[0].parentPath, videos[0].name);
  if ((await lstat(path)).size <= 0) throw new CaptureError("video_not_created");
  return path;
}

// Leaves only the voices asked for; with voiceSound off they show who speaks but
// stay silent, for a clip that gets its voices later. A demo that cannot be read is played as it
// is, with the sound of all voices off: a microphone on the screen is better
// than no clip, but nobody else may be heard.
async function quietDemo(request, directory) {
  const copy = resolve(directory, `${randomUUID()}.dem`);
  const speakers = request.voiceSteamIds ?? [];
  try {
    const changed = await writeQuietDemo(
      request.demoPath,
      copy,
      Math.max(0, request.startTick - quietTicksBefore),
      request.endTick + quietTicksAfter,
      speakers,
    );
    return { demoPath: changed ? copy : request.demoPath, voices: speakers.length > 0 && request.voiceSound !== false };
  } catch {
    await rm(copy, { force: true });
    return { demoPath: request.demoPath, voices: false };
  }
}

async function capture(request) {
  await assertSteamReady();
  await assertGameNotRunning();
  const directory = resolve(dirname(request.outputPath), `csdm-${randomUUID()}`);
  await mkdir(directory, { mode: 0o700 });
  let resumed = false;
  try {
    const { demoPath, voices } = await quietDemo(request, directory);
    if ((await csdm(["analyze", demoPath, "--quiet"])).code !== 0) {
      throw new CaptureError("demo_analysis_failed");
    }
    resumed = await prepareQueue();
    const { code } = await csdm([
      "video", demoPath, String(request.startTick), String(request.endTick),
      "--focus-player", request.playerSteamId,
      "--output", directory,
      "--recording-system", "CS",
      "--recording-output", "video",
      "--encoder-software", "FFmpeg",
      "--ffmpeg-video-container", "mp4",
      "--ffmpeg-video-codec", "libx264",
      "--ffmpeg-crf", "18",
      // The game panel is too small to read at 720p.
      "--width", "1920",
      "--height", "1080",
      "--framerate", "60",
      // As the player saw it, with the whole panel. Players behind walls are
      // outlined, so viewers see whom the shot was meant for.
      "--true-view",
      "--no-show-only-death-notices",
      "--show-x-ray",
      voices ? "--player-voices" : "--no-player-voices",
      "--record-audio",
      "--close-game-after-recording",
      "--quiet",
    ]);
    if (code !== 0) {
      // Steam closing halfway is the computer's fault, not the clip's.
      await assertSteamReady();
      throw new CaptureError("recording_failed");
    }
    await rename(await findVideo(directory), request.outputPath);
  } finally {
    if (resumed) await csdm(["video", "pause"]).catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
  }
}

try {
  if (process.platform !== "win32") throw new CaptureError("platform_unsupported");
  await capture(await readRequest());
} catch (error) {
  console.error(JSON.stringify({
    code: error instanceof CaptureError ? error.code : "capture_failed",
  }));
  process.exitCode = 1;
}
