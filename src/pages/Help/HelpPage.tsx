import type { Language } from "../../types/language";
import HelpList from "./HelpList";
import { helpCopy } from "./helpCopy";

function HelpPage({ language }: { language: Language }) {
  return (
    <div className="dash help">
      <header className="dash-head">
        <h1>{helpCopy[language].title}</h1>
        <p>{helpCopy[language].text}</p>
      </header>
      <HelpList language={language} />
    </div>
  );
}

export default HelpPage;
