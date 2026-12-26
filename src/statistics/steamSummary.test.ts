import { expect, it } from "vitest";
import { summarizeSteamStats } from "./steamSummary";

const gun = (id: string, kills: number, shots: number, hits: number) => [
  { name: `total_kills_${id}`, value: kills },
  { name: `total_shots_${id}`, value: shots },
  { name: `total_hits_${id}`, value: hits },
];

it("ranks guns by kills, not by bullets", () => {
  const { weapons } = summarizeSteamStats([
    ...gun("negev", 300, 37000, 1500), ...gun("awp", 1100, 2600, 1300), ...gun("ak47", 1000, 20000, 4000),
  ]);
  expect(weapons.map((weapon) => weapon.name)).toEqual(["AWP", "AK-47", "Negev"]);
  expect(weapons[0].accuracy).toBe(50);
});

it("picks the best result among guns in real use, without snipers", () => {
  const { best } = summarizeSteamStats([
    ...gun("awp", 1100, 2600, 1300), ...gun("ak47", 1000, 20000, 4000),
    ...gun("aug", 450, 8000, 1900), ...gun("deagle", 20, 100, 40),
  ]);
  expect(best?.name).toBe("AUG");
});

it("names guns Steam counts together and skips a shotgun's accuracy", () => {
  const { weapons } = summarizeSteamStats([...gun("m4a1", 10, 100, 20), ...gun("nova", 5, 20, 60)]);
  expect(weapons[0].name).toBe("M4A4 / M4A1-S");
  expect(weapons[1].accuracy).toBeNull();
});

it("counts the totals and leaves out what Steam did not send", () => {
  const summary = summarizeSteamStats([
    { name: "total_kills", value: 1646 }, { name: "total_deaths", value: "2179" },
    { name: "total_kills_headshot", value: 500 }, { name: "total_matches_played", value: 0 },
  ]);
  expect(summary.killDeath).toBeCloseTo(0.755, 2);
  expect(summary.headshotPercent).toBe(30);
  expect(summary).toMatchObject({ winPercent: null, mvps: null, weapons: [], best: null });
});
