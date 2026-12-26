import { Send } from "lucide-react";
import { adminUrl } from "../../features";
import type { Language } from "../../types/language";
import { faqCopy, helpCopy } from "./helpCopy";
import "./help.css";

/** Questions and the way to a person, for the site and the mini app. */
function HelpList({ language, onAdmin }: {
  language: Language;
  /** The mini app opens the chat its own way. */
  onAdmin?: () => void;
}) {
  const copy = helpCopy[language];
  const groups = [
    { title: copy.problemsTitle, items: copy.problems },
    { title: copy.generalTitle, items: faqCopy[language] },
  ];
  return (
    <>
      {groups.map(({ title, items }) => (
        <section key={title} className="help-group">
          <h2>{title}</h2>
          {items.map((item) => (
            <details key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </section>
      ))}
      <section className="help-admin">
        <div>
          <h2>{copy.adminTitle}</h2>
          <p>{copy.adminText}</p>
        </div>
        <a
          href={adminUrl}
          target="_blank"
          rel="noreferrer"
          onClick={onAdmin && ((event) => { event.preventDefault(); onAdmin(); })}
        >
          <Send size={18} aria-hidden="true" />
          {copy.adminButton}
        </a>
      </section>
    </>
  );
}

export default HelpList;
