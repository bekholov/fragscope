import { formatWeaponName } from "./weaponName";

export type SteamStat = { name: string; value: number | string };

export type SteamWeapon = {
  id: string;
  name: string;
  kills: number;
  shots: number;
  /** Share of bullets that hit, in percent. Null for shotguns, where one shot hits many times, and for grenades. */
  accuracy: number | null;
  /** How many kills a hundred bullets bring. */
  killsPer100Shots: number | null;
};

export type SteamSummary = {
  killDeath: number | null;
  headshotPercent: number | null;
  winPercent: number | null;
  mvps: number | null;
  bombsPlanted: number | null;
  bombsDefused: number | null;
  knifeKills: number | null;
  /** Everything with at least one kill, most kills first. */
  weapons: SteamWeapon[];
  /** The gun that brings most kills for its bullets, see bestWeapon. */
  best: SteamWeapon | null;
};

const weaponIds = [
  "ak47", "m4a1", "galilar", "famas", "aug", "sg556", "awp", "ssg08", "g3sg1", "scar20",
  "glock", "hkp2000", "p250", "deagle", "elite", "fiveseven", "tec9",
  "mac10", "mp7", "mp9", "ump45", "p90", "bizon",
  "xm1014", "nova", "mag7", "sawedoff", "m249", "negev",
  "taser", "hegrenade", "molotov",
];
const shotguns = new Set(["xm1014", "nova", "mag7", "sawedoff"]);
const noBullets = new Set(["taser", "hegrenade", "molotov"]);
const snipers = new Set(["awp", "ssg08", "g3sg1", "scar20"]);
// Steam counts both guns of the same slot together.
const sharedNames: Record<string, string> = {
  m4a1: "M4A4 / M4A1-S",
  hkp2000: "USP-S / P2000",
  hegrenade: "HE Grenade",
};

const percent = (part: number | null, whole: number | null) =>
  part === null || !whole ? null : Math.round(part / whole * 100);

/**
 * One sniper bullet is one kill, so snipers would always win: they are left
 * out, and so are guns too rarely used to say anything about.
 */
function bestWeapon(weapons: SteamWeapon[]): SteamWeapon | null {
  const all = weapons.reduce((sum, weapon) => sum + weapon.kills, 0);
  return weapons
    .filter((weapon) =>
      !snipers.has(weapon.id) && !shotguns.has(weapon.id) && !noBullets.has(weapon.id) &&
      weapon.killsPer100Shots !== null &&
      weapon.kills >= Math.max(30, all * 0.05)
    )
    .sort((left, right) => right.killsPer100Shots! - left.killsPer100Shots!)[0] ?? null;
}

export function summarizeSteamStats(stats: SteamStat[]): SteamSummary {
  const values = new Map(stats.map(({ name, value }) => [name, Number(value)]));
  const read = (name: string): number | null => {
    const value = values.get(name);
    return value !== undefined && Number.isFinite(value) && value >= 0 ? value : null;
  };
  const weapons = weaponIds.flatMap((id): SteamWeapon[] => {
    const kills = read(`total_kills_${id}`) ?? 0;
    if (kills === 0) return [];
    const shots = read(`total_shots_${id}`) ?? 0;
    return [{
      id,
      name: sharedNames[id] ?? formatWeaponName(id),
      kills,
      shots,
      accuracy: shotguns.has(id) || noBullets.has(id) ? null : percent(read(`total_hits_${id}`), shots),
      killsPer100Shots: shots > 0 ? kills / shots * 100 : null,
    }];
  }).sort((left, right) => right.kills - left.kills);
  const kills = read("total_kills");
  const deaths = read("total_deaths");

  return {
    killDeath: kills === null || !deaths ? null : kills / deaths,
    headshotPercent: percent(read("total_kills_headshot"), kills),
    winPercent: percent(read("total_matches_won"), read("total_matches_played")),
    mvps: read("total_mvps"),
    bombsPlanted: read("total_planted_bombs"),
    bombsDefused: read("total_defused_bombs"),
    knifeKills: read("total_kills_knife"),
    weapons,
    best: bestWeapon(weapons),
  };
}
