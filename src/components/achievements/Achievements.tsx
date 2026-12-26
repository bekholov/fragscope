import { useEffect, useState } from "react";
import type { Translations } from "../../i18n/types";
import { getAchievements, type AchievementCounts } from "../../statistics/api";
import AchievementBadge, { type AchievementKind } from "./AchievementBadge";
import "./achievements.css";

/** Hidden until a match is analysed; a request that fails leaves the page as it was. */
function Achievements({ t }: { t: Translations }) {
  const [counts, setCounts] = useState<AchievementCounts | null>(null);
  useEffect(() => {
    let active = true;
    void getAchievements().then((result) => {
      if (active) setCounts(result);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!counts || counts.matches === 0) return null;

  const badges: Array<{ kind: AchievementKind; count: number; label: string }> = [
    { kind: "ace", count: counts.aces, label: "ACE" },
    {
      kind: "clutch",
      count: counts.clutches,
      label: counts.bestClutch > 0
        ? t.achievementClutchBest.replace("{n}", String(counts.bestClutch))
        : t.achievementClutch,
    },
    { kind: "quad", count: counts.quads, label: t.achievementQuad },
    { kind: "knife", count: counts.knives, label: t.achievementKnife },
    { kind: "noscope", count: counts.noscopes, label: t.achievementNoscope },
    { kind: "wallbang", count: counts.wallbangs, label: t.achievementWallbang },
  ];

  return (
    <section className="dash-section">
      <div className="dash-section-head">
        <h2>{t.achievementsTitle}</h2>
      </div>
      <p className="achievements-lead">
        {t.achievementsText.replace("{n}", String(counts.matches))}
      </p>
      <ul className="achievements">
        {badges.map(({ kind, count, label }) => (
          <li key={kind} className={count === 0 ? "is-missing" : ""}>
            <AchievementBadge kind={kind} opponents={Math.max(1, counts.bestClutch)} />
            <strong>
              {count === 0 ? t.achievementMissing : t.achievementTimes.replace("{n}", String(count))}
            </strong>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default Achievements;
