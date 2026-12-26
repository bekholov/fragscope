import { describe, expect, it } from "vitest";
import { hasSessionCookie } from "./signedIn";

describe("hasSessionCookie", () => {
  it("finds only a filled session cookie", () => {
    expect(hasSessionCookie("nishon_invite=abc; nishon_csrf=token")).toBe(true);
    expect(hasSessionCookie("nishon_csrf=")).toBe(false);
    expect(hasSessionCookie("other_nishon_csrf=token")).toBe(false);
    expect(hasSessionCookie("")).toBe(false);
  });
});
