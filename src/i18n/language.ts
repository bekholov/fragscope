import type { Language } from "../types/language";

const storageKey = "nishon_language";

export const languagePaths: Record<Language, string> = {
  UZ: "/",
  RU: "/ru",
  EN: "/en",
};

export const privacyPaths: Record<Language, string> = {
  UZ: "/privacy",
  RU: "/ru/privacy",
  EN: "/en/privacy",
};

/** The words people search for are part of the address. */
export const codeGuidePaths: Record<Language, string> = {
  UZ: "/cs2-match-kodi",
  RU: "/ru/kod-matcha-cs2",
  EN: "/en/cs2-match-code",
};

export const demoGuidePaths: Record<Language, string> = {
  UZ: "/faceit-demo-yuklash",
  RU: "/ru/kak-skachat-demo-faceit",
  EN: "/en/download-faceit-demo",
};

export function isDemoGuidePath(pathname: string): boolean {
  return Object.values(demoGuidePaths).includes(pathname.replace(/\/$/, ""));
}

export function isCodeGuidePath(pathname: string): boolean {
  return Object.values(codeGuidePaths).includes(pathname.replace(/\/$/, ""));
}

export function isPrivacyPath(pathname: string): boolean {
  return Object.values(privacyPaths).includes(pathname.replace(/\/$/, ""));
}

export function languageFromPath(pathname: string): Language | null {
  const segment = pathname.split("/")[1];
  if (segment === "ru") return "RU";
  if (segment === "en") return "EN";
  return null;
}

function isLanguage(value: unknown): value is Language {
  return value === "UZ" || value === "RU" || value === "EN";
}

export function loadLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (isLanguage(stored)) return stored;
  } catch {
    // Storage can be blocked; the default language still works.
  }
  return "UZ";
}

export function saveLanguage(language: Language): void {
  try {
    window.localStorage.setItem(storageKey, language);
  } catch {
    // The choice then lasts until the page is closed.
  }
}

export function initialLandingLanguage(): Language {
  return languageFromPath(window.location.pathname) ?? "UZ";
}
