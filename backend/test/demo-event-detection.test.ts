import assert from "node:assert/strict";
import test from "node:test";
import { detectDemoMoments } from "../src/highlights/eventDetection.js";
import type {
  ParsedDemo,
  ParsedKillEvent,
} from "../src/highlights/demoEventModel.js";

const killer = "76561198000000001";
const enemyIds = [
  "76561198000000002",
  "76561198000000003",
  "76561198000000004",
  "76561198000000005",
  "76561198000000006",
];

function kill(
  eventIndex: number,
  victimIndex: number,
  values: Partial<ParsedKillEvent> = {},
): ParsedKillEvent {
  const tick = 1000 + eventIndex * 64;
  return {
    eventIndex,
    roundNumber: 1,
    tick,
    timestampMs: eventIndex * 1000,
    killerSteamId: killer,
    killerName: "Player",
    victimSteamId: enemyIds[victimIndex],
    victimName: `Enemy ${victimIndex}`,
    assisterSteamId: null,
    killerTeam: "CT",
    victimTeam: "TERRORIST",
    weapon: "M4A1-S",
    isHeadshot: false,
    ...values,
  };
}

function demo(kills: ParsedKillEvent[]): ParsedDemo {
  return {
    mapName: "de_mirage",
    tickRate: 64,
    matchStartTick: 0,
    totalTicks: 10_000,
    players: [],
    rounds: [{ roundNumber: 1, startTick: 100, endTick: 10_000, winnerTeam: "CT" }],
    kills,
    aliveSnapshots: [],
  };
}

test("quick kills are one moment, named by how many fell", () => {
  const kills = [kill(1, 0), kill(2, 1), kill(3, 2), kill(4, 3)];
  const typesOf = (count: number) =>
    detectDemoMoments(demo(kills.slice(0, count))).map((moment) => moment.momentType);

  assert.deepEqual(typesOf(2), ["double_kill"]);
  assert.deepEqual(typesOf(3), ["triple_kill"]);
  assert.deepEqual(typesOf(4), ["quad_kill"]);
});

test("a moment shows every kill of its round, the far ones too", () => {
  const moments = detectDemoMoments(demo([
    kill(1, 0, { weapon: "ak47" }), kill(3, 1, { weapon: "ak47" }), kill(36, 2, { weapon: "ak47" }),
  ]));

  assert.deepEqual(
    moments.map((moment) => [moment.momentType, moment.killCount, moment.evidence.slow]),
    [["triple_kill", 3, true]],
  );
  assert.deepEqual(moments[0].evidence.eventIndices, [1, 3, 36]);
  assert.equal(moments[0].startTick, 1000 + 64);
});

test("detects an ace only from five distinct enemy victims", () => {
  const repeatedVictim = kill(2, 0);
  const moments = detectDemoMoments(demo([
    kill(1, 0),
    repeatedVictim,
    kill(3, 1),
    kill(4, 2),
    kill(5, 3),
    kill(6, 4),
  ]));

  assert.equal(moments.filter((moment) => moment.momentType === "ace").length, 1);
  assert.equal(
    moments.find((moment) => moment.momentType === "ace")?.killCount,
    5,
  );
});

test("detects one three-kill headshot streak and resets on a body kill", () => {
  const moments = detectDemoMoments(demo([
    kill(1, 0, { isHeadshot: true }),
    kill(2, 1, { isHeadshot: true }),
    kill(3, 2, { isHeadshot: true }),
    kill(9, 3, { isHeadshot: false }),
  ]));
  const streaks = moments.filter((moment) => moment.momentType === "headshot_streak");

  assert.equal(streaks.length, 1);
  assert.equal(streaks[0].headshotCount, 3);
  assert.equal(streaks[0].killCount, 4);
});

test("detects AWP and AK-47 multi-kills separately", () => {
  const moments = detectDemoMoments(demo([
    kill(1, 0, { weapon: "awp" }),
    kill(2, 1, { weapon: "AWP" }),
    kill(12, 2, { weapon: "weapon_ak47", roundNumber: 2 }),
    kill(13, 3, { weapon: "AK-47", roundNumber: 2 }),
  ]));

  assert.ok(moments.some((moment) => moment.momentType === "awp_multi_kill"));
  assert.ok(moments.some((moment) => moment.momentType === "ak47_multi_kill"));
});

test("clutch detection requires complete alive snapshots and a round winner", () => {
  const survivors = [
    { steamId: killer, name: "Player", team: "CT" as const, isAlive: true },
    ...enemyIds.slice(0, 2).map((steamId, index) => ({
      steamId,
      name: `Enemy ${index}`,
      team: "TERRORIST" as const,
      isAlive: true,
    })),
    ...enemyIds.slice(2).map((steamId, index) => ({
      steamId,
      name: `Dead ${index}`,
      team: "TERRORIST" as const,
      isAlive: false,
    })),
    {
      steamId: "76561198000000007",
      name: "Dead teammate",
      team: "CT" as const,
      isAlive: false,
    },
    {
      steamId: "76561198000000008",
      name: "Dead teammate",
      team: "CT" as const,
      isAlive: false,
    },
    {
      steamId: "76561198000000009",
      name: "Dead teammate",
      team: "CT" as const,
      isAlive: false,
    },
  ];
  const fixture = demo([]);
  fixture.aliveSnapshots = [
    { roundNumber: 1, tick: 2000, complete: true, players: survivors },
    { roundNumber: 1, tick: 2100, complete: true, players: survivors },
  ];

  const moments = detectDemoMoments(fixture);
  assert.equal(moments.length, 1);
  assert.equal(moments[0].momentType, "clutch_1v2");

  fixture.aliveSnapshots[0].complete = false;
  fixture.rounds[0].winnerTeam = null;
  assert.equal(detectDemoMoments(fixture).length, 0);
});

test("a clutch spans from the first solo tick to the round win with all its kills", () => {
  const player = (steamId: string, team: "CT" | "TERRORIST", isAlive: boolean) =>
    ({ steamId, name: null, team, isAlive });
  const snapshot = (tick: number, enemiesAlive: number) => ({
    roundNumber: 1,
    tick,
    complete: true,
    players: [
      player(killer, "CT", true),
      ...enemyIds.map((id, index) => player(id, "TERRORIST", index < enemiesAlive)),
    ],
  });
  const fixture = demo([
    kill(1, 2, { tick: 2000 }),
    kill(2, 1, { tick: 4000, timestampMs: 40_000 }),
    kill(3, 0, { tick: 9000, timestampMs: 90_000 }),
  ]);
  fixture.aliveSnapshots = [snapshot(2000, 2), snapshot(4000, 1), snapshot(9000, 0)];

  const clutch = detectDemoMoments(fixture)
    .find((moment) => moment.momentType === "clutch_1v2");
  assert.equal(clutch?.killCount, 2);
  assert.equal(clutch?.tick, 9000);
  assert.equal(clutch?.startTick, 2000);
  assert.equal(clutch?.endTick, 10_000);
});

test("clutch detection supports verified 1v1 through 1v5 round wins", () => {
  for (let opponents = 1; opponents <= 5; opponents += 1) {
    const players = [
      { steamId: killer, name: "Player", team: "CT" as const, isAlive: true },
      ...Array.from({ length: 4 }, (_, index) => ({
        steamId: `7656119800000001${index}`,
        name: `Dead CT ${index}`,
        team: "CT" as const,
        isAlive: false,
      })),
      ...enemyIds.map((steamId, index) => ({
        steamId,
        name: `Enemy ${index}`,
        team: "TERRORIST" as const,
        isAlive: index < opponents,
      })),
    ];
    const fixture = demo([]);
    fixture.aliveSnapshots = [{
      roundNumber: 1,
      tick: 2000,
      complete: true,
      players,
    }];

    const moments = detectDemoMoments(fixture);
    assert.deepEqual(
      moments.map((moment) => moment.momentType),
      [`clutch_1v${opponents}`],
    );
    assert.equal(moments[0].playerSteamId, killer);
  }
});

test("round boundaries and duplicate kill rows do not inflate moments", () => {
  const first = kill(1, 0);
  const duplicate = { ...first, eventIndex: 2 };
  const secondRound = kill(3, 1, {
    roundNumber: 2,
    tick: 2000,
    timestampMs: 2000,
  });
  const moments = detectDemoMoments(demo([first, duplicate, secondRound]));

  assert.equal(moments.some((moment) => moment.momentType === "double_kill"), false);
  assert.equal(moments.filter((moment) => moment.momentType === "ace").length, 0);

  const acrossRounds = demo([
    kill(1, 0),
    kill(2, 1, {
      roundNumber: 2,
      tick: 2000,
      timestampMs: 2000,
    }),
  ]);
  acrossRounds.rounds.push({
    roundNumber: 2,
    startTick: 10_001,
    endTick: 20_000,
    winnerTeam: null,
  });
  assert.deepEqual(detectDemoMoments(acrossRounds), []);
});

test("does not invent timed multi-kills when reliable tick-rate timestamps are missing", () => {
  const fixture = demo([
    kill(1, 0, { timestampMs: null }),
    kill(2, 1, { timestampMs: null }),
  ]);
  fixture.tickRate = null;

  assert.equal(
    detectDemoMoments(fixture).some((moment) => moment.momentType === "double_kill"),
    false,
  );
});

test("a player without a real moment gets their best round", () => {
  const at = (eventIndex: number, victim: number, seconds: number, roundNumber = 1) =>
    kill(eventIndex, victim, { tick: 1000 + seconds * 64, timestampMs: seconds * 1000, roundNumber });
  const twoRounds = (kills: ParsedKillEvent[]) => ({
    ...demo(kills),
    rounds: [
      { roundNumber: 1, startTick: 100, endTick: 5_000, winnerTeam: "CT" as const },
      { roundNumber: 2, startTick: 5_001, endTick: 10_000, winnerTeam: "CT" as const },
    ],
  });
  // The quicker pair wins, and it is marked as slow.
  const quicker = detectDemoMoments(twoRounds([at(1, 0, 0), at(2, 1, 20), at(3, 0, 70, 2), at(4, 1, 77, 2)]));
  assert.equal(quicker.length, 1);
  assert.equal(quicker[0].momentType, "double_kill");
  assert.equal(quicker[0].roundNumber, 2);
  assert.equal(quicker[0].evidence.slow, true);
  // Three kills beat two quicker ones.
  const three = detectDemoMoments(twoRounds([
    at(1, 0, 0), at(2, 1, 12), at(3, 2, 24), at(4, 0, 70, 2), at(5, 1, 77, 2),
  ]));
  assert.deepEqual(three.map((moment) => [moment.momentType, moment.killCount]), [["triple_kill", 3]]);
  // Too far apart for one clip.
  assert.deepEqual(detectDemoMoments(demo([at(1, 0, 0), at(2, 1, 31)])), []);
  // A real moment leaves no room for the substitute.
  const real = detectDemoMoments(twoRounds([at(1, 0, 0), at(2, 1, 2), at(3, 0, 70, 2), at(4, 1, 80, 2)]));
  assert.deepEqual(real.map((moment) => moment.evidence.slow), [undefined]);
});

test("an unusual kill that no other moment shows becomes one", () => {
  const at = (index: number, seconds: number, values: Partial<ParsedKillEvent> = {}) =>
    kill(index, index, { tick: 1000 + seconds * 64, timestampMs: seconds * 1000, ...values });
  const types = (kills: ParsedKillEvent[]) =>
    detectDemoMoments(demo(kills)).map((moment) => [moment.momentType, moment.killCount]);

  assert.deepEqual(types([at(0, 0, { tags: ["wallbang"] })]), [["wallbang", 1]]);
  // One kill through smoke is ordinary; with another kill it is worth a clip.
  assert.deepEqual(types([at(0, 0, { tags: ["smoke_kill"] })]), []);
  assert.deepEqual(types([at(0, 0, { tags: ["smoke_kill"] }), at(1, 15)]), [["smoke_kill", 2]]);
  // The rarest kill names the moment.
  assert.deepEqual(
    types([at(0, 0, { tags: ["smoke_kill"] }), at(1, 15, { tags: ["noscope", "wallbang"] })]),
    [["noscope", 2]],
  );
  // A real double kill already shows it and only carries the tag.
  const [double, ...rest] = detectDemoMoments(demo([at(0, 0), at(1, 2, { tags: ["wallbang"] })]));
  assert.equal(rest.length, 0);
  assert.equal(double.momentType, "double_kill");
  assert.deepEqual(double.evidence.tags, ["wallbang"]);
});
