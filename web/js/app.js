import { prepare, rank, normalize, matchesTag, profileFromJSON, emptyProfile, WEIGHTS } from "./scoring.js";
import { mountRadar } from "./radar.js";

// ------------------------------------------------------------ helpers
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "");
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("orgscout." + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("orgscout." + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const fmtDate = (d, o = { day: "2-digit", month: "short", year: "numeric" }) => d.toLocaleDateString("en-GB", o);
const num = (n) => n.toLocaleString("en-US");
const pad2 = (n) => String(n).padStart(2, "0");

const I = {
  logo: '<svg viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="13" stroke="currentColor" stroke-opacity=".3" stroke-width="1.5"/><circle cx="16" cy="16" r="7.5" stroke="#d4ff3a" stroke-width="1.5"/><path d="M16 16 27 7" stroke="#d4ff3a" stroke-width="1.5" stroke-linecap="round"/><circle cx="16" cy="16" r="2.5" fill="#d4ff3a"/></svg>',
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7.5" height="9" rx="2"/><rect x="13.5" y="3" width="7.5" height="5" rx="2"/><rect x="13.5" y="11" width="7.5" height="10" rx="2"/><rect x="3" y="15" width="7.5" height="6" rx="2"/></svg>',
  orgs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>',
  time: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.2 7.5-5.2s6.3 1.6 7.5 5.2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
  x: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="m2 2 8 8M10 2l-8 8"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 16 16 8M9 8h7v7"/></svg>',
};

// ------------------------------------------------------------ state
let DATA, CTX, scores = [], bySlug = new Map(), stopRadar = null;
let profile = store.get("profile", null);
let draft = null;
const stars = new Set(store.get("stars", []));
const notes = store.get("notes", {});
const ui = { q: "", cat: "", sort: "fit", minYears: 0, limit: 40, full: false };
const hasProfile = () => !!profile && (Object.keys(profile.skills).length || profile.interests.length);

function recompute() {
  scores = rank(CTX, profile || emptyProfile());
  bySlug = new Map(scores.map((s, i) => [s.org.slug, { ...s, rank: i + 1 }]));
}

const milestones = (full = false) =>
  DATA.milestones.filter((m) => full || !/\((small|medium|large) project\)/.test(m.label))
    .map((m) => {
      const d = new Date(m.at);
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const d0 = new Date(d); d0.setHours(0, 0, 0, 0);
      return { label: m.label, date: d, days: Math.round((d0 - t) / 864e5) };
    });
const nextMilestone = () => milestones().find((m) => m.days >= 0);
const when = (days) => (days < 0 ? "done" : days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);
const findMs = (re) => milestones().find((m) => re.test(m.label));

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200);
}

// ------------------------------------------------------------ fragments
const starBtn = (slug) =>
  `<button class="star ${stars.has(slug) ? "on" : ""}" data-act="star" data-slug="${esc(slug)}" aria-label="${stars.has(slug) ? "Remove from" : "Add to"} shortlist" aria-pressed="${stars.has(slug)}">${I.star}</button>`;

const bars4 = (p) =>
  `<span class="bars4" title="skill · interest · reliability · capacity">${["skill", "interest", "reliability", "capacity"]
    .map((k) => `<i style="--h:${Math.round(p[k] * 100)}%"></i>`).join("")}</span>`;

function orgRow(s, i, { compact = false } = {}) {
  const o = s.org;
  const hits = [...s.ms, ...s.mi].slice(0, 4).map((t) => `<span class="chip hit">${esc(t)}</span>`).join("")
    || o.rawTech.slice(0, 3).map((t) => `<span class="chip">${esc(t)}</span>`).join("");
  const tick = s.confirmed ? `<i>✓ ${DATA.targetYear}</i>` : "";
  return `<div class="row rise" style="--i:${Math.min(i, 14)}" role="button" tabindex="0" data-act="open" data-slug="${esc(o.slug)}">
    <span class="rk">${pad2(i + 1)}</span>
    <span class="nm"><b>${esc(o.name)}${tick}</b><small>${esc(o.tagline)}</small></span>
    ${compact ? "" : `<span class="tags">${hits}</span>${bars4(s.parts)}`}
    <span class="sc">${Math.round(s.total)}</span>
    ${compact ? "" : starBtn(o.slug)}
  </div>`;
}

const hbar = (label, frac, n) =>
  `<div class="hbar"><span>${esc(label)}</span><span class="t"><i style="--w:${Math.round(frac * 100)}%"></i></span><span class="n">${n}</span></div>`;

// ------------------------------------------------------------ landing
function viewLanding() {
  const next = nextMilestone();
  const ann = findMs(/Accepted Orgs Announced/i);
  const totalProjects = DATA.orgs.reduce((a, o) => a + o._n, 0);
  const names = [...DATA.orgs].sort((a, b) => b._reliability - a._reliability || b._avg - a._avg).slice(0, 28).map((o) => o.name);
  const strip = names.map((n) => `<span>${esc(n)}</span>`).join("");
  const eyebrow = DATA.targetAnnounced ? `GSoC ${DATA.targetYear} · organizations announced`
    : ann && ann.days >= 0 ? `GSoC ${DATA.targetYear} · orgs announced ${when(ann.days)}`
    : `GSoC ${DATA.targetYear}`;
  return `<div class="landing">
  <header class="lnav">
    <a class="logo" href="#/">${I.logo}OrgScout</a>
    <nav aria-label="Main"><a href="#/orgs">Organizations</a><a href="#/timeline">Timeline</a><a href="#how" data-act="scroll">How it works</a>${hasProfile() ? '<a href="#/dashboard">Dashboard</a>' : ""}</nav>
    <a class="btn acc sm" href="${hasProfile() ? "#/dashboard" : "#/profile"}">${hasProfile() ? "Open dashboard" : "Build my dashboard"}</a>
  </header>
  <section class="hero">
    <div>
      <div class="eyebrow rise"><span class="live"></span>${esc(eyebrow)}</div>
      <h1 class="rise" style="--i:1">Find the org that’s <em>looking for you.</em></h1>
      <p class="lede rise" style="--i:2">OrgScout reads <b>${num(DATA.orgs.length)} organizations</b> and <b>${num(totalProjects)} past projects</b>, then ranks them against your skills and interests. You get a shortlist with reasons, before proposals open.</p>
      <div class="cta rise" style="--i:3">
        <a class="btn acc" href="#/profile">Build my dashboard ${I.arrow}</a>
        <a class="btn" href="#/orgs">Browse all orgs</a>
      </div>
      <dl class="herostats rise" style="--i:4">
        <div><dt>organizations</dt><dd>${num(DATA.orgs.length)}</dd></div>
        <div><dt>past projects</dt><dd>${num(totalProjects)}</dd></div>
        <div><dt>${next ? esc(next.label.toLowerCase()) : "program complete"}</dt><dd>${next ? next.days + "d" : "—"}</dd></div>
      </dl>
    </div>
    <div class="radar-wrap rise" style="--i:2"><canvas id="radar" aria-label="Radar of top organizations"></canvas>
      <div class="radar-cap">closer to centre = stronger fit</div></div>
  </section>
  <div class="marquee" aria-hidden="true"><div>${strip}${strip}</div></div>
  <section class="how" id="how">
    <div class="eyebrow">How it works</div>
    <h2>Three steps from “where do I even start” to <em>a shortlist.</em></h2>
    <div class="steps">
      <div class="card step"><div class="n">1</div><h4>Tell it what you know</h4><p>Pick your skills, rate each from familiar to strong, and add the topics you care about. It stays in your browser.</p></div>
      <div class="card step"><div class="n">2</div><h4>Every org gets a score</h4><p>Each organization is scored on your stack, your interests, how reliably it returns to GSoC, and how many projects it takes.</p></div>
      <div class="card step"><div class="n">3</div><h4>Shortlist and start early</h4><p>Star the ones that fit, read their past projects and ideas pages, and join their chat months before the deadline.</p></div>
    </div>
    <div class="card formula">
      <div><b>45%</b><span><strong>Skill match.</strong> How much of your stack the org uses.</span></div>
      <div><b>20%</b><span><strong>Interest.</strong> Topics you want to work on.</span></div>
      <div><b>20%</b><span><strong>Reliability.</strong> Years in GSoC, recent ones weighted more.</span></div>
      <div><b>15%</b><span><strong>Capacity.</strong> Projects accepted per year.</span></div>
    </div>
  </section>
  <section class="closer">
    <h2>Your org is in here <em>somewhere.</em></h2>
    <a class="btn acc" href="#/profile" style="height:56px;padding:0 30px;font-size:16px">Build my dashboard ${I.arrow}</a>
  </section>
  <footer class="lfoot"><span>OrgScout is an independent tool and is not affiliated with Google.</span>
    <span>Data: summerofcode.withgoogle.com · updated ${fmtDate(new Date(DATA.generatedAt * 1000))}</span></footer>
  </div>`;
}

// ------------------------------------------------------------ shell
const NAV = [
  ["dashboard", "Dashboard", I.dash], ["orgs", "Organizations", I.orgs],
  ["shortlist", "Shortlist", I.star], ["timeline", "Timeline", I.time], ["profile", "Profile", I.user],
];
const TITLES = {
  dashboard: ["Overview", "Dashboard"], orgs: ["Explore", "Organizations"], shortlist: ["Saved", "Shortlist"],
  timeline: ["GSoC", "Timeline"], profile: ["You", "Profile"],
};

function ensureShell() {
  if ($(".shell")) return;
  $("#app").innerHTML = `<div class="shell">
    <aside class="side">
      <a class="logo" href="#/home">${I.logo}OrgScout</a>
      <nav class="snav" aria-label="Main"><div class="eyebrow lbl">Menu</div>
        ${NAV.map(([k, label, icon]) => `<a href="#/${k}" data-nav="${k}">${icon}<span>${label}</span><span class="ct" data-ct="${k}"></span></a>`).join("")}
      </nav>
      <div class="side-card" id="sidecard"></div>
    </aside>
    <main class="main">
      <header class="top">
        <div><div class="eyebrow" id="crumb"></div><h1 id="title"></h1></div>
        <div class="top-r">
          <label class="search">${I.search}<input id="q" type="search" placeholder="Search organizations, tech, topics" autocomplete="off" aria-label="Search organizations"><kbd>/</kbd></label>
          <a class="avatar" href="#/profile" id="avatar" aria-label="Profile"></a>
        </div>
      </header>
      <div id="view"></div>
    </main></div>`;
  $("#q").addEventListener("input", (e) => {
    ui.q = e.target.value; ui.limit = 40;
    if (currentRoute() !== "orgs") location.hash = "#/orgs"; else renderOrgList();
  });
}

function refreshChrome(route) {
  document.querySelectorAll("[data-nav]").forEach((a) => a.classList.toggle("on", a.dataset.nav === route));
  const [crumb, title] = TITLES[route];
  $("#crumb").textContent = route === "timeline" ? `GSoC ${DATA.targetYear}` : crumb;
  $("#title").textContent = title;
  $('[data-ct="orgs"]').textContent = scores.length;
  $('[data-ct="shortlist"]').textContent = stars.size || "";
  const name = (profile?.name || "").trim();
  $("#avatar").textContent = name ? name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() : "?";
  const next = nextMilestone();
  $("#sidecard").innerHTML = next
    ? `<div class="eyebrow"><span class="live"></span>Next up</div><b>${next.days}<small>days</small></b><span>${esc(next.label)} · ${fmtDate(next.date, { day: "numeric", month: "short" })}</span>`
    : `<div class="eyebrow">GSoC ${DATA.targetYear}</div><span>Program complete.</span>`;
  if ($("#q").value !== ui.q) $("#q").value = ui.q;
}

// ------------------------------------------------------------ dashboard
function viewDashboard() {
  const top = scores[0];
  const strong = scores.filter((s) => s.total >= 60).length;
  const prop = findMs(/Proposal Deadline/i);
  const hour = new Date().getHours();
  const hello = hour < 5 ? "Still up" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const name = (profile?.name || "").trim().split(/\s+/)[0];
  const banner = hasProfile() ? "" : `<div class="banner rise"><span>This is a generic ranking by history and size. Add your skills to make it yours.</span><a class="btn acc sm" href="#/profile">Set up profile ${I.arrow}</a></div>`;

  // Skill demand: orgs listing each skill in their own tags.
  let demandTitle = "Demand for your skills", demand;
  const mine = Object.keys(profile?.skills || {});
  if (mine.length) {
    demand = mine.map((k) => [k, DATA.orgs.filter((o) => o.tech.some((t) => matchesTag(k, t))).length]);
  } else {
    demandTitle = "Most used tech";
    demand = topTags("tech").slice(0, 7);
  }
  demand.sort((a, b) => b[1] - a[1]);
  const dmax = Math.max(1, ...demand.map((d) => d[1]));

  const buckets = Array(10).fill(0);
  for (const s of scores) buckets[Math.min(9, Math.floor(s.total / 10))]++;
  const bmax = Math.max(...buckets);
  const ms = milestones();
  const nextIdx = ms.findIndex((m) => m.days >= 0);

  return `${banner}<div class="grid">
    <section class="card best c-8 rise">
      <div class="eyebrow"><span class="live"></span>${hello}${name ? ", " + esc(name) : ""} · your best match</div>
      <h2><em>${esc(top.org.name)}</em></h2>
      <p class="why">${esc(top.reasons.slice(0, 3).join(". "))}.</p>
      <div class="foot">
        <button class="btn acc" data-act="open" data-slug="${esc(top.org.slug)}">See why ${I.arrow}</button>
        ${safeUrl(top.org.ideas) ? `<a class="btn" href="${safeUrl(top.org.ideas)}" target="_blank" rel="noopener">Ideas page ${I.out}</a>` : ""}
      </div>
      <div class="big">${Math.round(top.total)}<small>FIT SCORE / 100</small></div>
    </section>
    <section class="card radar-card c-4 rise" style="--i:1">
      <h3>Match radar <span class="mono" style="font-size:11px;color:var(--dim)">TOP 40</span></h3>
      <div class="radar-wrap"><canvas id="radar" aria-label="Radar of your top 40 organizations"></canvas></div>
    </section>

    <div class="card tile c-3 rise" style="--i:2"><div class="eyebrow">Orgs ranked</div><div class="v">${scores.length}</div><div class="d">${DATA.targetAnnounced ? `accepted for ${DATA.targetYear}` : `from ${DATA.years[0]}–${DATA.years.at(-1)}`}</div></div>
    <div class="card tile hot c-3 rise" style="--i:3"><div class="eyebrow">Strong matches</div><div class="v">${strong}</div><div class="d">scoring 60 or higher</div></div>
    <a class="card tile c-3 rise" style="--i:4" href="#/shortlist"><div class="eyebrow">Shortlisted</div><div class="v">${stars.size}</div><div class="d">${stars.size ? "open your shortlist" : "star orgs to save them"}</div></a>
    <a class="card tile c-3 rise" style="--i:5" href="#/timeline"><div class="eyebrow">Proposal deadline</div><div class="v">${prop ? Math.max(0, prop.days) : "—"}<small>days</small></div><div class="d">${prop ? fmtDate(prop.date) : ""}</div></a>

    <section class="card c-7 rise" style="--i:6">
      <h3>Top matches <a href="#/orgs">View all ${scores.length} →</a></h3>
      <div class="rows">${scores.slice(0, 7).map((s, i) => orgRow(s, i)).join("")}</div>
    </section>
    <div class="c-5" style="display:grid;gap:16px;align-content:start">
      <section class="card rise" style="--i:7"><h3>${demandTitle} <span class="mono" style="font-size:11px;color:var(--dim)">ORGS</span></h3>
        <div class="hbars">${demand.map(([k, n]) => hbar(k, n / dmax, n)).join("")}</div></section>
      <section class="card rise" style="--i:8"><h3>How your scores spread</h3>
        <div class="histo">${buckets.map((n, i) => `<div class="${i >= 6 ? "hi" : ""}" style="--h:${(n / bmax) * 100}%" title="${n} orgs score ${i * 10}–${i * 10 + 9}"></div>`).join("")}</div>
        <div class="histo-x"><span>0</span><span>50</span><span>100</span></div></section>
    </div>

    <section class="card c-12 rise" style="--i:9">
      <h3>GSoC ${DATA.targetYear} timeline <a href="#/timeline">Full timeline →</a></h3>
      <div class="strip">${ms.map((m, i) => `<div class="m ${m.days < 0 ? "past" : i === nextIdx ? "next" : ""}"><b>${esc(m.label)}</b><span>${fmtDate(m.date, { day: "numeric", month: "short" })}</span><span>${when(m.days)}</span></div>`).join("")}</div>
    </section>
  </div>`;
}

function topTags(kind) {
  const count = new Map();
  for (const o of DATA.orgs) for (const t of (kind === "tech" ? o.tech : [...o.topics, ...o.cats])) count.set(t, (count.get(t) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]);
}

// ------------------------------------------------------------ organizations
function filtered() {
  const words = ui.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let list = scores.filter((s) => {
    const o = s.org;
    if (ui.cat && !o.cats.includes(ui.cat)) return false;
    if (o._past.length < ui.minYears) return false;
    if (!words.length) return true;
    o._hay ??= [o.name, o.slug, o.tagline, o.description, ...o.tech, ...o.topics, ...o.cats].join(" ").toLowerCase();
    return words.every((w) => o._hay.includes(w));
  });
  if (ui.sort === "reliable") list = [...list].sort((a, b) => b.parts.reliability - a.parts.reliability || b.total - a.total);
  if (ui.sort === "capacity") list = [...list].sort((a, b) => b.org._avg - a.org._avg);
  if (ui.sort === "name") list = [...list].sort((a, b) => a.org.name.localeCompare(b.org.name));
  return list;
}

function viewOrgs() {
  const cats = [...new Set(DATA.orgs.flatMap((o) => o.cats))].sort();
  const seg = [["fit", "Best fit"], ["reliable", "Most reliable"], ["capacity", "Most projects"], ["name", "A–Z"]];
  return `<div class="toolbar">
      <div class="seg" role="group" aria-label="Sort">${seg.map(([k, l]) => `<button data-act="sort" data-v="${k}" class="${ui.sort === k ? "on" : ""}">${l}</button>`).join("")}</div>
      <select class="sel" data-change="cat" aria-label="Category"><option value="">All categories</option>${cats.map((c) => `<option value="${esc(c)}" ${ui.cat === c ? "selected" : ""}>${esc(c[0].toUpperCase() + c.slice(1))}</option>`).join("")}</select>
      <select class="sel" data-change="minYears" aria-label="History">${[[0, "Any history"], [3, "3+ years in GSoC"], [5, "5 years in GSoC"]].map(([v, l]) => `<option value="${v}" ${ui.minYears === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span class="count" id="count"></span>
    </div>
    <section class="card" style="padding:10px 14px"><div class="rows" id="orglist"></div></section>
    <div class="more" id="more"></div>`;
}

function renderOrgList() {
  const el = $("#orglist"); if (!el) return;
  const list = filtered();
  $("#count").textContent = `${list.length} of ${scores.length}`;
  el.innerHTML = list.length
    ? list.slice(0, ui.limit).map((s, i) => orgRow(s, ui.sort === "fit" && !ui.q && !ui.cat && !ui.minYears ? i : bySlug.get(s.org.slug).rank - 1)).join("")
    : `<div class="empty"><h4>Nothing matches.</h4>Try a different search or clear the filters.<br><button class="btn sm" data-act="clear">Clear filters</button></div>`;
  $("#more").innerHTML = list.length > ui.limit ? `<button class="btn" data-act="more">Show more (${list.length - ui.limit} left)</button>` : "";
}

// ------------------------------------------------------------ drawer
function openDrawer(slug) {
  const s = bySlug.get(slug); if (!s) return;
  const o = s.org;
  const C = 2 * Math.PI * 48;
  const mark = (t, list) => list.some((m) => matchesTag(m.replace(/\*$/, ""), t));
  const allYears = DATA.years;
  const smax = Math.max(1, ...Object.values(o.slots));
  const links = [["Ideas page", o.ideas], ["Contributor guide", o.guide], ["Source code", o.source], ["Website", o.website], ["AI policy", o.ai],
    ...Object.entries(o.contacts).map(([k, v]) => [k === "mailingList" ? "Mailing list" : k[0].toUpperCase() + k.slice(1), v])]
    .filter(([, u]) => safeUrl(u));
  const skillsUsed = Object.keys(profile?.skills || {});
  $("#drawer").innerHTML = `
    <div class="d-head"><div>
      <div class="eyebrow">Rank ${pad2(s.rank)} of ${scores.length}${s.confirmed ? ` · ✓ accepted ${DATA.targetYear}` : ""}</div>
      <h2>${esc(o.name)}</h2><div class="mut">${esc(o.tagline)}</div></div>
      <button class="d-x" data-act="close" aria-label="Close">${I.x}</button></div>
    <div class="d-score">
      <div class="ring"><svg viewBox="0 0 112 112"><circle cx="56" cy="56" r="48"/><circle cx="56" cy="56" r="48" stroke-dasharray="${C}" stroke-dashoffset="${C}" id="ringarc"/></svg><b>${Math.round(s.total)}</b></div>
      <div class="parts hbars">${Object.keys(WEIGHTS).map((k) => hbar(k, s.parts[k], Math.round(s.parts[k] * 100) + "%")).join("")}</div>
    </div>
    <div class="d-sec"><h5>Why it ranks here</h5><ul class="reasons">${s.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      ${[...s.ms, ...s.mi].some((t) => t.endsWith("*")) ? '<p style="font-size:12.5px;margin-top:10px">* found in past projects only, so it counts partly.</p>' : ""}</div>
    ${o.description ? `<div class="d-sec"><h5>About</h5><p class="clamp" data-act="unclamp" title="Click to expand">${esc(o.description)}</p></div>` : ""}
    <div class="d-sec"><h5>Tech</h5><div class="wrap">${o.rawTech.map((t) => {
      const canon = normalize(t, DATA.aliases);
      const hit = canon.some((c) => skillsUsed.some((k) => matchesTag(k, c)));
      const bad = canon.some((c) => (profile?.avoid || []).some((k) => matchesTag(k, c)));
      return `<span class="chip ${bad ? "bad" : hit ? "hit" : ""}">${esc(t)}</span>`;
    }).join("")}</div></div>
    <div class="d-sec"><h5>Topics</h5><div class="wrap">${[...o.topics, ...o.cats].map((t) => `<span class="chip ${mark(t, s.mi) ? "hit" : ""}">${esc(t)}</span>`).join("")}</div></div>
    <div class="d-sec"><h5>Accepted projects per year</h5><div class="yrs">${allYears.map((y) => {
      const n = o.slots[y] || 0, on = o.years.includes(y);
      return `<div class="${on ? "" : "off"}"><em>${on ? n : "–"}</em><i style="--h:${on ? Math.max(6, (n / smax) * 100) : 4}%"></i>${y}</div>`;
    }).join("")}</div></div>
    ${o.recent.length ? `<div class="d-sec"><h5>Recent projects</h5><ul class="projs">${o.recent.map((p) =>
      `<li><span>${p.y}</span><span>${safeUrl(p.u) ? `<a href="${safeUrl(p.u)}" target="_blank" rel="noopener">${esc(p.t)}</a>` : esc(p.t)}</span><span>${esc(p.s || "")}</span></li>`).join("")}</ul></div>` : ""}
    <div class="d-sec"><h5>Your notes</h5><textarea class="note" data-note="${esc(o.slug)}" placeholder="Who to contact, issues to try, proposal ideas…">${esc(notes[o.slug] || "")}</textarea></div>
    <div class="d-actions">
      <button class="btn ${stars.has(o.slug) ? "" : "acc"}" data-act="star" data-slug="${esc(o.slug)}" data-redraw="1">${stars.has(o.slug) ? "★ Shortlisted" : "☆ Add to shortlist"}</button>
      ${links.map(([l, u]) => `<a class="btn sm" style="height:42px" href="${safeUrl(u)}" target="_blank" rel="noopener">${esc(l)} ${I.out}</a>`).join("")}
    </div>`;
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on");
  $("#drawer").setAttribute("aria-hidden", "false"); $("#drawer").scrollTop = 0;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const arc = $("#ringarc"); if (arc) arc.style.strokeDashoffset = C * (1 - s.total / 100);
  }));
}
function closeDrawer() {
  $("#drawer").classList.remove("on"); $("#scrim").classList.remove("on");
  $("#drawer").setAttribute("aria-hidden", "true");
}

// ------------------------------------------------------------ shortlist
function viewShortlist() {
  const list = scores.filter((s) => stars.has(s.org.slug));
  if (!list.length) return `<div class="card empty"><h4>No orgs saved yet.</h4>Star an organization and it shows up here with your notes.<br><a class="btn acc" href="#/orgs">Browse organizations ${I.arrow}</a></div>`;
  return `<div class="cards">${list.map((s, i) => {
    const o = s.org;
    return `<article class="card scard rise" style="--i:${i}">
      <header><div><div class="eyebrow">Rank ${pad2(bySlug.get(o.slug).rank)}</div><h4 role="button" tabindex="0" data-act="open" data-slug="${esc(o.slug)}">${esc(o.name)}</h4></div><div class="sc">${Math.round(s.total)}</div></header>
      <ul class="reasons">${s.reasons.slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
      <textarea class="note" data-note="${esc(o.slug)}" placeholder="Notes: contacts, issues to try, proposal ideas…">${esc(notes[o.slug] || "")}</textarea>
      <footer>${safeUrl(o.ideas) ? `<a class="btn sm" href="${safeUrl(o.ideas)}" target="_blank" rel="noopener">Ideas ${I.out}</a>` : ""}
        <button class="btn sm" data-act="open" data-slug="${esc(o.slug)}">Details</button>
        <button class="btn sm" style="margin-left:auto" data-act="star" data-slug="${esc(o.slug)}" data-redraw="1">Remove</button></footer>
    </article>`;
  }).join("")}</div>`;
}

// ------------------------------------------------------------ timeline
function viewTimeline() {
  const ms = milestones(ui.full);
  const nextIdx = ms.findIndex((m) => m.days >= 0);
  return `<div class="toolbar"><div class="seg" role="group" aria-label="Detail">
      <button data-act="full" data-v="0" class="${ui.full ? "" : "on"}">Key dates</button>
      <button data-act="full" data-v="1" class="${ui.full ? "on" : ""}">All evaluation dates</button></div></div>
    <div class="tline">${ms.map((m, i) => `<div class="tl rise ${m.days < 0 ? "past" : i === nextIdx ? "next" : ""}" style="--i:${Math.min(i, 14)}">
      <span class="dt">${fmtDate(m.date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</span><b>${esc(m.label)}</b><span class="wh">${when(m.days)}</span></div>`).join("")}</div>`;
}

// ------------------------------------------------------------ profile
const pill = (k, extra, cls = "") =>
  `<span class="pill ${cls}">${esc(k)}${extra}<button class="x" data-act="p-del" data-list="${cls === "bad" ? "avoid" : extra ? "skills" : "interests"}" data-k="${esc(k)}" aria-label="Remove ${esc(k)}">${I.x}</button></span>`;

function viewProfile() {
  draft ??= structuredClone(profile || emptyProfile());
  const lv = (k, w) => `<button class="lv" data-act="p-level" data-k="${esc(k)}" title="Level ${w} of 3. Click to change." aria-label="${esc(k)} level ${w} of 3">${[1, 2, 3].map((n) => `<i class="${n <= w ? "f" : ""}"></i>`).join("")}</button>`;
  const skills = Object.entries(draft.skills);
  const techS = topTags("tech").map((t) => t[0]).filter((t) => !(t in draft.skills) && !draft.avoid.includes(t)).slice(0, 24);
  const topicS = topTags("topics").map((t) => t[0]).filter((t) => t !== "other" && !draft.interests.includes(t)).slice(0, 20);
  const sizes = [["", "Any"], ["small", "Small · 90h"], ["medium", "Medium · 175h"], ["large", "Large · 350h"]];
  return `<div class="pgrid">
    <section class="card rise" style="padding:30px">
      <div class="field"><label for="p-name">Your name</label><p class="hint">Only used to greet you. Everything here stays in this browser.</p>
        <input class="inp" id="p-name" value="${esc(draft.name)}" placeholder="Ada Lovelace" autocomplete="name"></div>
      <div class="field"><div class="lab">Skills</div><p class="hint">Click the bars to set how strong you are: familiar, comfortable or strong.</p>
        <div class="picked">${skills.map(([k, w]) => pill(k, lv(k, w))).join("") || '<span class="mut" style="font-size:13.5px">None yet. Pick a few below.</span>'}</div>
        <input class="inp" data-add="skills" placeholder="Type a skill and press Enter, e.g. rust, pytorch, c++" list="dl-tech" aria-label="Add a skill">
        <div class="sugg">${techS.map((t) => `<button data-act="p-add" data-list="skills" data-k="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div></div>
      <div class="field"><div class="lab">Interests</div><p class="hint">Topics you would like to work on. Specific beats broad: “compilers” ranks better than “software”.</p>
        <div class="picked">${draft.interests.map((k) => pill(k, "")).join("")}</div>
        <input class="inp" data-add="interests" placeholder="Type a topic and press Enter, e.g. robotics, bioinformatics" aria-label="Add an interest">
        <div class="sugg">${topicS.map((t) => `<button data-act="p-add" data-list="interests" data-k="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div></div>
      <div class="field"><div class="lab">Avoid</div><p class="hint">Tech you would rather not touch. Orgs that list it score half.</p>
        <div class="picked">${draft.avoid.map((k) => pill(k, "", "bad")).join("")}</div>
        <input class="inp" data-add="avoid" placeholder="Type and press Enter, e.g. php" list="dl-tech" aria-label="Add tech to avoid"></div>
      <div class="field"><div class="lab">Project size</div><p class="hint">Orgs that mostly run this size get a note. It does not change the score.</p>
        <div class="seg">${sizes.map(([v, l]) => `<button data-act="p-size" data-v="${v}" class="${(draft.project_size || "") === v ? "on" : ""}">${l}</button>`).join("")}</div></div>
      <div class="pactions">
        <button class="btn acc" data-act="p-save">Save and open dashboard ${I.arrow}</button>
        <div class="sp"><label class="btn sm" style="cursor:pointer">Import<input type="file" accept="application/json,.json" id="p-file" hidden></label>
          <button class="btn sm" data-act="p-export">Export</button><button class="btn sm" data-act="p-reset">Reset</button></div>
      </div>
      <datalist id="dl-tech">${topTags("tech").slice(0, 300).map((t) => `<option value="${esc(t[0])}">`).join("")}</datalist>
    </section>
    <aside class="card preview rise" style="--i:1"><h3>Live preview <span class="mono" style="font-size:11px;color:var(--dim)">TOP 6</span></h3>
      <div class="rows" id="preview"></div>
      <p class="mut" style="font-size:12.5px;margin:14px 0 0">Updates as you edit. Import and export use the same profile.json as the OrgScout command line tool.</p></aside>
  </div>`;
}
function renderPreview() {
  const el = $("#preview"); if (!el) return;
  el.innerHTML = rank(CTX, draft).slice(0, 6).map((s, i) => orgRow(s, i, { compact: true })).join("");
}
function addToDraft(list, value) {
  const toks = normalize(value, DATA.aliases);
  for (const t of toks) {
    if (list === "skills") draft.skills[t] ??= 2;
    else if (!draft[list].includes(t)) draft[list].push(t);
  }
  return toks.length > 0;
}

// ------------------------------------------------------------ router
const currentRoute = () => (location.hash.replace(/^#\/?/, "").split("?")[0] || "");

function route() {
  const r = currentRoute();
  stopRadar?.(); stopRadar = null;
  closeDrawer();
  if (r === "how") return;                       // in-page anchor on the landing
  if (r === "" && hasProfile()) return void location.replace("#/dashboard");
  if (r === "" || r === "home" || !TITLES[r]) {
    $("#app").innerHTML = viewLanding();
    mountLandingRadar();
    window.scrollTo(0, 0);
    return;
  }
  ensureShell();
  if (r !== "profile") draft = null;
  refreshChrome(r);
  const view = $("#view");
  view.classList.toggle("still", quiet);
  view.innerHTML = { dashboard: viewDashboard, orgs: viewOrgs, shortlist: viewShortlist, timeline: viewTimeline, profile: viewProfile }[r]();
  if (r === "orgs") renderOrgList();
  if (r === "profile") renderPreview();
  if (r === "dashboard") {
    stopRadar = mountRadar($("#radar"), scores.slice(0, 40), { onPick: openDrawer, tip: $("#tip") });
  }
  window.scrollTo(0, 0);
}
function mountLandingRadar() {
  stopRadar = mountRadar($("#radar"), scores.slice(0, 46), { onPick: openDrawer, tip: $("#tip"), labels: 6 });
}
let quiet = false;   // true while redrawing in place: skip entrance animations
function rerender() {
  const y = window.scrollY;
  quiet = true; route(); quiet = false;
  window.scrollTo(0, y);
}

// ------------------------------------------------------------ events
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act]"); if (!t) return;
  const { act, slug, v, k, list } = t.dataset;
  switch (act) {
    case "open": openDrawer(slug); break;
    case "close": closeDrawer(); break;
    case "unclamp": t.classList.remove("clamp"); break;
    case "scroll": e.preventDefault(); $("#how")?.scrollIntoView({ behavior: "smooth" }); break;
    case "star": {
      stars.has(slug) ? stars.delete(slug) : stars.add(slug);
      store.set("stars", [...stars]);
      toast(stars.has(slug) ? "Added to shortlist" : "Removed from shortlist");
      document.querySelectorAll(`.star[data-slug="${CSS.escape(slug)}"]`).forEach((b) => { b.classList.toggle("on", stars.has(slug)); b.setAttribute("aria-pressed", stars.has(slug)); });
      const ct = $('[data-ct="shortlist"]'); if (ct) ct.textContent = stars.size || "";
      if (t.dataset.redraw) {
        const open = $("#drawer").classList.contains("on");
        if (currentRoute() === "shortlist" || currentRoute() === "dashboard") rerender();
        if (open && currentRoute() !== "shortlist") openDrawer(slug);
      }
      break;
    }
    case "sort": ui.sort = v; ui.limit = 40; rerender(); break;
    case "more": ui.limit += 40; renderOrgList(); break;
    case "clear": ui.q = ""; ui.cat = ""; ui.minYears = 0; $("#q").value = ""; rerender(); break;
    case "full": ui.full = v === "1"; rerender(); break;
    case "p-add": addToDraft(list, k); rerender(); break;
    case "p-del":
      if (list === "skills") delete draft.skills[k]; else draft[list] = draft[list].filter((x) => x !== k);
      rerender(); break;
    case "p-level": draft.skills[k] = (draft.skills[k] % 3) + 1; rerender(); break;
    case "p-size": draft.project_size = v || null; rerender(); break;
    case "p-save":
      profile = structuredClone(draft); store.set("profile", profile); recompute(); draft = null;
      toast("Profile saved"); location.hash = "#/dashboard"; break;
    case "p-reset": draft = emptyProfile(); rerender(); break;
    case "p-export": {
      const out = { name: draft.name, skills: draft.skills, interests: draft.interests, avoid: draft.avoid, project_size: draft.project_size };
      const a = Object.assign(document.createElement("a"), {
        href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 2) + "\n"], { type: "application/json" })), download: "profile.json" });
      a.click(); URL.revokeObjectURL(a.href); break;
    }
  }
});
document.addEventListener("change", (e) => {
  const c = e.target.dataset.change;
  if (c === "cat") { ui.cat = e.target.value; ui.limit = 40; renderOrgList(); }
  if (c === "minYears") { ui.minYears = +e.target.value; ui.limit = 40; renderOrgList(); }
  if (e.target.id === "p-file" && e.target.files[0]) {
    e.target.files[0].text().then((txt) => {
      draft = profileFromJSON(JSON.parse(txt), DATA.aliases); rerender(); toast("Profile imported");
    }).catch(() => toast("That file is not a valid profile.json"));
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "p-name") draft.name = e.target.value;
  const slug = e.target.dataset.note;
  if (slug !== undefined) {
    if (e.target.value.trim()) notes[slug] = e.target.value; else delete notes[slug];
    store.set("notes", notes);
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeDrawer();
  if (e.key === "Enter" && e.target.dataset.add) {
    e.preventDefault();
    const list = e.target.dataset.add;
    if (addToDraft(list, e.target.value)) { rerender(); $(`[data-add="${list}"]`)?.focus(); }
  }
  if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"][data-act="open"]')) {
    e.preventDefault(); openDrawer(e.target.dataset.slug);
  }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && $("#q")) {
    e.preventDefault(); $("#q").focus();
  }
});
window.addEventListener("hashchange", route);

// ------------------------------------------------------------ boot
(async function boot() {
  try {
    const res = await fetch("data/orgscout.json");
    if (!res.ok) throw new Error(res.status);
    DATA = await res.json();
  } catch {
    $("#app").innerHTML = '<div class="boot">Could not load the organization data. Refresh to try again.</div>';
    return;
  }
  CTX = prepare(DATA);
  recompute();
  route();
})();
