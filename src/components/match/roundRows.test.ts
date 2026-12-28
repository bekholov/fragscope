import { describe, expect, it } from "vitest";
import type { RoundStep } from "../../statistics/api";
import { bestRounds, quietKey, roundRows, type RoundMoment } from "./roundRows";

const step = (kills: number, change: Partial<RoundStep> = {}): RoundStep => ({
  kills, died: false, won: true, side: "ct",
  shots: Array.from({ length: kills }, (_, index) => ({ weapon: "ak47", headshot: index === 0 })),
  ...change,
});
const moment = (change: Partial<RoundMoment>): RoundMoment => ({
  id: "a", type: "double_kill", title: "Double kill", round: 1, kills: 2, score: null, clip: null,
  progress: null, problem: null, canCreate: true, ...change,
});

describe("rounds of a match", () => {
  it("lists every round with its kills and weapons", () => {
    const rows = roundRows([step(3), step(0), step(1, { shots: [{ weapon: "awp", headshot: false }] })], []);
    expect(rows.map((row) => row.step.kills)).toEqual([3, 0, 1]);
    expect(rows[0]).toMatchObject({
      whole: null,
      grade: "restricted",
      shots: [
        { weapon: "AK-47", headshot: true, thrown: null },
        { weapon: "AK-47", headshot: false, thrown: null },
        { weapon: "AK-47", headshot: false, thrown: null },
      ],
    });
    expect(rows[2].shots).toEqual([{ weapon: "AWP", headshot: false, thrown: null }]);
  });

  it("tells a kill by fire or a grenade from the rest", () => {
    const fires = ["inferno", "weapon_molotov", "incgrenade", "hegrenade"].map((weapon) =>
      roundRows([step(1, { shots: [{ weapon, headshot: false }] })], [])[0].shots[0]);
    expect(fires.map((shot) => shot.thrown)).toEqual(["fire", "fire", "fire", "blast"]);
    expect(fires[2].weapon).toBe("Molotov");
  });

  it("uses the moment that shows every kill and keeps clips of a part apart", () => {
    const [row] = roundRows([step(3)], [
      moment({ id: "part", clip: "completed" }),
      moment({ id: "idle", type: "ak47_multi_kill", title: "AK-47 bilan multi-kill" }),
      moment({ id: "clutch", type: "clutch_1v2", title: "1 ga 2 clutch", kills: 3 }),
    ]);
    expect(row.whole?.id).toBe("clutch");
    expect(row.parts.map((item) => item.id)).toEqual(["part"]);
    expect(row.special).toEqual(["1 ga 2 clutch"]);
  });

  it("prefers the moment whose clip is already on its way", () => {
    const [row] = roundRows([step(2)], [moment({ id: "a" }), moment({ id: "b", clip: "queued" })]);
    expect(row.whole?.id).toBe("b");
  });

  it("puts the rounds most worth a clip first", () => {
    const rows = roundRows([step(2), step(0), step(1), step(2), step(3), step(2)], [
      moment({ id: "clutch", type: "clutch_1v3", round: 3, kills: 1 }),
      moment({ id: "scored", round: 6, score: 70 }),
    ]);
    expect(bestRounds(rows).map((row) => row.round)).toEqual([3, 5, 6]);
    expect(bestRounds(roundRows([step(0), step(1)], [])).map((row) => row.round)).toEqual([2]);
  });

  it("explains a round without kills by how it ended", () => {
    expect(quietKey(step(0))).toBe("wonAlive");
    expect(quietKey(step(0, { died: true }))).toBe("wonDied");
    expect(quietKey(step(0, { won: false, died: true }))).toBe("lostDied");
    expect(quietKey(step(0, { won: null }))).toBe("alive");
  });
});
