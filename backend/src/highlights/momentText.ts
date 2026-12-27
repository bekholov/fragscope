export type AppLanguage = "uz" | "ru" | "en";

export const appLanguages: readonly AppLanguage[] = ["uz", "ru", "en"];

const momentTitles: Record<string, Record<AppLanguage, string>> = {
  single_kill: { uz: "Bitta kill", ru: "Один килл", en: "One kill" },
  double_kill: { uz: "Double kill", ru: "Дабл-килл", en: "Double kill" },
  triple_kill: { uz: "Triple kill", ru: "Трипл-килл", en: "Triple kill" },
  quad_kill: { uz: "Quad kill", ru: "Квадра-килл", en: "Quad kill" },
  ace: { uz: "ACE", ru: "Эйс", en: "ACE" },
  awp_multi_kill: { uz: "AWP multi-kill", ru: "Мультикилл с AWP", en: "AWP multi-kill" },
  ak47_multi_kill: { uz: "AK-47 multi-kill", ru: "Мультикилл с AK-47", en: "AK-47 multi-kill" },
  headshot_streak: { uz: "Headshot seriyasi", ru: "Серия хедшотов", en: "Headshot streak" },
  clutch_1v1: { uz: "1 ga 1 clutch", ru: "Клатч 1 на 1", en: "1v1 clutch" },
  clutch_1v2: { uz: "1 ga 2 clutch", ru: "Клатч 1 на 2", en: "1v2 clutch" },
  clutch_1v3: { uz: "1 ga 3 clutch", ru: "Клатч 1 на 3", en: "1v3 clutch" },
  clutch_1v4: { uz: "1 ga 4 clutch", ru: "Клатч 1 на 4", en: "1v4 clutch" },
  clutch_1v5: { uz: "1 ga 5 clutch", ru: "Клатч 1 на 5", en: "1v5 clutch" },
  noscope: { uz: "Noscope", ru: "Ноускоуп", en: "Noscope" },
  blind_kill: { uz: "Ko‘r holatda kill", ru: "Килл вслепую", en: "Blind kill" },
  wallbang: { uz: "Devor orqali kill", ru: "Прострел", en: "Wallbang" },
  smoke_kill: { uz: "Tutun orqali kill", ru: "Килл через смок", en: "Smoke kill" },
};

export function momentTitle(type: string, language: AppLanguage): string {
  return momentTitles[type]?.[language] ?? "CS2";
}

export function mapTitle(mapName: string | null): string | null {
  const name = mapName?.trim().replace(/^(de|cs|ar)_/, "").replaceAll("_", " ");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
}

// Same names as on the site (src/statistics/weaponName.ts).
const weaponNames: Record<string, string> = {
  ak47: "AK-47", awp: "AWP", aug: "AUG", bizon: "PP-Bizon", cz75a: "CZ75-Auto",
  deagle: "Desert Eagle", elite: "Dual Berettas", famas: "FAMAS",
  fiveseven: "Five-SeveN", g3sg1: "G3SG1", galilar: "Galil AR", glock: "Glock-18",
  hegrenade: "HE", hkp2000: "P2000", inferno: "Molotov", m249: "M249",
  m4a1: "M4A4", m4a1_silencer: "M4A1-S", mac10: "MAC-10", mag7: "MAG-7",
  molotov: "Molotov", mp5sd: "MP5-SD", mp7: "MP7", mp9: "MP9", negev: "Negev",
  nova: "Nova", p250: "P250", p90: "P90", revolver: "R8 Revolver",
  sawedoff: "Sawed-Off", scar20: "SCAR-20", sg556: "SG 553", ssg08: "SSG 08",
  taser: "Zeus x27", tec9: "Tec-9", ump45: "UMP-45", usp_silencer: "USP-S",
  xm1014: "XM1014",
};

export function weaponTitle(weapon: string | null): string {
  const key = weapon?.toLowerCase().replace(/^weapon_/, "") ?? "";
  if (/knife|bayonet/.test(key)) return "Knife";
  return weaponNames[key] ?? weapon ?? "";
}

export function roundTitle(roundNumber: number, language: AppLanguage): string {
  return {
    uz: `${roundNumber}-raund`,
    ru: `раунд ${roundNumber}`,
    en: `round ${roundNumber}`,
  }[language];
}

export function momentFacts(
  moment: {
    map_name: string | null;
    round_number: number;
    kill_count: number;
    headshot_count: number;
  },
  language: AppLanguage,
): string {
  const map = mapTitle(moment.map_name);
  const place = roundTitle(moment.round_number, language);
  const kills = {
    uz: `${moment.kill_count} kill, ${moment.headshot_count} headshot`,
    ru: `Убийств: ${moment.kill_count}, в голову: ${moment.headshot_count}`,
    en: `Kills: ${moment.kill_count}, headshots: ${moment.headshot_count}`,
  }[language];
  return `${map ? `${map}, ` : ""}${place}. ${kills}`;
}

export function escapeTelegramHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

// Same five steps and colours as the site (src/statistics/momentGrade.ts).
const grades = {
  milspec: { badge: "🔵", color: "#4b69ff" },
  restricted: { badge: "🟣", color: "#8847ff" },
  classified: { badge: "🩷", color: "#d32ce6" },
  covert: { badge: "🔴", color: "#eb4b4b" },
  rare: { badge: "🟡", color: "#ffc53d" },
};

function momentGrade(type: string, killCount: number): keyof typeof grades {
  const fixed: Record<string, keyof typeof grades> = {
    ace: "covert",
    clutch_1v1: "restricted",
    clutch_1v2: "classified",
    clutch_1v3: "covert",
    clutch_1v4: "rare",
    clutch_1v5: "rare",
  };
  if (fixed[type]) return fixed[type];
  if (killCount >= 5) return "covert";
  if (killCount === 4) return "classified";
  const special = type === "noscope" || type === "blind_kill";
  return killCount === 3 || special ? "restricted" : "milspec";
}

export function momentBadge(type: string, killCount: number): string {
  return grades[momentGrade(type, killCount)].badge;
}

export function momentColor(type: string, killCount: number): string {
  return grades[momentGrade(type, killCount)].color;
}
