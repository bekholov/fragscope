import { describe, expect, it } from "vitest";
import { gradeRank, momentGrade } from "./momentGrade";

describe("moment grades", () => {
  it("rates multi-kills by the number of kills", () => {
    expect(momentGrade("double_kill", 2)).toBe("milspec");
    expect(momentGrade("triple_kill", 3)).toBe("restricted");
    expect(momentGrade("quad_kill", 4)).toBe("classified");
    expect(momentGrade("ace", 5)).toBe("covert");
    expect(momentGrade("awp_multi_kill", 3)).toBe("restricted");
    expect(momentGrade("headshot_streak", 5)).toBe("covert");
  });

  it("rates clutches by the number of opponents, not by kills", () => {
    expect(momentGrade("clutch_1v1", 1)).toBe("restricted");
    expect(momentGrade("clutch_1v2", 1)).toBe("classified");
    expect(momentGrade("clutch_1v5", 5)).toBe("rare");
  });

  it("orders grades from common to rare", () => {
    expect(gradeRank("rare")).toBeGreaterThan(gradeRank("covert"));
    expect(gradeRank("covert")).toBeGreaterThan(gradeRank("milspec"));
  });
});
