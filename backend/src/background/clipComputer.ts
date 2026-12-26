import { fork } from "node:child_process";
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stopSignal } from "./stopSignal.js";
import { keepRunning } from "./keepRunning.js";

// Everything one computer needs to turn matches into clips, in one program:
// finding matches, reading demos and recording. Each part is started again
// when it stops.
const here = dirname(fileURLToPath(import.meta.url));
const parts = {
  finder: resolve(here, "../highlights/steamWorker.ts"),
  parser: resolve(here, "../highlights/parserWorker.ts"),
  recorder: resolve(here, "../highlights/videoWorker.ts"),
};
const logPath = resolve(here, "../../var/private/logs/clip-computer.log");
const maxLogBytes = 5_000_000;

function log(part: string, text: string): void {
  const line = `${new Date().toISOString()} [${part}] ${text.trimEnd()}\n`;
  process.stdout.write(line);
  try {
    mkdirSync(dirname(logPath), { recursive: true });
    if ((statSync(logPath, { throwIfNoEntry: false })?.size ?? 0) > maxLogBytes) {
      renameSync(logPath, `${logPath}.old`);
    }
    appendFileSync(logPath, line);
  } catch {
    // The console still has it, and a full disk must not stop the parts.
  }
}

function runPart(name: string, path: string, signal: AbortSignal): Promise<void> {
  return new Promise((done, reject) => {
    // The recorder opens Steam when it is closed: nobody sits at this computer.
    const child = fork(path, [], {
      silent: true, env: { ...process.env, OPEN_STEAM: "true" },
    });
    log(name, "started");
    child.stdout?.on("data", (chunk) => log(name, String(chunk)));
    child.stderr?.on("data", (chunk) => log(name, String(chunk)));
    // The part finishes what it is doing and then ends by itself.
    const stop = () => { if (child.connected) child.disconnect(); };
    if (signal.aborted) stop();
    signal.addEventListener("abort", stop, { once: true });
    child.once("error", (error) => {
      signal.removeEventListener("abort", stop);
      reject(error);
    });
    // Not "close": on Windows it never comes after a disconnect.
    child.once("exit", (code) => {
      signal.removeEventListener("abort", stop);
      log(name, `stopped, code ${code ?? "none"}`);
      done();
    });
  });
}

const signal = stopSignal();
await Promise.all(Object.entries(parts).map(([name, path]) => keepRunning(
  (stop) => runPart(name, path, stop),
  { signal, onError: () => log(name, "could not start") },
)));
