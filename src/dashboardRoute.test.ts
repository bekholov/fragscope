import { describe, expect, it } from "vitest";
import { hashForSection, isDashboardHash, sectionFromHash } from "./dashboardRoute";

describe("dashboard addresses", () => {
  it("gives every section its own address and reads it back", () => {
    for (const section of ["home", "matches", "clips", "friends", "league", "profile", "help"] as const) {
      const hash = hashForSection(section);
      expect(isDashboardHash(hash)).toBe(true);
      expect(sectionFromHash(hash)).toBe(section);
    }
  });

  it("keeps the old address and opens the first page for unknown ones", () => {
    expect(hashForSection("home")).toBe("#dashboard");
    for (const hash of ["#dashboard", "#dashboard/", "#dashboard/nothing", "#dashboard?x=1"]) {
      expect(sectionFromHash(hash)).toBe("home");
    }
    expect(isDashboardHash("")).toBe(false);
  });
});
