import LanguageSelector from "../navigation/LanguageSelector";
import type { Language } from "../../types/language";

type TopbarProps = {
  language: Language;
  onLanguageChange: (language: Language) => void;
};

function Topbar({ language, onLanguageChange }: TopbarProps) {
  return (
    <header className="topbar">
      <div className="status">
        <span className="status-dot" />
        SYSTEM ONLINE
      </div>

      <div className="top-actions">
        <LanguageSelector
          language={language}
          onLanguageChange={onLanguageChange}
        />
        <div className="avatar">P</div>
      </div>
    </header>
  );
}

export default Topbar;
