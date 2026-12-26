import { achievementKinds, type AchievementKind } from "../brand/badgeArt.js";
import type { AppLanguage } from "../highlights/momentText.js";
import { friendsText } from "./friendsText.js";

/** What stands under each badge. The site imports this file too. */
export function achievementCards(
  { counts, bestClutch }: { counts: Record<AchievementKind, number>; bestClutch: number },
  language: AppLanguage,
) {
  const t = friendsText[language];
  const labels: Record<AchievementKind, string> = {
    ace: "ACE",
    clutch: bestClutch > 0
      ? t.achievementClutchBest.replace("{n}", String(bestClutch))
      : t.achievementClutch,
    quad: t.achievementQuad,
    knife: t.achievementKnife,
    zeus: t.achievementZeus,
    grenade: t.achievementGrenade,
    fire: t.achievementFire,
    noscope: t.achievementNoscope,
    wallbang: t.achievementWallbang,
  };
  return achievementKinds.map((kind) => ({
    kind,
    count: counts[kind],
    times: counts[kind] === 0
      ? t.achievementMissing
      : t.achievementTimes.replace("{n}", String(counts[kind])),
    label: labels[kind],
  }));
}
