import { useEffect, useState } from "react";
import { friendsText } from "../../../backend/src/statistics/friendsText";
import type { AppLanguage } from "../../miniapp/api";
import { getAchievements, type Achievements as Data } from "../../statistics/api";
import AchievementList from "./AchievementList";

/** Hidden until a match is analysed; a request that fails leaves the page as it was. */
function Achievements({ language }: { language: AppLanguage }) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    let active = true;
    void getAchievements().then((result) => {
      if (active) setData(result);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!data || data.matches === 0) return null;
  const t = friendsText[language];

  return (
    <section className="dash-section">
      <div className="dash-section-head">
        <h2>{t.achievementsTitle}</h2>
      </div>
      <p className="achievements-lead">
        {t.achievementsText.replace("{n}", String(data.matches))}
      </p>
      <AchievementList data={data} language={language} />
    </section>
  );
}

export default Achievements;
