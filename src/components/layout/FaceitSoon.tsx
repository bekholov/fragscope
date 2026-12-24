import type { Translations } from "../../i18n/types";

function FaceitSoon({ t }: { t: Translations }) {
  return (
    <aside className="soon">
      <div>
        <h2>{t.faceitSoonTitle}</h2>
        <p>{t.faceitSoonText}</p>
      </div>
      <span>{t.soonLabel}</span>
    </aside>
  );
}

export default FaceitSoon;
