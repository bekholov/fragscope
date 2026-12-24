import FaceitSoon from "../../components/layout/FaceitSoon";
import type { Translations } from "../../i18n/types";

function LeagueSoonPage({ t }: { t: Translations }) {
  return (
    <div className="dash">
      <header className="dash-head">
        <h1>{t.leagueSoonTitle}</h1>
        <p>{t.leagueSoonText}</p>
      </header>
      <FaceitSoon t={t} />
    </div>
  );
}

export default LeagueSoonPage;
