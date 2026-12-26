import { badgeArt } from "../../../backend/src/brand/badgeArt";
import { achievementCards } from "../../../backend/src/statistics/achievementCards";
import type { AppLanguage } from "../../miniapp/api";
import type { Achievements } from "../../statistics/api";
import "./achievements.css";

function AchievementList({ data, language }: { data: Achievements; language: AppLanguage }) {
  return (
    <ul className="achievements">
      {achievementCards(data, language).map(({ kind, count, times, label }) => (
        <li key={kind} className={count === 0 ? "is-missing" : ""}>
          <svg
            className="badge"
            viewBox="-104 -104 208 208"
            aria-hidden="true"
            // Our own drawing, the same one the bot's picture has.
            dangerouslySetInnerHTML={{
              __html: badgeArt(kind, count > 0, Math.max(1, data.bestClutch)),
            }}
          />
          <strong>{times}</strong>
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}

export default AchievementList;
