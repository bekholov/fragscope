import { describe, expect, it } from "vitest";
import {
  ago, canRetry, dayName, errorName, gigabytes, logText, momentName, momentPlace,
} from "./format";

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

  it("names where a clip is from and what the owner changed", () => {
    expect(momentPlace({ momentType: "ace", mapName: "de_mirage", roundNumber: 7 }))
      .toBe("ACE, Mirage, 7-raund");
    expect(momentPlace({ momentType: null, mapName: null, roundNumber: null })).toBe("");
    expect(logText({ action: "switched_off", subject: "clips" })).toBe("O‘chirildi: Klip yaratish");
    expect(logText({ action: "user_blocked", subject: null })).toMatch(/ismsiz/);
  });

  it("offers another try only when it can help", () => {
    expect(canRetry({ kind: "clip", code: "render_failed" })).toBe(true);
    expect(canRetry({ kind: "clip", code: "demo_expired" })).toBe(false);
    expect(canRetry({ kind: "upload", code: "parser_timeout" })).toBe(false);
  });

  it("keeps the code of an error it has no words for", () => {
    expect(errorName("demo_expired")).toMatch(/Demo eskirgan/);
    expect(errorName("odd_code")).toBe("Xato kodi: odd_code");
    expect(errorName(null)).toBe("Sababi yozilmagan.");
  });
});
