import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { steamExecutable, steamProblem, type SteamProblem } from "../../adapters/steam.mjs";
import { saveBeat } from "./heartbeat.js";

const checkMs = 30_000;
// Steam needs a while to open. Until then a second start would only disturb it.
const startAgainMs = 3 * 60_000;

async function openSteam(): Promise<void> {
  const path = await steamExecutable();
  if (!path) throw new Error("steam_not_installed");
  await new Promise<void>((resolve, reject) => {
    // Steam must outlive this program.
    const steam = spawn(path, ["-silent"], { detached: true, stdio: "ignore" });
    steam.once("error", reject);
    steam.once("spawn", () => {
      steam.unref();
      resolve();
    });
  });
}

/**
 * Tells the owner's panel whether Steam is ready on this computer. With `open`
 * it also starts a closed Steam. Signing in stays with the owner.
 */
export async function watchSteam(options: {
  signal: AbortSignal;
  open: boolean;
  check?: () => Promise<SteamProblem | null>;
  start?: () => Promise<void>;
  beat?: (startedAt: Date) => Promise<unknown>;
  pauseMs?: number;
}): Promise<void> {
  const check = options.check ?? steamProblem;
  const start = options.start ?? openSteam;
  const beat = options.beat ?? ((startedAt: Date) => saveBeat("steam", startedAt));
  let readySince: Date | null = null;
  let startedAt = -Infinity;
  let last: string | null = null;
  while (!options.signal.aborted) {
    let problem: string | null;
    try {
      problem = await check();
      if (problem === "steam_not_running" && options.open && Date.now() - startedAt > startAgainMs) {
        startedAt = Date.now();
        await start();
      }
      if (problem) {
        readySince = null;
      } else {
        readySince ??= new Date();
        await beat(readySince);
      }
    } catch (error) {
      problem = error instanceof Error && error.message === "steam_not_installed"
        ? error.message : "steam_watch_failed";
    }
    if (problem !== last && problem) {
      console.error(JSON.stringify({ stage: "steam_watch", code: problem }));
    }
    last = problem;
    await wait(options.pauseMs ?? checkMs, undefined, { signal: options.signal })
      .catch(() => undefined);
  }
}
