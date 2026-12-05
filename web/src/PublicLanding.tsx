import { StatusPill } from "./workspace-components";
import "./public-landing.css";

const features = [
  ["Programming studio", "Build the day in sections, then publish the version athletes will see."],
  ["Workout prescriptions", "Keep RX, Scaled, and RX+ targets together on the same workout."],
  ["Result logging", "Log time, load, or rounds and reps against the exact published workout."],
  ["History and personal bests", "Review past scores and personal bests with their workout, prescription, and date."],
] as const;

export function PublicHeader() {
  return <header className="public-header">
    <a className="wordmark" href="#top" aria-label="Ctosfit home"><span className="brand-mark" aria-hidden="true">C</span>ctosfit</a>
    <nav aria-label="Main navigation">
      <a href="#preview">Product</a>
      <a href="#pilot">Pilot</a>
      <a className="public-action public-action-primary" href="/sign-in">Sign in</a>
    </nav>
  </header>;
}

export default function PublicLanding() {
  return <div className="public-page">
    <section className="public-hero" aria-labelledby="public-title">
      <div>
        <p className="public-kicker">For CrossFit boxes</p>
        <h1 id="public-title">Coaches program.<br /><span>Athletes log.</span></h1>
        <p>Publish the workout on the board. Give athletes the exact session, the prescription they need, and a place to log their score.</p>
        <div className="public-actions">
          <a className="public-action public-action-primary" href="/sign-in">Sign in</a>
          <a className="public-action public-action-outline" href="#preview">See the product</a>
        </div>
      </div>
      <section className="public-preview" id="preview" aria-label="Sample workout previews">
        <article className="public-studio" aria-labelledby="studio-preview-label studio-preview-title">
          <header><p className="public-kicker" id="studio-preview-label">Coach studio · Sample</p><StatusPill tone="live">Published v3</StatusPill></header>
          <h2 id="studio-preview-title">White line</h2>
          <p>Front squat, then five rounds for time.</p>
          <table>
            <caption>Workout prescriptions</caption>
            <thead><tr><th scope="col">Movement</th><th scope="col">RX</th><th scope="col">Scaled</th></tr></thead>
            <tbody>
              <tr><th scope="row">Front squat</th><td>5 × 3 at 80%</td><td>5 × 3 at 65%</td></tr>
              <tr><th scope="row">Run</th><td>400 m</td><td>300 m</td></tr>
              <tr><th scope="row">Overhead squat</th><td>15 reps</td><td>12 reps</td></tr>
            </tbody>
          </table>
          <a href="/coach">Open coach studio <span aria-hidden="true">→</span></a>
        </article>
        <article className="public-phone" aria-labelledby="phone-preview-label phone-preview-title">
          <header><p className="public-kicker" id="phone-preview-label">Athlete phone · Sample</p></header>
          <p className="public-phone-format">For time · 5 rounds</p>
          <h3 id="phone-preview-title">White line</h3>
          <dl><div><dt>Front squat</dt><dd>5 × 3</dd></div><div><dt>Run</dt><dd>400 m</dd></div><div><dt>Overhead squat</dt><dd>15 reps</dd></div></dl>
          <a href="/athlete">Open athlete today <span aria-hidden="true">→</span></a>
        </article>
      </section>
    </section>
    <section className="public-features" id="how-it-works" aria-labelledby="features-title">
      <h2 id="features-title">From the board to the personal best</h2>
      <div>{features.map(([heading, copy]) => <article key={heading}><h3>{heading}</h3><p>{copy}</p></article>)}</div>
    </section>
    <section className="public-pilot" id="pilot" aria-labelledby="pilot-title">
      <div id="for-boxes">
        <p className="public-kicker">Early access</p>
        <h2 id="pilot-title">A pilot for CrossFit boxes</h2>
        <p>Try the programming and athlete flows with sample data. Your box owner or coach can invite you to a live workspace.</p>
      </div>
      <a className="public-action public-action-primary" href="#demo">Explore the pilot demo</a>
    </section>
  </div>;
}

export function PublicFooter() {
  return <footer className="public-footer">
    <a className="wordmark" href="#top" aria-label="Ctosfit home"><span className="brand-mark" aria-hidden="true">C</span>ctosfit</a>
    <nav aria-label="Footer"><a href="/sign-in">Sign in</a><a href="/coach">Coach studio</a><a href="/athlete">Athlete today</a></nav>
    <small>© 2026 Ctosfit</small>
  </footer>;
}
