import { describe, expect, it } from "vitest";
import { resolveApiBaseUrl } from "./apiBaseUrl";

describe("resolveApiBaseUrl", () => {
  it("uses the local backend by default only during development", () => {
    expect(resolveApiBaseUrl(undefined, true)).toBe("http://localhost:4000");
    expect(resolveApiBaseUrl(undefined, false)).toBe("");
  });

  it("uses same-origin requests when a production build points at loopback", () => {
    expect(resolveApiBaseUrl("http://localhost:4000", false)).toBe("");
    expect(resolveApiBaseUrl("http://127.0.0.1:4000/", false)).toBe("");
    expect(resolveApiBaseUrl("//localhost:4000", false)).toBe("");
    expect(resolveApiBaseUrl("http://LOCALHOST.:4000", false)).toBe("");
    expect(resolveApiBaseUrl("http://[::1]:4000", false)).toBe("");
  });

  it("preserves an explicitly configured remote API origin", () => {
    expect(resolveApiBaseUrl("https://api.fragscope.com/", false)).toBe(
      "https://api.fragscope.com",
    );
    expect(resolveApiBaseUrl("http://localhost:4000", true)).toBe(
      "http://localhost:4000",
    );
  });
});
