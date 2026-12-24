import { describe, expect, it } from "vitest";
import { languageFromPath, languagePaths } from "./language";

describe("language addresses", () => {
  it("reads the language from every public address", () => {
    expect(languageFromPath(languagePaths.RU)).toBe("RU");
    expect(languageFromPath("/en/")).toBe("EN");
    expect(languageFromPath("/")).toBeNull();
    expect(languageFromPath("/russia")).toBeNull();
  });
});
