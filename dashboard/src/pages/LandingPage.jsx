import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { format, subDays } from "date-fns";
import { useAuth } from "../App.jsx";
import ActivityHeatmap from "../components/charts/ActivityHeatmap.jsx";
import { BentoCard, Logo, ThemeToggle, C, usePageTitle } from "../components/UI.jsx";

const EXTENSION_ZIP = "/leetflow-extension.zip";

const FEATURES = [
  { icon: "bolt", title: "Tracks itself", text: "Active time, submissions and verdicts are captured while you solve. No buttons to press, nothing to fill in." },
  { icon: "code", title: "Counts real work", text: "A problem only counts once you write code or submit — not when you just read it." },
  { icon: "calendar_month", title: "Streaks & heatmap", text: "A year of practice at a glance, your current streak, and your daily goal." },
  { icon: "insights", title: "Deep analytics", text: "Topic strengths, peak hours, first-try rate, solve times by difficulty and a retry list." },
  { icon: "military_tech", title: "Leaderboard & profiles", text: "Compare with friends, then click anyone to see their profile and progress." },
  { icon: "lock", title: "Private by design", text: "Your code never leaves LeetCode. Your problem history is visible only to you." },
];

const FAQ = [
  { q: "What exactly is tracked?", a: "For each problem you attempt: its name, difficulty and topics, your active time, how many times you submitted, and whether it was accepted. Your code is never read or uploaded." },
  { q: "When does a problem count?", a: "Once you type about one line of code in LeetCode's editor, or submit. Opening a problem to read it doesn't count, however long it's open." },
  { q: "Which browsers are supported?", a: "Google Chrome, and Chromium-based browsers that can load unpacked extensions (Edge, Brave, Opera)." },
  { q: "Why do I need Developer mode?", a: "LeetFlow isn't on the Chrome Web Store yet, so it's installed from the downloaded folder. Developer mode is just the switch that allows that." },
  { q: "Who can see my data?", a: "Your problem history is private. Other signed-in users see your display name, leaderboard stats and your public profile — which you control in Profile settings." },
  { q: "Is it free?", a: "Yes." },
];

// A stable, made-up year of activity for the preview heatmap
function sampleActivity() {
  const counts = {};
  let seed = 7;
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (let i = 0; i < 365; i++) {
    const r = rand();
    const busy = i < 120 ? 0.75 : 0.45; // more active recently
    if (r < busy) counts[format(subDays(new Date(), i), "yyyy-MM-dd")] = 1 + Math.floor(rand() * 4);
  }
  return counts;
}

function CopyText({ text }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (_) {}
  }
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "2px 4px 2px 10px", borderRadius: 6, background: C.container, border: `1px solid ${C.border}`, fontFamily: "monospace", fontSize: 13, color: C.heading }}>
      {text}
      <button onClick={copy} title="Copy" aria-label={`Copy ${text}`}
        style={{ display: "flex", alignItems: "center", gap: 4, border: "none", borderRadius: 4, padding: "2px 6px", cursor: "pointer", background: "transparent", color: copied ? C.easy : C.muted, fontSize: 11, fontFamily: "Inter, sans-serif" }}>
        <span className="material-symbols-outlined" style={{ fontSize: 15 }}>{copied ? "check" : "content_copy"}</span>
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}

function PrimaryButton({ to, href, download, children, icon }) {
  const style = {
    display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 20px", borderRadius: 10,
    background: C.blue, color: "#fff", fontSize: 15, fontWeight: 700, textDecoration: "none",
    boxShadow: "0 0 24px rgba(0,112,255,0.35)",
  };
  const content = <>{icon && <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{icon}</span>}{children}</>;
  return to ? <Link to={to} style={style}>{content}</Link> : <a href={href} download={download} style={style}>{content}</a>;
}

function SecondaryButton({ to, href, download, children, icon }) {
  const style = {
    display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 20px", borderRadius: 10,
    background: C.card, color: C.heading, fontSize: 15, fontWeight: 700, textDecoration: "none",
    border: `1px solid ${C.border}`, boxShadow: "var(--card-shadow)",
  };
  const content = <>{icon && <span className="material-symbols-outlined" style={{ fontSize: 20 }}>{icon}</span>}{children}</>;
  return to ? <Link to={to} style={style}>{content}</Link> : <a href={href} download={download} style={style}>{content}</a>;
}

function SectionHeading({ eyebrow, title, children }) {
  return (
    <div style={{ textAlign: "center", maxWidth: 640, margin: "0 auto 40px" }}>
      <p style={{ fontSize: 12, fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em", color: C.blue, marginBottom: 10 }}>{eyebrow}</p>
      <h2 style={{ fontSize: 34, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading, lineHeight: 1.15 }}>{title}</h2>
      {children && <p style={{ fontSize: 16, color: C.muted, marginTop: 12, lineHeight: 1.6 }}>{children}</p>}
    </div>
  );
}

function SetupStep({ n, title, children, action }) {
  return (
    <BentoCard style={{ padding: 24, display: "flex", gap: 20, alignItems: "flex-start" }}>
      <div style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,112,255,0.12)", border: "1px solid rgba(0,112,255,0.3)", color: C.blue, fontWeight: 900, fontSize: 17 }}>
        {n}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3 style={{ fontSize: 17, fontWeight: 800, color: C.heading, marginBottom: 8 }}>{title}</h3>
        <div style={{ fontSize: 14, color: C.muted, lineHeight: 1.7 }}>{children}</div>
        {action && <div style={{ marginTop: 14 }}>{action}</div>}
      </div>
    </BentoCard>
  );
}

function PreviewTile({ icon, label, value, accent }) {
  return (
    <BentoCard style={{ padding: 16, flex: 1, minWidth: 120 }}>
      <span className="material-symbols-outlined" style={{ color: accent, fontSize: 20 }}>{icon}</span>
      <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: C.muted, marginTop: 8 }}>{label}</p>
      <p style={{ fontSize: 26, fontWeight: 900, color: C.heading, letterSpacing: "-0.03em" }}>{value}</p>
    </BentoCard>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const location = useLocation();
  usePageTitle(location.pathname === "/guide" ? "Setup guide" : null);
  const preview = useMemo(sampleActivity, []);

  // Jump to #setup / #faq when linked directly
  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(location.hash.slice(1));
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }, [location.hash]);

  const navLink = { color: C.muted, textDecoration: "none", fontSize: 14, fontWeight: 600 };
  const section = { maxWidth: 1120, margin: "0 auto", padding: "80px 24px 0" };

  return (
    <div style={{ minHeight: "100vh", background: C.surface, overflowX: "hidden" }}>
      {/* Header */}
      <header style={{ position: "sticky", top: 0, zIndex: 10, background: "var(--sidebar)", backdropFilter: "blur(12px)", borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: 1120, margin: "0 auto", padding: "14px 24px", display: "flex", alignItems: "center", gap: 24 }}>
          <Link to="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}>
            <Logo size={30} />
            <span style={{ fontSize: 19, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading }}>LeetFlow</span>
          </Link>
          <nav style={{ display: "flex", gap: 20, flex: 1, flexWrap: "wrap" }}>
            <a href="#features" style={navLink}>Features</a>
            <a href="#how" style={navLink}>How it works</a>
            <a href="#setup" style={navLink}>Setup</a>
            <a href="#faq" style={navLink}>FAQ</a>
          </nav>
          <ThemeToggle />
          {user ? (
            <Link to="/dashboard" style={{ ...navLink, color: "#fff", background: C.blue, padding: "8px 14px", borderRadius: 8 }}>Open dashboard</Link>
          ) : (
            <>
              <Link to="/login" style={navLink}>Sign in</Link>
              <Link to="/login?mode=signup" style={{ ...navLink, color: "#fff", background: C.blue, padding: "8px 14px", borderRadius: 8 }}>Get started</Link>
            </>
          )}
        </div>
      </header>

      {/* Hero */}
      <section style={{ ...section, paddingTop: 72, display: "flex", gap: 48, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 420px", minWidth: 0 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 12px", borderRadius: 9999, background: "rgba(0,112,255,0.1)", border: "1px solid rgba(0,112,255,0.25)", color: C.blue, fontSize: 12, fontWeight: 700 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>extension</span>
            Free Chrome extension + web dashboard
          </span>
          <h1 style={{ fontSize: 52, fontWeight: 900, letterSpacing: "-0.04em", color: C.heading, lineHeight: 1.05, marginTop: 20 }}>
            Your LeetCode practice,<br /><span style={{ color: C.blue }}>measured automatically.</span>
          </h1>
          <p style={{ fontSize: 18, color: C.muted, lineHeight: 1.6, marginTop: 20, maxWidth: 540 }}>
            Solve problems on LeetCode exactly as you do today. LeetFlow quietly tracks your time, attempts and results —
            and turns them into analytics that show you what to work on next.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 32, flexWrap: "wrap" }}>
            {user
              ? <PrimaryButton to="/dashboard" icon="dashboard">Open your dashboard</PrimaryButton>
              : <PrimaryButton to="/login?mode=signup" icon="rocket_launch">Get started — it's free</PrimaryButton>}
            <SecondaryButton href={EXTENSION_ZIP} download="leetflow-extension.zip" icon="download">Download extension</SecondaryButton>
          </div>
          {!user && (
            <p style={{ fontSize: 13, color: C.subtle, marginTop: 16 }}>
              Already have an account? <Link to="/login" style={{ color: C.blue, textDecoration: "none", fontWeight: 600 }}>Sign in</Link>
            </p>
          )}
        </div>

        {/* Dashboard preview */}
        <div style={{ flex: "1 1 460px", minWidth: 0, position: "relative" }}>
          <div style={{ position: "absolute", inset: "-10% -5%", background: "radial-gradient(closest-side, rgba(0,112,255,0.18), transparent)", filter: "blur(20px)", pointerEvents: "none" }} />
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 12 }} aria-hidden="true">
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <PreviewTile icon="check_circle" label="Solved" value="128" accent={C.blue} />
              <PreviewTile icon="local_fire_department" label="Streak" value="12 days" accent={C.peach} />
              <PreviewTile icon="target" label="First try" value="64%" accent={C.easy} />
            </div>
            <div style={{ pointerEvents: "none" }}>
              <ActivityHeatmap countsByDate={preview} maxWeeks={34} />
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" style={section}>
        <SectionHeading eyebrow="Features" title="Everything you need to practise smarter">
          Built for people who grind LeetCode and want to know if it's working.
        </SectionHeading>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          {FEATURES.map((f) => (
            <BentoCard key={f.title} style={{ padding: 24 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,112,255,0.1)", color: C.blue, marginBottom: 16 }}>
                <span className="material-symbols-outlined">{f.icon}</span>
              </div>
              <h3 style={{ fontSize: 17, fontWeight: 800, color: C.heading, marginBottom: 6 }}>{f.title}</h3>
              <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>{f.text}</p>
            </BentoCard>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" style={section}>
        <SectionHeading eyebrow="How it works" title="Three parts, zero effort" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
          {[
            { icon: "extension", title: "1. The extension", text: "Runs on leetcode.com while you solve. It measures active time, counts submissions and notices accepted verdicts." },
            { icon: "cloud_sync", title: "2. Your account", text: "Records sync to your private LeetFlow account — instantly when you get Accepted, otherwise every few minutes." },
            { icon: "monitoring", title: "3. The dashboard", text: "This site turns the records into streaks, charts, insights, a leaderboard and your public profile." },
          ].map((s) => (
            <BentoCard key={s.title} style={{ padding: 24, textAlign: "center" }}>
              <span className="material-symbols-outlined" style={{ fontSize: 36, color: C.blue }}>{s.icon}</span>
              <h3 style={{ fontSize: 17, fontWeight: 800, color: C.heading, margin: "12px 0 6px" }}>{s.title}</h3>
              <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.6 }}>{s.text}</p>
            </BentoCard>
          ))}
        </div>
      </section>

      {/* Setup guide */}
      <section id="setup" style={{ ...section, scrollMarginTop: 80 }}>
        <SectionHeading eyebrow="Setup guide" title="Up and running in 5 minutes">
          You only do this once. You'll need Google Chrome (or Edge, Brave or Opera) on a computer.
        </SectionHeading>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820, margin: "0 auto" }}>
          <SetupStep n={1} title="Download the extension"
            action={<PrimaryButton href={EXTENSION_ZIP} download="leetflow-extension.zip" icon="download">Download leetflow-extension.zip</PrimaryButton>}>
            You'll get a small zip file with the LeetFlow extension.
          </SetupStep>
          <SetupStep n={2} title="Unzip it">
            Right-click the downloaded file and choose <strong>Extract All…</strong> (on a Mac, double-click it). Keep the
            extracted folder somewhere permanent, like your Documents — Chrome loads the extension from it.
          </SetupStep>
          <SetupStep n={3} title="Add it to Chrome">
            <ol style={{ paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
              <li>Open a new tab and go to <CopyText text="chrome://extensions" /> (paste it into the address bar).</li>
              <li>Turn on <strong>Developer mode</strong> with the switch in the top-right corner.</li>
              <li>Click <strong>Load unpacked</strong> and select the extracted folder (the one that contains <code>manifest.json</code>).</li>
              <li>Optional: click the puzzle-piece icon in Chrome's toolbar and pin <strong>LeetFlow</strong>.</li>
            </ol>
          </SetupStep>
          <SetupStep n={4} title="Create your account and sign in here"
            action={!user && <SecondaryButton to="/login?mode=signup" icon="person_add">Create an account</SecondaryButton>}>
            Sign up on this site with Google or email. The extension picks up your sign-in automatically — stay signed in here
            and it keeps syncing. To check, click the LeetFlow icon → ⚙ Settings: your account's email should be shown.
          </SetupStep>
          <SetupStep n={5} title="Solve on LeetCode"
            action={<SecondaryButton href="https://leetcode.com/problemset/" icon="open_in_new">Go to LeetCode</SecondaryButton>}>
            Open any problem and start coding. The popup shows a live timer; once you write code or submit, the problem counts.
            Accepted solutions appear in your dashboard straight away.
          </SetupStep>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "14px 18px", borderRadius: 10, background: "var(--info-bg)", border: "1px solid var(--info-border)", color: "var(--info-text)", fontSize: 13, lineHeight: 1.6 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>update</span>
            <span><strong>Updating later:</strong> download the zip again, replace the files in your extension folder with the new ones, then click the ↻ reload icon on the LeetFlow card in <code>chrome://extensions</code> and refresh your LeetCode tabs.</span>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" style={{ ...section, scrollMarginTop: 80 }}>
        <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 820, margin: "0 auto" }}>
          {FAQ.map((item) => (
            <details key={item.q} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "14px 18px", boxShadow: "var(--card-shadow)" }}>
              <summary style={{ cursor: "pointer", fontSize: 15, fontWeight: 700, color: C.heading }}>{item.q}</summary>
              <p style={{ fontSize: 14, color: C.muted, lineHeight: 1.7, marginTop: 10 }}>{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Call to action */}
      <section style={{ ...section, paddingBottom: 80 }}>
        <BentoCard style={{ padding: "40px 32px", textAlign: "center", background: "linear-gradient(135deg, rgba(0,112,255,0.14), rgba(107,124,255,0.08))" }}>
          <h2 style={{ fontSize: 30, fontWeight: 900, letterSpacing: "-0.03em", color: C.heading }}>Ready to see your progress?</h2>
          <p style={{ fontSize: 16, color: C.muted, marginTop: 8 }}>It takes about five minutes to set up.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 24, flexWrap: "wrap" }}>
            {user
              ? <PrimaryButton to="/dashboard" icon="dashboard">Open your dashboard</PrimaryButton>
              : <PrimaryButton to="/login?mode=signup" icon="rocket_launch">Create your free account</PrimaryButton>}
            <SecondaryButton href="#setup" icon="menu_book">Read the setup guide</SecondaryButton>
          </div>
        </BentoCard>
      </section>

      <footer style={{ borderTop: `1px solid ${C.border}`, padding: "24px", textAlign: "center", fontSize: 13, color: C.subtle }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Logo size={18} /> LeetFlow — performance analytics for LeetCode. Not affiliated with LeetCode.
        </div>
      </footer>
    </div>
  );
}
