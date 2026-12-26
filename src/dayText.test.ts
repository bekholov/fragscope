import { describe, expect, it } from "vitest";
import { agoText, dayText } from "./dayText";

const now = Date.parse("2026-12-26T12:00:00");

describe("dayText", () => {
  it("writes Uzbek dates without the browser's help", () => {
    expect(dayText("2026-12-26T12:00:00", "uz")).toBe("26-dekabr");
  });

  it("counts minutes, then hours, then names the day", () => {
    const before = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
    expect(agoText(before(0), "uz", now)).toBe("hozirgina");
    expect(agoText(before(59), "uz", now)).toBe("59 daqiqa oldin");
    expect(agoText(before(150), "uz", now)).toBe("2 soat oldin");
    expect(agoText(before(3 * 24 * 60), "uz", now)).toBe("23-dekabr");
  });
});
