import { useSyncExternalStore } from "react";
import { mapPicture, picturedMaps } from "../match/mapPicture";

type Played = { map: string | null; at: string | null };

const key = "nishon_last_map";
const listeners = new Set<() => void>();

function load(): string | null {
  try {
    // Only one of our own pictures, whatever the browser has kept.
    return mapPicture(localStorage.getItem(key));
  } catch {
    return null;
  }
}

let picture = typeof window === "undefined" ? null : load();

/** The map of the newest match that has a picture. */
export function newestMap(matches: Played[]): string | null {
  return matches
    .filter((match) => match.at !== null && mapPicture(match.map) !== null)
    .sort((left, right) => Date.parse(right.at!) - Date.parse(left.at!))[0]?.map ?? null;
}

/** For visitors without a match of their own: another map every day. */
export function mapOfTheDay(now: Date): string {
  const day = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
  return picturedMaps[day % picturedMaps.length];
}

const picturedToday = mapPicture(mapOfTheDay(new Date()));

/** Kept in the browser, so every page has it before the matches arrive; null forgets it. */
export function rememberMap(map: string | null): void {
  const next = mapPicture(map);
  try {
    if (next && map) localStorage.setItem(key, map);
    else localStorage.removeItem(key);
  } catch {
    // Without storage the picture lasts until the page is closed.
  }
  if (next === picture) return;
  picture = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useLastMapPicture = () => useSyncExternalStore(subscribe, () => picture ?? picturedToday, () => null);
