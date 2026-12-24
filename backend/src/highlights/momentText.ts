export type AppLanguage = "uz" | "ru" | "en";

export const appLanguages: readonly AppLanguage[] = ["uz", "ru", "en"];

const momentTitles: Record<string, Record<AppLanguage, string>> = {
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
};

export function momentTitle(type: string, language: AppLanguage): string {
  return momentTitles[type]?.[language] ?? "CS2";
}

export function mapTitle(mapName: string | null): string | null {
  const name = mapName?.trim().replace(/^(de|cs|ar)_/, "").replaceAll("_", " ");
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : null;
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
  const place = {
    uz: `${moment.round_number}-raund`,
    ru: `раунд ${moment.round_number}`,
    en: `round ${moment.round_number}`,
  }[language];
  const kills = {
    uz: `${moment.kill_count} kill, ${moment.headshot_count} headshot`,
    ru: `убийств: ${moment.kill_count}, в голову: ${moment.headshot_count}`,
    en: `kills: ${moment.kill_count}, headshots: ${moment.headshot_count}`,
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
export function momentBadge(type: string, killCount: number): string {
  const fixed: Record<string, string> = {
    ace: "🔴",
    clutch_1v1: "🟣",
    clutch_1v2: "🩷",
    clutch_1v3: "🔴",
    clutch_1v4: "🟡",
    clutch_1v5: "🟡",
  };
  if (fixed[type]) return fixed[type];
  if (killCount >= 5) return "🔴";
  if (killCount === 4) return "🩷";
  return killCount === 3 ? "🟣" : "🔵";
}
