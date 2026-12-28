import { ArrowRight, ExternalLink } from "lucide-react";
import GuideTop from "../../components/GuideTop";
import { codeGuidePaths, demoGuidePaths, languagePaths } from "../../i18n/language";
import type { Language } from "../../types/language";
import { demoGuideCopy } from "../DemoGuide/demoGuideCopy";
import { codeGuideCopy, steamCodesUrl } from "./codeGuideCopy";
import "../Landing/Landing.css";
import "./codeGuide.css";

/** A public page people find by searching for the two Steam codes. */
function CodeGuidePage({ language }: { language: Language }) {
  const copy = codeGuideCopy[language];
  const film = `/media/steam-ulash-${language.toLowerCase()}`;
  return (
    <div className="landing">
      <GuideTop language={language} paths={codeGuidePaths} title={copy.title} />
      <main className="code-guide">
        <h1>{copy.title}</h1>
        <p className="code-guide-intro">{copy.intro}</p>
        <ul className="code-guide-codes">
          {copy.codes.map((code) => (
            <li key={code.name}>
              <h2>{code.name}</h2>
              <code>{code.looks}</code>
              <p>{code.text}</p>
            </li>
          ))}
        </ul>
        <div className="code-guide-how">
          <section>
            <h2>{copy.stepsTitle}</h2>
            <ol>
              {copy.steps.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
            <a className="landing-button quiet" href={steamCodesUrl} target="_blank" rel="noreferrer">
              {copy.steamLink}<ExternalLink size={17} aria-hidden="true" />
            </a>
          </section>
          <figure>
            <video
              src={`${film}.mp4`}
              poster={`${film}.jpg`}
              width={1080}
              height={1080}
              controls
              playsInline
              preload="none"
              aria-label={copy.filmTitle}
            />
            <figcaption>{copy.filmTitle}</figcaption>
          </figure>
        </div>
        <section>
          <h2>{copy.gameTitle}</h2>
          <p>{copy.gameText}</p>
        </section>
        <section>
          <h2>{copy.missingTitle}</h2>
          <ul>{copy.missing.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
        <section>
          <h2>{copy.safeTitle}</h2>
          <ul>{copy.safe.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
        <section className="code-guide-next">
          <h2>{copy.ctaTitle}</h2>
          <p>{copy.ctaText}</p>
          <a className="landing-button" href={`${languagePaths[language]}#dashboard/profile`}>
            {copy.cta}<ArrowRight size={18} aria-hidden="true" />
          </a>
        </section>
        <nav className="code-guide-links">
          <a href={languagePaths[language]}>{copy.home}</a>
          <a href={demoGuidePaths[language]}>{demoGuideCopy[language].linkText}</a>
        </nav>
      </main>
    </div>
  );
}

export default CodeGuidePage;
