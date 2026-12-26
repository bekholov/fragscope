import assert from "node:assert/strict";
import test from "node:test";
import type { ParsedKillEvent } from "../src/highlights/demoEventModel.js";
import { findSaves, type Hit } from "../src/highlights/saves.js";

const [me, mate, other, enemy] = ["1", "2", "3", "4"].map((digit) => `7656119800000000${digit}`);

const kill = (values: Partial<ParsedKillEvent> = {}): ParsedKillEvent => ({
  eventIndex: 0, roundNumber: 1, tick: 1000, timestampMs: 0,
  killerSteamId: me, killerName: null, victimSteamId: enemy, victimName: null,
  assisterSteamId: null, killerTeam: "CT", victimTeam: "TERRORIST",
  weapon: "ak47", isHeadshot: false, ...values,
});
const hit = (values: Partial<Hit> = {}): Hit => ({
  tick: 950, attackerSteamId: enemy, victimSteamId: mate,
  attackerTeam: "TERRORIST", victimTeam: "CT", health: 40, thrown: false, ...values,
});
const count = (hits: Hit[], kills = [kill()]) => findSaves(hits, kills, 64)?.length;

test("a save is a teammate who was being shot and lived", () => {
  assert.deepEqual(findSaves([hit({ tick: 936, health: 80 }), hit({ health: 7 })], [kill()], 64), [{
    eventIndex: 0, roundNumber: 1, saverSteamId: me, savedSteamId: mate,
    healthLeft: 7, reactionMs: 1000,
  }]);
  assert.equal(count([hit(), hit({ victimSteamId: other })]), 2, "both teammates count");
});

test("other kills are not saves", () => {
  assert.equal(count([hit({ tick: 800 })]), 0, "the hit was too long ago");
  assert.equal(count([hit({ tick: 1001 })]), 0, "the hit came after");
  assert.equal(count([hit({ victimSteamId: me })]), 0, "the player saved only themselves");
  assert.equal(count([hit({ thrown: true })]), 0, "a grenade");
  assert.equal(count([hit({ attackerSteamId: other, attackerTeam: "CT" })]), 0, "team damage");
  assert.equal(count([hit()], [kill({ killerTeam: "TERRORIST" })]), 0, "a team kill");
  const death = (tick: number) =>
    kill({ eventIndex: 1, tick, killerSteamId: other, victimSteamId: mate, killerTeam: "TERRORIST", victimTeam: "CT" });
  assert.equal(count([hit()], [death(960), kill()]), 0, "already dead");
  assert.equal(count([hit()], [kill(), death(1100)]), 0, "died right after");
  assert.equal(count([hit()], [kill(), death(1300)]), 1, "died much later");
});

test("a demo without the time or the hits is not counted", () => {
  assert.equal(findSaves([hit()], [kill()], null), null);
  assert.equal(findSaves([], [kill()], 64), null);
});
