import type { MouseEvent } from "react";
import { Film, KeyRound, Search, Send, Users } from "lucide-react";
import { adminUrl, telegramBotUrl } from "../../features";
import { codeGuidePaths, demoGuidePaths } from "../../i18n/language";
import type { Language } from "../../types/language";
import { pepper } from "../../components/moments/pepper";
import { codeGuideCopy } from "../CodeGuide/codeGuideCopy";
import { demoGuideCopy } from "../DemoGuide/demoGuideCopy";
import { faqCopy, helpCopy } from "./helpCopy";
import "./help.css";

// The bot opens with the question field ready.
const askUrl = `${telegramBotUrl}?start=ask`;

// In the order of helpCopy.problems.
const problemIcons = [Search, KeyRound, Film, Users];

/** Questions and the way to a person, for the site and the mini app. */
function HelpList({ language, onAdmin }: {
  language: Language;
  /** The mini app opens a chat its own way. */
  onAdmin?: (url: string) => void;
}) {
  const copy = helpCopy[language];
  const link = (url: string) => ({
    target: "_blank",
    rel: "noreferrer",
    onClick: onAdmin && ((event: MouseEvent) => { event.preventDefault(); onAdmin(url); }),
  });
  return (
    <>
      <section className="help-problems">
        <h2>{copy.problemsTitle}</h2>
        <div>
          {copy.problems.map((item, index) => {
            const Icon = problemIcons[index];
            return (
              <details key={item.question}>
                <summary>
                  <i aria-hidden="true"><Icon size={24} /></i>
                  <span>{item.question}</span>
                </summary>
                <p>{item.answer}</p>
                {item.cases ? (
                  <dl>
                    {item.cases.map(({ head, text }) => (
                      <div key={head}><dt>{head}</dt><dd>{text}</dd></div>
                    ))}
                  </dl>
                ) : null}
                {Icon === KeyRound ? (
                  <a href={codeGuidePaths[language]} target="_blank" rel="noreferrer">
                    {codeGuideCopy[language].linkText}
                  </a>
                ) : null}
              </details>
            );
          })}
        </div>
      </section>
      <section className="help-general">
        <h2>{copy.generalTitle}</h2>
        {faqCopy[language].map((item) => (
          <details key={item.question}>
            <summary>
              <svg viewBox="-20 -38 40 56" aria-hidden="true">
                <path d={pepper} fill="currentColor" fillRule="evenodd" />
              </svg>
              <span>{item.question}</span>
            </summary>
            <p>{item.answer}</p>
            {item.question.includes("FACEIT") ? (
              <a href={demoGuidePaths[language]} target="_blank" rel="noreferrer">
                {demoGuideCopy[language].linkText}
              </a>
            ) : null}
          </details>
        ))}
      </section>
      <section className="help-admin">
        <img src="/qoplon.webp" alt="" width={172} height={150} loading="lazy" />
        <div>
          <h2>{copy.adminTitle}</h2>
          <p>{copy.adminText}</p>
        </div>
        <div className="help-admin-links">
          <a className="help-admin-main" href={askUrl} {...link(askUrl)}>
            <Send size={18} aria-hidden="true" />
            {copy.adminButton}
          </a>
          <a href={adminUrl} {...link(adminUrl)}>{copy.adminProfile}</a>
        </div>
      </section>
    </>
  );
}

export default HelpList;
