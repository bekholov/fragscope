import { languagePaths, saveLanguage } from "../i18n/language";
import type { Language } from "../types/language";

const languages: Language[] = ["UZ", "RU", "EN"];

/** The top of a public guide: the way home and the same page in other languages. */
function GuideTop({ language, paths, title }: {
  language: Language;
  paths: Record<Language, string>;
  title: string;
}) {
  return (
    <header className="landing-top">
      <a className="landing-brand" href={languagePaths[language]}>
        <img src="/favicon.svg" alt="" width={30} height={30} />
        NISHON
      </a>
      <nav className="landing-languages" aria-label={title}>
        {languages.map((item) => (
          <a
            key={item}
            href={paths[item]}
            onClick={() => saveLanguage(item)}
            hrefLang={item.toLowerCase()}
            lang={item.toLowerCase()}
            aria-current={item === language ? "page" : undefined}
          >
            {item}
          </a>
        ))}
      </nav>
    </header>
  );
}

export default GuideTop;
