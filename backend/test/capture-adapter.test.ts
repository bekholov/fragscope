import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";
import {
  readAdapterErrorCode,
  resolveAdapterCommand,
} from "../src/highlights/renderWorker.js";

const adapter = resolve("adapters/csdm-capture.mjs");
const request = {
  protocol: "nishon-cs2-capture-v1",
  demoPath: resolve("missing.dem"),
  startTick: 100,
  endTick: 200,
  playerSteamId: "76561198000000001",
  outputPath: resolve("missing.mp4"),
};

test("script adapters run with Node.js and executables run directly", () => {
  assert.deepEqual(resolveAdapterCommand(adapter), [process.execPath, [adapter]]);
  assert.deepEqual(resolveAdapterCommand("C:/adapter.exe"), ["C:/adapter.exe", []]);
});

test("adapter error codes are allowlisted before they are stored", () => {
  assert.equal(
    readAdapterErrorCode('warning\n{"code":"game_already_running"}\n'),
    "capture_game_already_running",
  );
  for (const stderr of ["", "C:\\private\\path", '{"code":"C:/private"}', '{"code":1}', "null"]) {
    assert.equal(readAdapterErrorCode(stderr), null);
  }
});

test("CS Demo Manager adapter rejects invalid requests before using any tool", {
  skip: process.platform !== "win32",
}, () => {
  for (const change of [
    { protocol: "other" },
    { demoPath: "relative.dem" },
    { demoPath: resolve("demo.txt") },
    { outputPath: resolve("clip.exe") },
    { startTick: -1 },
    { endTick: 100 },
    { playerSteamId: "--config-file" },
    { playerSteamId: undefined },
    { voiceSteamIds: "76561198000000001" },
    { voiceSteamIds: ["--config-file"] },
    { voiceSound: "no" },
  ]) {
    const result = spawnSync(process.execPath, [adapter], {
      input: JSON.stringify({ ...request, ...change }),
      encoding: "utf8",
      env: { ...process.env, PATH: "", CSDM_EXECUTABLE: resolve("missing.exe") },
    });
    assert.equal(result.status, 1);
    assert.equal(readAdapterErrorCode(result.stderr), "capture_request_invalid");
  }
});
