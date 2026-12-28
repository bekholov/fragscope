import { expect, test } from "vitest";
import { newestMap } from "./lastMap";

test("the backdrop is the newest match on a map with a picture", () => {
  expect(newestMap([
    { map: "de_mirage", at: "2026-12-20T10:00:00Z" },
    { map: "de_nuke", at: "2026-12-22T10:00:00Z" },
    { map: "cs_office", at: "2026-12-24T10:00:00Z" },
    { map: "de_dust2", at: null },
  ])).toBe("de_nuke");
  expect(newestMap([])).toBeNull();
});
