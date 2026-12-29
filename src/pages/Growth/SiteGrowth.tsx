import { useCoach } from "../../components/coach/useCoach";
import GrowthPage from "../../components/growth/GrowthPage";
import type { AppLanguage } from "../../miniapp/api";
import { getGrowth, readCoach } from "../../statistics/api";

function SiteGrowth({ language }: { language: AppLanguage }) {
  const coach = useCoach(readCoach, true, 1);
  return <div className="dash"><GrowthPage language={language} read={getGrowth} coach={coach} /></div>;
}

export default SiteGrowth;
