import type { Language } from "../../types/language";
import HelpList from "./HelpList";
import { helpCopy } from "./helpCopy";

function HelpPage({ language }: { language: Language }) {
  return (
    <div className="dash help">
      <header className="help-head">
        <div>
          <h1>{helpCopy[language].title}</h1>
          <p>{helpCopy[language].text}</p>
        </div>
        <img src="/nishoncha.svg" alt="" width={172} height={162} />
      </header>
      <HelpList language={language} />
    </div>
  );
}

export default HelpPage;
