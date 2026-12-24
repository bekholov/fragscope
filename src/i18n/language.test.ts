import { describe, expect, it } from "vitest";
import { isPrivacyPath, languageFromPath, languagePaths, privacyPaths } from "./language";

describe("language addresses", () => {
  it("finds the privacy page in every language", () => {
    expect(Object.values(privacyPaths).every(isPrivacyPath)).toBe(true);
    expect(isPrivacyPath("/ru/privacy/")).toBe(true);
    expect(isPrivacyPath("/ru")).toBe(false);
    expect(languageFromPath(privacyPaths.UZ)).toBeNull();
    expect(languageFromPath(privacyPaths.EN)).toBe("EN");
  });

  it("reads the language from every public address", () => {
    expect(languageFromPath(languagePaths.RU)).toBe("RU");
    expect(languageFromPath("/en/")).toBe("EN");
    expect(languageFromPath("/")).toBeNull();
    expect(languageFromPath("/russia")).toBeNull();
  });
});
