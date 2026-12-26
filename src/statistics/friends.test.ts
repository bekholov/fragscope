import { expect, it } from "vitest";
import { initial, metricText } from "./friends";

it("writes each number the way players know it", () => {
  expect(metricText("rating", 1.1)).toBe("1.10");
  expect(metricText("adr", 88)).toBe("88.0");
  expect(metricText("kast", 74)).toBe("74%");
  expect(metricText("clutches", 2)).toBe("2");
  expect(metricText("headshots", null)).toBe("—");
});

it("finds a letter in any nickname", () => {
  expect(initial("!! niko")).toBe("N");
  expect(initial("🔥")).toBe("?");
  expect(initial(null)).toBe("?");
});
