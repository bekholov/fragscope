// Our own pictures of the maps, taken in the game.
export const picturedMaps = [
  "ancient", "anubis", "cache", "dust2", "inferno", "mirage", "nuke", "overpass", "train", "vertigo",
];

/** The picture for a map named "de_dust2" or "Dust2"; null for a map without one. */
export function mapPicture(name: string | null): string | null {
  const map = name?.trim().toLowerCase().replace(/^(de|cs|ar)_/, "").split(/[ _]/)[0] ?? "";
  return picturedMaps.includes(map) ? `/maps/${map}.webp` : null;
}
