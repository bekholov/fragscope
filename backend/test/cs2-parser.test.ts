import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parseCs2DemoFile } from "../src/highlights/cs2Parser.js";
import { readDemoFileInfo } from "../src/highlights/demoFileInfo.js";
import type { ParserBindings } from "../src/highlights/cs2Parser.js";
import { parseDemoInChildProcess } from "../src/highlights/parserProcess.js";
import type { DemoParserOutput } from "../src/highlights/demoEventModel.js";

const steamIds = Array.from(
  { length: 10 },
  (_, index) => String(76561198000000000n + BigInt(index)),
);

const fileInfo = () => ({ playbackTicks: 25_600, playbackSeconds: 400 });

function parserFixture(): ParserBindings {
  const playerInfo = steamIds.map((steamid, index) => ({
    steamid,
    name: `Player ${index + 1}`,
    team_number: index < 5 ? 3 : 2,
  }));
  const events = [
    { event_name: "begin_new_match", tick: 100 },
    { event_name: "round_start", tick: 100 },
    {
      event_name: "player_death",
      tick: 164,
      attacker_steamid: steamIds[0],
      attacker_name: "Player 1",
      attacker_team_name: "CT",
      user_steamid: steamIds[5],
      user_name: "Player 6",
      user_team_name: "TERRORIST",
      assister_steamid: steamIds[1],
      assister_name: "Player 2",
      weapon: "awp",
      headshot: true,
      is_warmup_period: false,
    },
    { event_name: "round_end", tick: 500, winner: "CT" },
  ];
  const tickRows = steamIds.map((steamid, index) => ({
    tick: 164,
    steamid,
    name: `Player ${index + 1}`,
    team_name: index < 5 ? "CT" : "TERRORIST",
    is_alive: index === 0 || index > 5,
  }));

  return {
    parseHeader: () => ({
      demo_file_stamp: "PBDEMS2\0",
      map_name: "de_mirage",
    }),
    parsePlayerInfo: () => playerInfo,
    parseEvents: (
      path: string | Buffer,
      names?: string[] | null,
      playerProps?: string[] | null,
      otherProps?: string[] | null,
    ) => {
      void path;
      assert.deepEqual(names, [
        "begin_new_match",
        "round_start",
        "round_end",
        "player_death",
        "player_hurt",
      ]);
      assert.deepEqual(playerProps, ["team_name"]);
      assert.deepEqual(otherProps, ["total_rounds_played", "is_warmup_period"]);
      return events;
    },
    parseTicks: (
      _path: string | Buffer,
      props: string[],
      ticks?: number[] | null,
    ) => {
      assert.deepEqual(props, ["is_alive", "team_name"]);
      assert.deepEqual(ticks, [164]);
      return tickRows;
    },
  };
}

test("normalizes documented parser events, players, rounds and tick snapshots", () => {
  const fixture = parserFixture();
  const output = parseCs2DemoFile("fixture.dem", fixture, fileInfo);

  assert.equal(output.mapName, "de_mirage");
  assert.equal(output.tickRate, 64);
  assert.equal(output.totalTicks, 25_600);
  assert.equal(output.rounds[0].roundNumber, 1);
  assert.equal(output.rounds[0].winnerTeam, "CT");
  assert.equal(output.kills[0].killerSteamId, steamIds[0]);
  assert.equal(output.kills[0].victimSteamId, steamIds[5]);
  assert.equal(output.kills[0].assisterSteamId, steamIds[1]);
  assert.equal(output.kills[0].isHeadshot, true);
  assert.equal(output.kills[0].timestampMs, 1000);
  assert.equal(output.aliveSnapshots[0].complete, true);
});

test("keeps incomplete event fields unknown and rejects non-CS2 headers", () => {
  const normalized = parseCs2DemoFile("fixture.dem", {
    ...parserFixture(),
    parseEvents: () => [
      { event_name: "begin_new_match", tick: 10 },
      { event_name: "round_start", tick: 10 },
      { event_name: "player_death", tick: 20 },
    ],
    parseTicks: () => [],
  }, fileInfo);
  assert.equal(normalized.kills[0].killerSteamId, null);
  assert.equal(normalized.kills[0].roundNumber, 1);
  assert.equal(normalized.aliveSnapshots.length, 0);

  const noTickMetadata = parseCs2DemoFile(
    "fixture.dem",
    parserFixture(),
    () => null,
  );
  assert.equal(noTickMetadata.tickRate, null);
  assert.equal(noTickMetadata.kills[0].timestampMs, null);

  assert.throws(
    () => parseCs2DemoFile("fixture.dem", {
      ...parserFixture(),
      parseHeader: () => ({ demo_file_stamp: "not-a-demo" }),
    }, fileInfo),
    /invalid_cs2_demo_header/,
  );
});

test("keeps the first round when round_start precedes begin_new_match", () => {
  const output = parseCs2DemoFile("fixture.dem", {
    ...parserFixture(),
    parseEvents: () => [
      { event_name: "round_start", tick: 65, is_warmup_period: false },
      { event_name: "begin_new_match", tick: 66 },
      { event_name: "player_death", tick: 3315 },
      { event_name: "round_end", tick: 5666, winner: "CT" },
      { event_name: "round_start", tick: 6114, is_warmup_period: false },
      { event_name: "round_end", tick: 10_255, winner: "T" },
    ],
    parseTicks: () => [],
  }, fileInfo);
  assert.equal(output.matchStartTick, 65);
  assert.deepEqual(output.rounds.map((round) => round.startTick), [65, 6114]);
  assert.equal(output.kills[0].roundNumber, 1);
});

test("a disconnected dead player does not make an alive snapshot incomplete", () => {
  const snapshot = (isAlive: boolean) =>
    parseCs2DemoFile("fixture.dem", {
      ...parserFixture(),
      parseTicks: () => steamIds.map((steamid, index) => ({
        tick: 164,
        steamid,
        team_name: index === 9 ? null : index < 5 ? "CT" : "TERRORIST",
        is_alive: index === 9 ? isAlive : true,
      })),
    }, fileInfo).aliveSnapshots[0];
  assert.equal(snapshot(false).complete, true);
  assert.equal(snapshot(true).complete, false);
});

test("reads playback length from the demo file info command", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fragscope-file-info-"));
  const path = join(directory, "info.dem");
  const message = Buffer.from([0x0d, 0, 0, 0, 0, 0x10, 0x80, 0xc8, 0x01]);
  message.writeFloatLE(400, 1);
  const build = (offset: number, command = 2) => {
    const header = Buffer.alloc(16);
    header.write("PBDEMS2\0", "latin1");
    header.writeInt32LE(offset, 8);
    return Buffer.concat([
      header,
      Buffer.from([command, 0, message.length]),
      message,
    ]);
  };
  try {
    await writeFile(path, build(16));
    assert.deepEqual(readDemoFileInfo(path), {
      playbackTicks: 25_600,
      playbackSeconds: 400,
    });
    for (const broken of [
      build(0),
      build(9999),
      build(16, 7),
      build(16).subarray(0, 24),
    ]) {
      await writeFile(path, broken);
      assert.equal(readDemoFileInfo(path), null);
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("native parser rejects a corrupt file in its isolated child process", async () => {
  const directory = await mkdtemp(join(tmpdir(), "fragscope-parser-invalid-"));
  const path = join(directory, "corrupt.dem");
  try {
    await writeFile(path, Buffer.from("PBDEMS2\0corrupt"));
    await assert.rejects(
      parseDemoInChildProcess(path, new AbortController().signal, 30_000),
      (error: unknown) =>
        error instanceof Error &&
        /invalid_or_corrupt_demo|parser_process_crashed/.test(error.message),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

const realFixturePath = process.env.CS2_DEMO_TEST_FILE;
test(
  "parses a legally available real CS2 demo fixture",
  { skip: !realFixturePath },
  async () => {
    const result = await parseDemoInChildProcess(
      realFixturePath!,
      new AbortController().signal,
      10 * 60 * 1000,
    ) as DemoParserOutput;
    assert.ok(result.mapName);
    assert.ok(result.rounds.length > 0);
    assert.equal(result.tickRate, 64);
    // Only kills between a round's end and the next round may have no round.
    for (const kill of result.kills.filter((entry) => entry.roundNumber === null)) {
      assert.ok(result.rounds.some((round, index) =>
        round.endTick !== null &&
        kill.tick > round.endTick &&
        kill.tick < (result.rounds[index + 1]?.startTick ?? Infinity)
      ));
    }
  },
);

test("counts totals per player and marks unusual kills", () => {
  const ct = { attacker_steamid: steamIds[0], attacker_team_name: "CT" };
  const victim = { user_steamid: steamIds[5], user_team_name: "TERRORIST" };
  const hurt = (tick: number, health: number, values = {}) =>
    ({ event_name: "player_hurt", tick, health, ...ct, ...victim, ...values });
  const output = parseCs2DemoFile("fixture.dem", {
    ...parserFixture(),
    parseEvents: () => [
      { event_name: "begin_new_match", tick: 100 },
      { event_name: "round_start", tick: 100 },
      hurt(110, 60),
      // Team damage is not counted, but the enemy has less health left.
      hurt(115, 50, { attacker_steamid: steamIds[6], attacker_team_name: "TERRORIST" }),
      hurt(120, 0),
      { event_name: "player_death", tick: 120, ...ct, ...victim, weapon: "awp",
        noscope: true, penetrated: 1, thrusmoke: false, attackerblind: false },
      { event_name: "player_death", tick: 130, ...ct, user_steamid: steamIds[1],
        user_team_name: "CT", weapon: "hegrenade", thrusmoke: true },
      { event_name: "round_end", tick: 200, winner: "CT" },
    ],
    parseTicks: () => [{ tick: 120, steamid: steamIds[0], team_name: "CT", is_alive: true }],
  }, fileInfo);
  const stats = (id: string) => output.players.find((player) => player.steamId === id)?.stats;
  assert.deepEqual(stats(steamIds[0]), {
    kills: 1, deaths: 0, damage: 90, roundsWon: 1, assists: 0, kastRounds: 1,
  });
  assert.equal(stats(steamIds[5])?.kastRounds, 0);
  assert.equal(stats(steamIds[5])?.deaths, 1);
  assert.equal(stats(steamIds[5])?.roundsWon, null);
  assert.deepEqual(output.kills.map((kill) => kill.tags), [["noscope", "wallbang"], undefined]);
});
