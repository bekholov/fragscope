import { ArrowRight, ExternalLink } from "lucide-react";
import GuideTop from "../../components/GuideTop";
import { codeGuidePaths, demoGuidePaths, languagePaths } from "../../i18n/language";
import type { Language } from "../../types/language";
import { codeGuideCopy } from "../CodeGuide/codeGuideCopy";
import { demoGuideCopy } from "./demoGuideCopy";
import "../Landing/Landing.css";
import "../CodeGuide/codeGuide.css";

/** A public page people find by searching how to get a FACEIT demo. */
function DemoGuidePage({ language }: { language: Language }) {
  const copy = demoGuideCopy[language];
  const film = `/media/klip-namuna-${language.toLowerCase()}`;
  return (
    <div className="landing">
      <GuideTop language={language} paths={demoGuidePaths} title={copy.title} />
      <main className="code-guide">
        <h1>{copy.title}</h1>
        <p className="code-guide-intro">{copy.intro}</p>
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
            <a className="landing-button quiet" href="https://www.faceit.com/" target="_blank" rel="noreferrer">
              {copy.faceitLink}<ExternalLink size={17} aria-hidden="true" />
            </a>
          </section>
          <figure>
            <video
              src={`${film}.mp4`}
              poster={`${film}.jpg`}
              controls
              playsInline
              preload="none"
              aria-label={copy.filmTitle}
            />
            <figcaption>{copy.filmTitle}</figcaption>
          </figure>
        </div>
        <section>
          <h2>{copy.usesTitle}</h2>
          <div className="code-guide-codes">
            {copy.uses.map((use) => (
              <article key={use.title}>
                <h3>{use.title}</h3>
                <ol className="code-guide-short">
                  {use.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </article>
            ))}
          </div>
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
          <a className="landing-button" href={`${languagePaths[language]}#dashboard/matches`}>
            {copy.cta}<ArrowRight size={18} aria-hidden="true" />
          </a>
        </section>
        <nav className="code-guide-links">
          <a href={languagePaths[language]}>{copy.home}</a>
          <a href={codeGuidePaths[language]}>{codeGuideCopy[language].linkText}</a>
        </nav>
      </main>
    </div>
  );
}

export default DemoGuidePage;
