import { describe, expect, it } from "vitest";
import { ago, dayName, errorName, gigabytes, momentName } from "./format";

describe("admin panel texts", () => {
  it("names days, times, sizes and moments", () => {
    expect(dayName("2026-12-04")).toBe("4-dekabr");
    expect([ago(0), ago(59), ago(60), ago(2880)]).toEqual([
      "hozirgina", "59 daqiqa oldin", "1 soat oldin", "2 kun oldin",
    ]);
    expect(gigabytes(1024 ** 3 / 2)).toBe("0.50 GB");
    expect([momentName("clutch_1v4"), momentName("ace"), momentName("new")])
      .toEqual(["1 ga 4 clutch", "ACE", "new"]);
  });

  it("keeps the code of an error it has no words for", () => {
    expect(errorName("demo_expired")).toMatch(/Demo eskirgan/);
    expect(errorName("odd_code")).toBe("Xato kodi: odd_code");
    expect(errorName(null)).toBe("Sababi yozilmagan.");
  });
});
