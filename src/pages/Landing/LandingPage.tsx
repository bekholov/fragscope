import {
  Activity,
  BarChart3,
  ChevronRight,
  Crosshair,
  LineChart,
  Map,
  ShieldCheck,
  Target,
  Trophy,
} from "lucide-react";
import "./Landing.css";

const features = [
  {
    icon: Trophy,
    title: "FACEIT ELO",
    text: "Track your competitive rating and level progression.",
  },
  {
    icon: Crosshair,
    title: "K/D & Headshots",
    text: "Understand every duel with precise combat performance metrics.",
  },
  {
    icon: Target,
    title: "Win Rate",
    text: "Measure consistency across matches, maps and recent form.",
  },
  {
    icon: BarChart3,
    title: "Match History",
    text: "Review recent results and performance details in one place.",
  },
  {
    icon: Map,
    title: "Map Statistics",
    text: "Discover your strongest maps and identify areas to improve.",
  },
  {
    icon: Activity,
    title: "Player Performance",
    text: "Turn raw CS2 data into clear, actionable insights.",
  },
];

const steps = [
  {
    number: "01",
    title: "Connect",
    text: "Connect your FACEIT profile and prepare your competitive identity.",
  },
  {
    number: "02",
    title: "Analyze",
    text: "FRAGSCOPE organizes match, map and performance data.",
  },
  {
    number: "03",
    title: "Improve",
    text: "Focus your next session with a clear view of your game.",
  },
];

function LandingPage() {
  return (
    <div className="landing-page">
      <nav className="landing-nav" aria-label="Primary navigation">
        <a className="landing-brand" href="#top" aria-label="FRAGSCOPE home">
          <span className="landing-brand-mark">F</span>
          <span>FRAG<span>SCOPE</span></span>
        </a>
        <div className="landing-nav-links">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
          <a href="#faceit">FACEIT</a>
        </div>
        <a className="landing-nav-cta" href="#dashboard">
          Open dashboard <ChevronRight size={15} />
        </a>
      </nav>

      <main id="top">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <div className="landing-eyebrow">
              <span />
              CS2 PERFORMANCE INTELLIGENCE
            </div>
            <h1>
              KNOW YOUR
              <strong>GAME.</strong>
            </h1>
            <p>
              Turn competitive match data into a clear picture of your
              performance. Built for CS2 players who want to improve with
              precision.
            </p>
            <div className="landing-hero-actions">
              <a className="landing-primary-button" href="#dashboard">
                View dashboard <ChevronRight size={18} />
              </a>
              <a className="landing-secondary-button" href="#features">
                Explore features
              </a>
            </div>
            <div className="landing-status">
              <span className="landing-status-dot" />
              FACEIT-FIRST ANALYTICS
            </div>
          </div>

          <div className="landing-hero-visual" aria-label="FRAGSCOPE dashboard preview">
            <div className="landing-preview-glow" />
            <div className="landing-preview-window">
              <div className="landing-preview-topbar">
                <div className="landing-preview-logo">
                  <span>F</span>
                  <strong>FRAGSCOPE</strong>
                </div>
                <span className="landing-demo-badge">DEMO DATA</span>
              </div>
              <div className="landing-preview-body">
                <aside className="landing-preview-sidebar">
                  <span className="active">⌂</span>
                  <span>▶</span>
                  <span>♛</span>
                  <span>◉</span>
                </aside>
                <div className="landing-preview-content">
                  <div className="landing-preview-heading">
                    <div>
                      <small>PLAYER OVERVIEW</small>
                      <strong>Welcome, Player</strong>
                    </div>
                    <span>PRO</span>
                  </div>
                  <div className="landing-preview-stats">
                    <div>
                      <small>FACEIT ELO</small>
                      <strong>1,850</strong>
                      <span>↗ 125</span>
                    </div>
                    <div>
                      <small>WIN RATE</small>
                      <strong>56.4%</strong>
                      <span>↗ 4.2%</span>
                    </div>
                    <div>
                      <small>K/D</small>
                      <strong>1.24</strong>
                      <span>↗ 0.08</span>
                    </div>
                  </div>
                  <div className="landing-preview-chart">
                    <div className="landing-preview-chart-title">
                      <div>
                        <small>PERFORMANCE</small>
                        <strong>Recent form</strong>
                      </div>
                      <LineChart size={18} />
                    </div>
                    <div className="landing-preview-bars">
                      {[42, 70, 52, 84, 64, 92, 74, 88].map((height, index) => (
                        <span key={index} style={{ height: `${height}%` }} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-proof" aria-label="Platform highlights">
          <div>
            <strong>FACEIT-FIRST</strong>
            <span>Competitive data</span>
          </div>
          <div>
            <strong>6</strong>
            <span>Core metrics</span>
          </div>
          <div>
            <strong>UZ / RU / EN</strong>
            <span>Localized experience</span>
          </div>
          <div>
            <ShieldCheck size={23} />
            <span>Secure account linking</span>
          </div>
        </section>

        <section className="landing-section" id="features">
          <div className="landing-section-heading">
            <div>
              <div className="landing-eyebrow"><span /> PLATFORM FEATURES</div>
              <h2>Every metric.<br />One clear picture.</h2>
            </div>
            <p>
              From rating to map performance, FRAGSCOPE organizes the numbers
              that matter.
            </p>
          </div>
          <div className="landing-feature-grid">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <article className="landing-feature-card" key={feature.title}>
                  <div className="landing-feature-icon"><Icon size={21} /></div>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                  <span className="landing-feature-arrow">↗</span>
                </article>
              );
            })}
          </div>
        </section>

        <section className="landing-section landing-how" id="how-it-works">
          <div className="landing-section-heading landing-how-heading">
            <div>
              <div className="landing-eyebrow"><span /> HOW IT WORKS</div>
              <h2>From match data<br />to better decisions.</h2>
            </div>
          </div>
          <div className="landing-steps">
            {steps.map((step) => (
              <article key={step.number}>
                <span>{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="landing-section landing-faceit" id="faceit">
          <div className="landing-faceit-panel">
            <div className="landing-faceit-copy">
              <div className="landing-eyebrow"><span /> FACEIT INTEGRATION</div>
              <h2>Competitive context,<br />without the noise.</h2>
              <p>
                Link your FACEIT identity and bring your competitive
                performance into one focused dashboard.
              </p>
              <ul>
                <li><ShieldCheck size={16} /> Server-side account verification flow</li>
                <li><ShieldCheck size={16} /> CS2 match and profile data</li>
                <li><ShieldCheck size={16} /> Clear source and data availability labels</li>
              </ul>
            </div>
            <div className="landing-faceit-radar">
              <div className="landing-radar-ring landing-radar-ring-one" />
              <div className="landing-radar-ring landing-radar-ring-two" />
              <div className="landing-radar-core">F</div>
              <span className="landing-radar-point landing-radar-point-one" />
              <span className="landing-radar-point landing-radar-point-two" />
              <span className="landing-radar-point landing-radar-point-three" />
            </div>
          </div>
        </section>

        <section className="landing-section landing-preview-section" id="dashboard-preview">
          <div className="landing-section-heading">
            <div>
              <div className="landing-eyebrow"><span /> DASHBOARD PREVIEW</div>
              <h2>Your performance.<br />One command center.</h2>
            </div>
            <a className="landing-secondary-button" href="#dashboard">
              Open dashboard
            </a>
          </div>
          <div className="landing-dashboard-preview">
            <div className="landing-dashboard-preview-header">
              <span>FRAGSCOPE</span>
              <span className="landing-demo-badge">DEMO DATA</span>
            </div>
            <div className="landing-dashboard-preview-grid">
              <div><small>FACEIT ELO</small><strong>1,850</strong></div>
              <div><small>WIN RATE</small><strong>56.4%</strong></div>
              <div><small>AVERAGE K/D</small><strong>1.24</strong></div>
              <div><small>MATCHES</small><strong>128</strong></div>
            </div>
          </div>
        </section>

        <section className="landing-cta">
          <div className="landing-cta-glow" />
          <div className="landing-eyebrow"><span /> READY WHEN YOU ARE</div>
          <h2>KNOW YOUR GAME.<br /><strong>OWN YOUR NEXT MATCH.</strong></h2>
          <a className="landing-primary-button" href="#dashboard">
            Open FRAGSCOPE <ChevronRight size={18} />
          </a>
        </section>
      </main>

      <footer className="landing-footer">
        <a className="landing-brand" href="#top" aria-label="FRAGSCOPE home">
          <span className="landing-brand-mark">F</span>
          <span>FRAG<span>SCOPE</span></span>
        </a>
        <p>Built for competitors.</p>
        <div className="landing-footer-links">
          <a href="https://github.com/" target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a href="mailto:contact@fragscope.com">Contact</a>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
