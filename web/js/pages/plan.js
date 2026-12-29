// Game plan: the season, choosing targets, and the map of how prepared you are.
// Its Ideas tab is in ideas.js.

import { MAX_PROPOSALS, orgColor, S } from "../state.js";
import { ghUser } from "../github.js";
import { esc, fit, fitBand, ic, tag } from "../ui.js";
import { bySlug, CTX, DATA, fmt, hasProfile, inDays, milestones, orgName, scores, trackedSlugs, ui } from "../data.js";
import { pageIcon, stageTag, tabs } from "../parts.js";
import { currentPhase, phases, seasonBar } from "../season.js";
import { advise, mineFor, picks, readiness } from "../advice.js";
import { planIdeas } from "./ideas.js";

function planSeason() {
  const ps = phases(),
    cur = currentPhase();
  const targets = picks("target"),
    chosen = [...targets, ...picks("backup")];
  const u = ghUser(),
    connected = !!u && !u.invalid;
  const toTargets = (text) =>
    `<button class="btn btn-sm" data-act="view" data-key="plan" data-v="targets">${text}</button>`;
  const link = (href, text) => `<a class="btn btn-sm" href="${href}">${text}</a>`;
  const signals = [
    [hasProfile(), "Skills and interests added", link("/profile", "Add them")],
    [
      targets.length > 0,
      targets.length ? `${targets.length} target${targets.length === 1 ? "" : "s"} chosen` : "Targets chosen",
      toTargets("Choose"),
    ],
    [connected, "GitHub connected", link("/github", "Connect")],
    [
      chosen.some((s) => (mineFor(s, { load: true })?.total || 0) > 0 || S.contribs.some((c) => c.slug === s)),
      "A contribution at a target or backup",
      link("/github", "Find an issue"),
    ],
    [
      S.contacts.some((c) => chosen.includes(c.slug) && c.status !== "todo"),
      "A mentor or maintainer contacted",
      link("/outreach", "Open outreach"),
    ],
    [
      S.ideas.some((i) => chosen.includes(i.slug)),
      "A project idea shortlisted",
      `<button class="btn btn-sm" data-act="view" data-key="plan" data-v="ideas">Add one</button>`,
    ],
    [S.proposals.some((p) => chosen.includes(p.slug)), "A proposal started", link("/proposals", "Start one")],
  ];
  const done = signals.filter(([ok]) => ok).length;
  const when = (p) =>
    p.state === "done"
      ? "Finished"
      : p.state === "now"
        ? `${p.left} day${p.left === 1 ? "" : "s"} left`
        : `Starts ${inDays(p.starts)}`;
  return `${seasonBar(ps)}
    <div class="grid-2 plan-grid">
      <section class="section"><div class="section-head"><h2>The season</h2><a href="/calendar">Every date</a></div>
        <ol class="phases">${ps
          .map(
            (p) => `<li class="phase ${p.state}">
          <span class="ph-dot">${p.state === "done" ? ic("check") : ""}</span>
          <div class="ph-head"><b>${p.name}</b>${p.state === "now" ? tag("Now", "blue") : ""}<span class="ph-when">${fmt(p.from)} to ${fmt(p.to)} · ${when(p)}</span></div>
          ${p.state === "done" ? "" : `<p class="muted">${p.focus}</p>`}
          ${p.id === cur?.id ? `<ul class="moves">${p.moves.map((m) => `<li>${m}</li>`).join("")}</ul>` : ""}</li>`,
          )
          .join("")}</ol></section>
      <section class="section"><div class="section-head"><h2>Where you stand</h2><span class="xs faint">${done} of ${signals.length}</span></div>
        <div class="card signals">${signals.map(([ok, text, action]) => `<div class="signal ${ok ? "ok" : ""}"><span class="sg-dot">${ok ? ic("check") : ""}</span><span>${text}</span>${ok ? "" : action}</div>`).join("")}</div>
        <p class="xs faint" style="margin-top:var(--s-2)">Worked out from your workspace${connected ? " and your GitHub account" : ""}. Nothing here is ticked by hand.</p></section>
    </div>`;
}

function pickRow(s) {
  const slug = s.org.slug,
    d = S.decisions[slug],
    [label, color, why] = advise(s);
  const b = (v, text) =>
    `<button class="seg-btn ${d === v ? "on" : ""}" aria-pressed="${d === v}" data-act="decide" data-slug="${esc(slug)}" data-v="${v}">${text}</button>`;
  return `<div class="pick">
    <button class="pick-name" data-act="open" data-slug="${esc(slug)}"><span class="t-main truncate">${esc(s.org.name)}</span><span class="t-sub">${esc(why)}</span></button>
    ${fit(s.total)}<span class="pick-advice">${tag(label, color)}</span>
    <div class="segs" role="group" aria-label="Decision for ${esc(s.org.name)}">${b("target", "Target")}${b("backup", "Backup")}${b("skip", "Skip")}</div></div>`;
}

function planTargets() {
  const of = (kind) => picks(kind).map((s) => bySlug.get(s));
  const targets = of("target"),
    backups = of("backup"),
    skipped = of("skip");
  const open = trackedSlugs()
    .filter((s) => !S.decisions[s])
    .map((s) => bySlug.get(s));
  const ideas = scores
    .filter((s) => !S.decisions[s.org.slug] && !S.tracked[s.org.slug])
    .slice(0, Math.max(0, 6 - open.length));
  const group = (
    title,
    note,
    rows,
    empty,
  ) => `<section class="section"><div class="section-head"><h2>${title}</h2><span class="xs faint">${note}</span></div>
    ${rows.length ? `<div class="card picks">${rows.map(pickRow).join("")}</div>` : `<p class="muted">${empty}</p>`}</section>`;
  return `${hasProfile() ? "" : `<div class="callout note">${ic("info")}<span>The suggestions only use each org's history until you add your skills and interests.</span><span class="spacer"></span><a class="btn btn-primary btn-sm" href="/profile">Set up profile</a></div>`}
    <p class="muted plan-lead">GSoC accepts ${MAX_PROPOSALS} proposals from each contributor. Pick up to ${MAX_PROPOSALS} targets to put real time into, keep one or two backups warm, and skip the rest so they stop taking attention.</p>
    ${group("Targets", `${targets.length} of ${MAX_PROPOSALS}`, targets, "No targets yet. Choose from the suggestions below.")}
    ${backups.length ? group("Backups", "", backups, "") : ""}
    ${group("To decide", open.length ? "Tracked orgs first, then your best matches" : "Your best matches", [...open, ...ideas], "Nothing left to decide.")}
    ${skipped.length ? group("Skipped", "Press Skip again to bring one back", skipped, "") : ""}
    <p class="xs faint" style="margin-top:var(--s-4)">Suggestions weigh your fit score, how many of the last ${CTX.history.length} years the org was in GSoC, how many projects it takes, and your merged pull requests there. They are advice, not a chance of selection.</p>`;
}

function planMap() {
  const rows = [...picks("target"), ...picks("backup")];
  const u = ghUser(),
    connected = !!u && !u.invalid,
    deadline = milestones().find((m) => /Proposal Deadline/i.test(m.label));
  if (!rows.length)
    return `<div class="card empty"><h3>No targets yet</h3>The map grows one branch for each org you mark as a target or a backup.<br><button class="btn btn-primary" data-act="view" data-key="plan" data-v="targets">Choose targets</button></div>`;
  const state = (v) => (v >= 1 ? "full" : v > 0 ? "some" : "none");
  return `${connected ? "" : `<div class="callout">${ic("github")}<span>Connect GitHub and the Code branch fills itself in from your pull requests.</span><span class="spacer"></span><a class="btn btn-sm" href="/github">Connect</a></div>`}
    <div class="tree-root"><span class="mark">${ic("plan")}</span><b>GSoC ${DATA.targetYear}</b>${deadline && deadline.days >= 0 ? `<span class="muted">proposal deadline ${inDays(deadline.days)}</span>` : ""}</div>
    <ul class="tree">${rows
      .map((slug) => {
        const r = readiness(slug),
          kind = S.decisions[slug];
        return `<li><div class="node">
          <button class="node-name" data-act="open" data-slug="${esc(slug)}"><span class="dot" style="background:var(--tag-${orgColor(slug)})"></span><span class="truncate">${esc(orgName(slug))}</span></button>
          ${tag(kind === "target" ? "Target" : "Backup", kind === "target" ? "green" : "yellow")}${stageTag(slug)}
          <span class="node-ready" title="Readiness ${r.score} of 100"><span class="meter ${fitBand(r.score)}"><i style="width:${r.score}%"></i></span><span class="num">${r.score}</span><span class="sr-only"> of 100 ready</span></span></div>
        <ul>${r.leaves
          .map((l) => {
            const inner = `<span class="lf-dot ${state(l.v)}"></span><b>${l.name}</b><span class="lf-text truncate">${esc(l.text)}</span>`;
            return `<li>${l.href ? `<a class="leaf" href="${l.href}">${inner}</a>` : `<button class="leaf" data-act="open" data-slug="${esc(slug)}" data-tab="${l.tab}">${inner}</button>`}</li>`;
          })
          .join("")}</ul></li>`;
      })
      .join("")}</ul>
    <p class="xs faint" style="margin-top:var(--s-4)">The number is how prepared you are at that org: code counts for 35, plan and proposal 25 each, people 15. It is not a chance of selection.</p>`;
}

export function viewPlan() {
  const cur = currentPhase();
  return `<div class="page-head">${pageIcon("plan")}<h1>Game plan</h1>
      <p>${cur ? `You are in the ${esc(cur.name.toLowerCase())} phase${cur.state === "now" ? `, with ${cur.left} day${cur.left === 1 ? "" : "s"} left` : ""}. ` : ""}See the season, decide where to aim, and watch each target grow.</p></div>
    <div class="row wrap" style="margin-bottom:var(--s-4)">${tabs("plan", [
      ["season", "Season", "calendar"],
      ["targets", "Targets", "bookmark"],
      ["ideas", "Ideas", "list"],
      ["map", "Map", "plan"],
    ])}</div>
    ${ui.plan === "targets" ? planTargets() : ui.plan === "ideas" ? planIdeas() : ui.plan === "map" ? planMap() : planSeason()}`;
}
