import { useEffect, useState } from "react";
import type { AppLanguage } from "../../miniapp/api";
import { getSaves, getSavesPicture, type Saves } from "../../statistics/api";
import { sharePicture } from "../../statistics/sharePicture";
import SavesCard from "./SavesCard";

/** Hidden until a match is counted; a request that fails leaves the page as it was. */
function SiteSaves({ language }: { language: AppLanguage }) {
  const [data, setData] = useState<Saves | null>(null);
  useEffect(() => {
    let active = true;
    void getSaves().then((result) => {
      if (active) setData(result);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!data || data.matches === 0) return null;
  return (
    <SavesCard
      data={data}
      language={language}
      onPicture={async () => {
        await sharePicture(await getSavesPicture(language));
        return false;
      }}
    />
  );
}

export default SiteSaves;
