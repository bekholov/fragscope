import type { Language } from "../types/language";

const storageKey = "fragscope_language";

export const languagePaths: Record<Language, string> = {
  UZ: "/",
  RU: "/ru",
  EN: "/en",
};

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
