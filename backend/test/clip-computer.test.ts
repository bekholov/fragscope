import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { isSignedIn, type SteamProblem } from "../adapters/steam.mjs";
import { watchSteam } from "../src/background/steamWatch.js";

test("Steam counts as signed in only when it names an account", () => {
  const line = (value: string) => `\r\n    ActiveUser    REG_DWORD    ${value}\r\n`;
  assert.equal(isSignedIn(line("0x583ed9e1")), true);
  assert.equal(isSignedIn(line("0x0")), false);
  assert.equal(isSignedIn(""), false);
  assert.equal(isSignedIn(null), false);
});

test("a closed Steam is opened once and reported only when it is ready", async () => {
  const states: Array<SteamProblem | null> = [
    "steam_not_running", "steam_not_running", "steam_not_signed_in", null, null,
  ];
  for (const open of [true, false]) {
    const controller = new AbortController();
    let starts = 0;
    let beats = 0;
    let turn = 0;
    await watchSteam({
      signal: controller.signal,
      open,
      pauseMs: 1,
      check: async () => {
        const state = states[turn];
        turn += 1;
        if (turn === states.length) controller.abort();
        return state;
      },
      start: async () => { starts += 1; },
      beat: async () => { beats += 1; },
    });
    assert.deepEqual({ starts, beats }, { starts: open ? 1 : 0, beats: 2 });
  }
});

test("a part ends when the program that started it is gone", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fragscope-part-"));
  try {
    const part = join(directory, "part.mts");
    await writeFile(part, `
      const { stopSignal } = await import(${JSON.stringify(pathToFileURL(resolve("src/background/stopSignal.ts")).href)});
      const signal = stopSignal();
      const alive = setInterval(() => undefined, 1_000);
      signal.addEventListener("abort", () => { clearInterval(alive); process.exitCode = 7; });
      process.stdout.write("ready");
    `);
    const child = fork(part, [], { silent: true, execArgv: ["--import", "tsx"] });
    await new Promise((ready) => child.stdout!.once("data", ready));
    child.disconnect();
    assert.equal(await new Promise((done) => child.once("exit", done)), 7);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
