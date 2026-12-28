import { useEffect, useState } from "react";
import type { AppLanguage } from "../../miniapp/api";
import { getSaves, type Saves } from "../../statistics/api";
import SavesCard from "./SavesCard";

/** Hidden until a match is counted; a request that fails leaves the page as it was. */
function SiteSaves({ language, held, quiet }: {
  language: AppLanguage;
  /** The page does not know yet what stands here, so the place is only kept. */
  held: boolean;
  /** Something else already stands here: no place is kept. */
  quiet: boolean;
}) {
  const [data, setData] = useState<Saves | null>();
  useEffect(() => {
    let active = true;
    void getSaves().then((result) => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setData(null);
    });
    return () => { active = false; };
  }, []);
  if (held || (data === undefined && !quiet)) return <div className="saves-place" aria-hidden="true" />;
  if (!data || data.matches === 0) return null;
  return <SavesCard data={data} language={language} />;
}

export default SiteSaves;
