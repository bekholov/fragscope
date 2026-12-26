import { useSignedIn } from "../../auth/signedIn";
import { contactUrl } from "../../features";
import { languagePaths, privacyPaths, saveLanguage } from "../../i18n/language";
import type { Language } from "../../types/language";
import { landingCopy } from "../Landing/landingCopy";
import { privacyCopy } from "./privacyCopy";
import "../Landing/Landing.css";
import "./Privacy.css";

const languages: Language[] = ["UZ", "RU", "EN"];

function PrivacyPage({ language }: { language: Language }) {
  const copy = privacyCopy[language];
  const signedIn = useSignedIn();
  return (
    <div className="landing">
      <header className="landing-top">
        <a className="landing-brand" href={languagePaths[language]}>
          <img src="/favicon.svg" alt="" width={30} height={30} />
          NISHON
        </a>
        <nav className="landing-languages" aria-label={copy.title}>
          {languages.map((item) => (
            <a
              key={item}
              href={privacyPaths[item]}
              // "/" alone is not a choice, so the click is what gets remembered.
              onClick={() => saveLanguage(item)}
              hrefLang={item.toLowerCase()}
              lang={item.toLowerCase()}
              aria-current={item === language ? "page" : undefined}
            >
              {item}
            </a>
          ))}
        </nav>
        {signedIn ? (
          <a className="landing-button small" href={`${languagePaths[language]}#dashboard`}>
            {landingCopy[language].openSignedIn}
          </a>
        ) : null}
      </header>
      <main className="privacy">
        <h1>{copy.title}</h1>
        <p>{copy.intro}</p>
        <p>{copy.updated}</p>
        {copy.sections.map((section) => (
          <section key={section.title}>
            <h2>{section.title}</h2>
            <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ))}
        {contactUrl ? (
          <section>
            <h2>{copy.contactTitle}</h2>
            <p>{copy.contactText} <a href={contactUrl}>{copy.contactLink}</a></p>
          </section>
        ) : null}
        <a href={languagePaths[language]}>{copy.home}</a>
      </main>
    </div>
  );
}

export default PrivacyPage;
