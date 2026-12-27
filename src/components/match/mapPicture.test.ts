import { existsSync } from "node:fs";
import { expect, test } from "vitest";
import { mapPicture } from "./mapPicture";

test("a map finds its picture by either name", () => {
  expect(mapPicture("de_dust2")).toBe("/maps/dust2.webp");
  expect(mapPicture("Ancient night")).toBe("/maps/ancient.webp");
  expect(mapPicture("Office")).toBeNull();
  expect(mapPicture(null)).toBeNull();
});

test("every named picture is there", () => {
  for (const map of ["ancient", "anubis", "cache", "dust2", "inferno", "mirage", "nuke", "overpass", "train", "vertigo"]) {
    expect(existsSync(`public${mapPicture(map)}`), map).toBe(true);
  }
});
