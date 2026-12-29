// The welcome page for people who have not started yet.

import { syncEnabled } from "../sync.js";
import { esc, fit, ic, LOGO, orgTile, tag, themePicker } from "../ui.js";
import { CTX, DATA, fmt, hasProfile, inDays, nextMilestone, scores } from "../data.js";

export function viewLanding() {
  const next = nextMilestone();
  const total = DATA.orgs.reduce((a, o) => a + o._n, 0);
  const cta = hasProfile() ? ["/home", "Open my workspace"] : ["/profile", "Set up my workspace"];
  const feats = [
    [
      "discover",
      "Find where you fit",
      `Every org is scored on your skills, your interests, how reliably it returns to GSoC and how many projects it takes. Each score comes with its reasons.`,
    ],
    [
      "tracker",
      "Follow a dated plan",
      "Track an org and get seven steps with dates, worked backward from the proposal deadline. Tick them off and the tracker moves the org forward.",
    ],
    [
      "people",
      "Reach mentors the right way",
      "See who mentored recent projects, keep a log of who you contacted and when, and start from message templates that respect mentors' time.",
    ],
    [
      "github",
      "Watch the repos live",
      "Good first issues and recently active repositories for the orgs you track, read straight from GitHub.",
    ],
  ];
  return `<div class="lp">
    <header class="lp-nav">
      <a class="sb-ws" href="/welcome" style="padding:0">${LOGO}OrgScout</a>
      <nav aria-label="Main"><a href="/discover">Organizations</a><a href="/calendar">Timeline</a><a href="/outreach">Outreach guide</a></nav>
      <span class="spacer"></span>
      ${themePicker()}
      <a class="btn lp-star" aria-label="Star on GitHub" href="https://github.com/AmrendraTheCoder/orgscout" target="_blank" rel="noopener">${ic("star")}<span>Star on GitHub</span><span class="lp-count" data-stars hidden><b></b></span></a>
      <a class="btn btn-primary" href="${cta[0]}">${cta[1]}</a>
    </header>
    <section class="lp-hero">
      <span class="tag tag-blue eyebrow">GSoC ${DATA.targetYear}${next ? ` · ${esc(next.label.toLowerCase())} ${inDays(next.days)}` : ""}</span>
      <h1>Find your GSoC org. Then follow a plan to get in.</h1>
      <p>OrgScout ranks ${scores.length} organizations against your skills using ${total.toLocaleString("en-US")} past projects, then gives you a tracker, a calendar and an outreach log to act on it.</p>
      <div class="lp-cta"><a class="btn btn-primary btn-lg" href="${cta[0]}">${cta[1]}</a><a class="btn btn-lg" href="/discover">Browse organizations</a></div>
      <p class="lp-visitors" data-visitors hidden><b></b> visitors so far</p>
    </section>
    <div class="lp-window">
      <div class="chrome"><span>Discover · ${hasProfile() ? "ranked for you" : "ranked by history and size until you add skills"}</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Organization</th><th>Fit</th><th class="hide-sm">Tech</th><th class="hide-sm">In GSoC</th></tr></thead>
      <tbody>${scores
        .slice(0, 6)
        .map(
          (s) => `<tr class="click" tabindex="0" data-act="open" data-slug="${esc(s.org.slug)}">
        <td><div class="org-cell">${orgTile(s.org.name)}<div><div class="t-main">${esc(s.org.name)}</div><div class="t-sub truncate" style="max-width:420px">${esc(s.org.tagline)}</div></div></div></td>
        <td>${fit(s.total)}</td><td class="hide-sm"><div class="tags">${s.org.rawTech
          .slice(0, 3)
          .map((t) => tag(t))
          .join("")}</div></td>
        <td class="hide-sm muted num">${s.org._past.length} of ${CTX.history.length} years</td></tr>`,
        )
        .join("")}</tbody></table></div>
    </div>
    <section class="lp-feats">${feats.map(([i, h, p]) => `<div class="lp-feat"><div class="ic">${ic(i)}</div><div><h3>${h}</h3><p>${p}</p></div></div>`).join("")}</section>
    <section class="lp-more">
      <div><h2>Find organizations by technology</h2><p>${[
        ["python", "Python"],
        ["javascript", "JavaScript"],
        ["c-plus-plus", "C++"],
        ["java", "Java"],
        ["go", "Go"],
        ["rust", "Rust"],
        ["typescript", "TypeScript"],
        ["machine-learning", "machine learning and AI"],
        ["web-development", "web development"],
        ["security", "security"],
      ]
        .map(([u, t]) => `<a href="/gsoc/${u}">${t}</a>`)
        .join(", ")} and <a href="/gsoc">more</a>.</p></div>
      <div><h2>New to open source?</h2><p>Start with <a href="/gsoc-organizations-for-beginners">steady GSoC organizations for beginners</a>, read <a href="/how-gsoc-works">how GSoC selection works</a>, and check <a href="/gsoc-timeline">every GSoC ${DATA.targetYear} date</a>. You can submit two proposals, and contributing before you apply matters most.</p></div>
      <div><h2>Based on real data</h2><p>Rankings use ${total.toLocaleString("en-US")} completed projects. See the <a href="/gsoc-statistics">GSoC statistics</a>: projects per year, the most used languages, and how many organizations return. <a href="/about">About OrgScout</a> explains the method and what happens to your data.</p></div>
    </section>
    <footer class="lp-foot"><span>OrgScout is an independent tool, not affiliated with Google. Your data stays in your browser${syncEnabled ? " unless you sign in to sync it" : ""}.</span>
      <span><a class="link" href="/orgs">All organizations</a> · <a class="link" href="/gsoc-statistics">Statistics</a> · <a class="link" href="/about">About and privacy</a></span>
      <span>Data from summerofcode.withgoogle.com, updated ${fmt(new Date(DATA.generatedAt * 1000), { day: "numeric", month: "short", year: "numeric" })}</span></footer>
  </div>`;
}
