export function formatMapName(
  mapName: string | null,
  unavailable = "—",
): string {
  const name = mapName?.trim().replace(/^(de|cs|ar)_/, "").replaceAll("_", " ");
  if (!name) return unavailable;
  return name.charAt(0).toUpperCase() + name.slice(1);
}
