import { expect, test } from "vitest";
import { mapOfTheDay, newestMap } from "./lastMap";

test("the backdrop is the newest match on a map with a picture", () => {
  expect(newestMap([
    { map: "de_mirage", at: "2026-12-20T10:00:00Z" },
    { map: "de_nuke", at: "2026-12-22T10:00:00Z" },
    { map: "cs_office", at: "2026-12-24T10:00:00Z" },
    { map: "de_dust2", at: null },
  ])).toBe("de_nuke");
  expect(newestMap([])).toBeNull();
});

test("visitors see another map every day", () => {
  const today = mapOfTheDay(new Date(2026, 11, 28, 0, 5));
  expect(mapOfTheDay(new Date(2026, 11, 28, 23, 55))).toBe(today);
  expect(mapOfTheDay(new Date(2026, 11, 29, 0, 5))).not.toBe(today);
});
