import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import test from "node:test";
import { readAdapterErrorCode } from "../src/highlights/renderWorker.js";
import {
  fetchNextMatchShareCode,
  SteamMatchHistoryError,
} from "../src/providers/steamMatchHistory.js";

const known = "CSGO-aaaaa-bbbbb-ccccc-ddddd-eeeee";
const next = "CSGO-fffff-ggggg-hhhhh-jjjjj-kkkkk";
const cursor = {
  steamId: "76561198000000001",
  authenticationCode: "AAAA-BBBBB-CCCC",
  knownCode: known,
};
const reply = (status: number, body: unknown): typeof fetch =>
  async () => new Response(JSON.stringify(body), { status });

test("the next match code is requested for the given player and position", async () => {
  let requested: URL | undefined;
  const code = await fetchNextMatchShareCode("api-key", cursor, async (url) => {
    requested = new URL(String(url));
    return new Response(JSON.stringify({ result: { nextcode: next } }));
  });
  assert.equal(code, next);
  assert.equal(requested?.origin, "https://api.steampowered.com");
  assert.deepEqual(Object.fromEntries(requested!.searchParams), {
    key: "api-key",
    steamid: cursor.steamId,
    steamidkey: cursor.authenticationCode,
    knowncode: known,
  });
  assert.equal(
    await fetchNextMatchShareCode("k", cursor, reply(202, { result: { nextcode: "n/a" } })),
    null,
  );
});

test("Steam failures become codes that never contain the request", async () => {
  const cases: Array<[typeof fetch, string]> = [
    [reply(403, {}), "steam_access_denied"],
    [reply(412, {}), "steam_match_code_rejected"],
    [reply(429, {}), "steam_rate_limited"],
    [reply(500, {}), "steam_unavailable"],
    [reply(200, {}), "steam_response_invalid"],
    [reply(200, { result: { nextcode: "--help" } }), "steam_response_invalid"],
    [reply(200, { result: { nextcode: known } }), "steam_response_invalid"],
    [async (url) => { throw new Error(String(url)); }, "steam_unavailable"],
  ];
  for (const [request, code] of cases) {
    await assert.rejects(
      fetchNextMatchShareCode("api-key", cursor, request),
      (error) => error instanceof SteamMatchHistoryError && error.message === code,
    );
  }
});

test("the demo downloader rejects invalid requests before using any tool", {
  skip: process.platform !== "win32",
}, () => {
  const request = {
    protocol: "fragscope-cs2-demo-download-v1",
    shareCode: known,
    outputPath: resolve("missing.dem"),
  };
  for (const change of [
    { protocol: "other" },
    { shareCode: "--output" },
    { shareCode: `${known} ${next}` },
    { outputPath: "relative.dem" },
    { outputPath: resolve("demo.exe") },
  ]) {
    const result = spawnSync(process.execPath, [resolve("adapters/csdm-download.mjs")], {
      input: JSON.stringify({ ...request, ...change }),
      encoding: "utf8",
      env: { ...process.env, PATH: "", CSDM_EXECUTABLE: resolve("missing.exe") },
    });
    assert.equal(result.status, 1);
    assert.equal(readAdapterErrorCode(result.stderr, "demo_"), "demo_request_invalid");
  }
});
