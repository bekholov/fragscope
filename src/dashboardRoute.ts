import type { NavigationId } from "./types/navigation";

const root = "#dashboard";
const sections: readonly NavigationId[] = ["home", "matches", "clips", "growth", "friends", "league", "profile", "help"];

export function isDashboardHash(hash: string): boolean {
  return hash.startsWith(root);
}

/** "#dashboard/clips" opens the clips; anything unknown opens the first page. */
export function sectionFromHash(hash: string): NavigationId {
  const name = hash.slice(root.length).match(/^\/([a-z]+)/)?.[1];
  return sections.find((section) => section === name) ?? "home";
}

export function hashForSection(section: NavigationId): string {
  return section === "home" ? root : `${root}/${section}`;
}
