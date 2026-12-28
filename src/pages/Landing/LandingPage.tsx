import { useRef, useState } from "react";
import { ArrowRight, Check, Send } from "lucide-react";
import SampleVideo from "../../components/clips/SampleVideo";
import { sampleClips, type SampleLanguage } from "../../components/clips/samplePicture";
import { useSampleReel } from "../../components/clips/useSampleReel";
import GradeMark from "../../components/moments/GradeMark";
import MatchTimeline from "../../components/moments/MatchTimeline";
import { useSignedIn } from "../../auth/signedIn";
import InviteNotice from "../../components/invite/InviteNotice";
import { telegramBotUrl } from "../../features";
import { codeGuidePaths, demoGuidePaths, languagePaths, privacyPaths, saveLanguage } from "../../i18n/language";
import type { Language } from "../../types/language";
import { codeGuideCopy } from "../CodeGuide/codeGuideCopy";
import { demoGuideCopy } from "../DemoGuide/demoGuideCopy";
import { privacyCopy } from "../Privacy/privacyCopy";
import ChatScene from "./ChatScene";
import HeroMap from "./HeroMap";
import { useMotion } from "./useMotion";
import { landingCopy } from "./landingCopy";
import "./Landing.css";
import "./motion.css";

const languages: Language[] = ["UZ", "RU", "EN"];
const sampleRounds = 23;

function LandingPage({ language }: { language: Language }) {
  const copy = landingCopy[language];
  const signedIn = useSignedIn();
  const start = signedIn ? copy.openSignedIn : copy.heroCta;
  const sampleLanguage = language.toLowerCase() as SampleLanguage;
  const root = useRef<HTMLDivElement>(null);
  useMotion(root);
  const reel = useSampleReel();
  const [selected, setSelected] = useState("d");
  const moment =
    copy.sampleMoments.find((item) => item.id === selected) ??
    copy.sampleMoments[0];

  return (
    <div className="landing has-map" ref={root}>
      <HeroMap map={reel.clip?.map ?? null} />
      <a className="landing-skip" href="#main">{copy.skip}</a>

      <div className="landing-rim" aria-hidden="true" />
      <header className="landing-top">
        <a className="landing-brand" href={languagePaths[language]}>
          <img src="/favicon.svg" alt="" width={30} height={30} />
          NISHON
        </a>
        <nav className="landing-nav" aria-label={copy.navLabel}>
          <a href="#grades">{copy.nav.grades}</a>
          <a href="#steps">{copy.nav.steps}</a>
          <a href="#ai">{copy.nav.ai}</a>
          <a href="#price">{copy.nav.price}</a>
          <a href="#faq">{copy.nav.faq}</a>
        </nav>
        <nav className="landing-languages" aria-label={copy.languageLabel}>
          {languages.map((item) => (
            <a
              key={item}
              href={languagePaths[item]}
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
        <a className="landing-button small" href="#dashboard">
          {signedIn ? copy.openSignedIn : copy.open}
        </a>
      </header>

      <main id="main">
        <section className="hero">
          <div className="hero-copy">
            <h1>{copy.heroTitle}</h1>
            <p>{copy.heroText}</p>
            {signedIn ? null : <InviteNotice language={sampleLanguage} />}
            <div className="hero-actions">
              <a className="landing-button" href="#dashboard">
                {start}<ArrowRight size={18} aria-hidden="true" />
              </a>
              <a
                className="landing-button quiet"
                href={telegramBotUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Send size={17} aria-hidden="true" />{copy.heroBot}
              </a>
            </div>
            <small>{copy.heroNote}</small>
          </div>
          <figure className="hero-video">
            <SampleVideo key={language} language={sampleLanguage} label={copy.videoLabel} reel={reel} />
            <figcaption>
              <span>
                {reel.clip ? `${reel.clip[sampleLanguage].place}. ` : ""}{copy.videoCaption}
              </span>
              <span className="hero-clips" role="group" aria-label={copy.videoLabel}>
                {sampleClips.map((clip) => (
                  <button
                    key={clip.file}
                    type="button"
                    aria-pressed={clip === reel.clip}
                    onClick={() => reel.show(clip)}
                  >
                    {clip.weapon}
                  </button>
                ))}
              </span>
            </figcaption>
          </figure>

          <div className={`hero-match grade-${moment.grade}`}>
            <div className="hero-match-head">
              <h2>{copy.sampleTitle}</h2>
              <span>{copy.sampleHint}</span>
            </div>
            <MatchTimeline
              rounds={sampleRounds}
              label={copy.sampleTitle}
              selectedId={moment.id}
              onSelect={setSelected}
              moments={copy.sampleMoments.map((item) => ({
                id: item.id,
                round: item.round,
                grade: item.grade,
                label: `${item.round}, ${copy.sampleRound}: ${item.title}`,
              }))}
            />
            <div className="hero-match-readout" aria-live="polite">
              <span className="hero-match-grade">
                {copy.grades.find((item) => item.grade === moment.grade)?.name}
              </span>
              <strong>{moment.title}</strong>
              <span>{language === "UZ" ? `${moment.round}-${copy.sampleRound}` : `${copy.sampleRound} ${moment.round}`}: {moment.detail}</span>
            </div>
          </div>
        </section>

        <section className="landing-section" id="grades">
          <div className="landing-lead" data-move="">
            <h2>{copy.gradesTitle}</h2>
            <p>{copy.gradesText}</p>
          </div>
          <ul className="grade-list" data-move="">
            {copy.grades.map((item) => (
              <li key={item.grade} className={`grade-${item.grade}`}>
                <GradeMark grade={item.grade} />
                <strong>{item.name}</strong>
                <span>{item.rule}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-section" id="steps">
          <div className="landing-lead" data-move="">
            <h2>{copy.stepsTitle}</h2>
          </div>
          <ol className="step-list" data-move="">
            {copy.steps.map((step) => (
              <li key={step.title}>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="landing-safe">
            {copy.stepsSafe}{" "}
            <a href={codeGuidePaths[language]}>{codeGuideCopy[language].linkText}</a>
          </p>
        </section>

        <section className="landing-section split" id="ai">
          <div>
            <h2>{copy.aiTitle}</h2>
            <p>{copy.aiText}</p>
            <ul className="check-list">
              {copy.aiPoints.map((point) => (
                <li key={point}><Check size={17} aria-hidden="true" />{point}</li>
              ))}
            </ul>
          </div>
          <figure className="caster" data-move="">
            <div className="caster-facts">
              <span>{copy.aiFacts}</span>
              <ul>
                {copy.aiFactsList.map((fact) => <li key={fact}>{fact}</li>)}
              </ul>
            </div>
            <blockquote>
              <strong>{copy.aiSampleTitle}</strong>
              <p>{copy.aiSampleText}</p>
            </blockquote>
            <figcaption>{copy.aiSampleNote}</figcaption>
          </figure>
        </section>

        <section className="landing-section split reverse" id="telegram">
          <div>
            <h2>{copy.botTitle}</h2>
            <p>{copy.botText}</p>
            <ul className="check-list">
              {copy.botPoints.map((point) => (
                <li key={point}><Check size={17} aria-hidden="true" />{point}</li>
              ))}
            </ul>
            <a
              className="landing-button quiet"
              href={telegramBotUrl}
              target="_blank"
              rel="noreferrer"
            >
              <Send size={17} aria-hidden="true" />{copy.botOpen}
            </a>
          </div>
          <ChatScene copy={copy} language={sampleLanguage} />
        </section>

        <section className="landing-section" id="status">
          <div className="landing-lead" data-move="">
            <h2>{copy.statusTitle}</h2>
          </div>
          <ul className="status-list" data-move="">
            {copy.statuses.map((item) => (
              <li key={item.name}>
                <h3>{item.name}</h3>
                <p>{item.text}</p>
                <span className={`status-tag ${item.state}`}>{item.label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-section split" id="price">
          <div>
            <h2>{copy.priceTitle}</h2>
            <p>{copy.priceText}</p>
            <p className="landing-later">{copy.priceLater}</p>
          </div>
          <div className="price" data-move="">
            <h3>{copy.pricePlan}</h3>
            <strong>{copy.priceAmount}</strong>
            <ul className="check-list">
              {copy.pricePoints.map((point) => (
                <li key={point}><Check size={17} aria-hidden="true" />{point}</li>
              ))}
            </ul>
            <a className="landing-button" href="#dashboard">
              {start}<ArrowRight size={18} aria-hidden="true" />
            </a>
          </div>
        </section>

        <section className="landing-section split" id="faq">
          <h2>{copy.faqTitle}</h2>
          <div className="faq">
            {copy.faq.map((item) => (
              <details key={item.question}>
                <summary>{item.question}</summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="landing-final" data-move="">
          <img src="/nishoncha.svg" alt="" width={216} height={204} loading="lazy" />
          <h2>{copy.finalTitle}</h2>
          <a className="landing-button" href="#dashboard">
            {signedIn ? copy.openSignedIn : copy.finalCta}<ArrowRight size={18} aria-hidden="true" />
          </a>
        </section>
      </main>

      <footer className="landing-footer">
        <span>© 2026 Nishon</span>
        <p>{copy.footerNote}</p>
        <a href={codeGuidePaths[language]}>{codeGuideCopy[language].linkText}</a>
        <a href={demoGuidePaths[language]}>{demoGuideCopy[language].linkText}</a>
        <a href={privacyPaths[language]}>{privacyCopy[language].title}</a>
        <a href={telegramBotUrl} target="_blank" rel="noreferrer">{copy.botOpen}</a>
      </footer>
    </div>
  );
}

export default LandingPage;
