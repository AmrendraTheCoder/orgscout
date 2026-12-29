// Home: the season, next steps and best matches.

import { MAX_PROPOSALS, openTasks, S, STAGES } from "../state.js";
import { esc, fit, ic } from "../ui.js";
import { DATA, fmt, hasProfile, inDays, milestones, nextMilestone, scores, trackedSlugs } from "../data.js";
import { pageIcon, taskRow, trackBtn, whyTags } from "../parts.js";
import { currentPhase, phases, seasonBar } from "../season.js";
import { picks } from "../advice.js";

function seasonHero() {
  const p = currentPhase();
  if (!p) return "";
  const n = p.state === "now" ? p.left : p.starts,
    t = picks("target").length,
    next = nextMilestone();
  return `<section class="card hero" aria-label="The season"><div><h2>${p.state === "now" ? `${p.name} phase` : `Until ${p.name.toLowerCase()}`}</h2>
      <div class="hero-n">${n}<small>day${n === 1 ? "" : "s"} left</small></div></div>
    <a class="btn btn-primary" href="/plan">${t ? "Open game plan" : "Choose your targets"}</a>
    ${seasonBar(phases())}
    <div class="hero-names"><span>${t ? `${t} of ${MAX_PROPOSALS} targets chosen` : "No targets chosen yet"}</span>${next ? `<span>Next: ${esc(next.label.toLowerCase())}, ${fmt(next.date)}</span>` : ""}</div></section>`;
}

export function viewHome() {
  const h = new Date().getHours();
  const hello = h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const name = (S.profile?.name || "").trim().split(/\s+/)[0];
  const todo = openTasks();
  const tr = trackedSlugs();
  const soon = milestones()
    .filter((m) => m.days >= 0)
    .slice(0, 6);
  const counts = STAGES.map((st) => [st, tr.filter((s) => S.tracked[s].stage === st.id).length]);
  return `<div class="page-head">${pageIcon("home")}<h1>${hello}${name ? ", " + esc(name) : ""}</h1>
      <p>${fmt(new Date(), { weekday: "long", day: "numeric", month: "long" })}</p></div>
    ${hasProfile() ? "" : `<div class="callout note">${ic("info")}<span>The ranking is generic until you add your skills and interests.</span><span class="spacer"></span><a class="btn btn-primary btn-sm" href="/profile">Set up profile</a></div>`}
    ${seasonHero()}
    <section class="section"><div class="section-head"><h2>Next steps</h2>${todo.length ? `<a href="/calendar">Open calendar</a>` : ""}</div>
      ${
        todo.length
          ? `<div class="tasks panel">${todo
              .slice(0, 6)
              .map((t) => taskRow(t))
              .join("")}</div>`
          : `<div class="card empty"><h3>Nothing planned yet</h3>Track an organization and OrgScout builds a dated plan for it, from first read to submitted proposal.<br><a class="btn btn-primary" href="/discover">Find organizations</a></div>`
      }
    </section>
    ${
      tr.length
        ? `<section class="section"><div class="section-head"><h2>Pipeline</h2><a href="/tracker">Open tracker</a></div>
      <div class="pipe">${counts.map(([st, n]) => `<div class="${n ? "" : "zero"}" style="--c:var(--tag-${st.color})"><b class="num">${n}</b><span>${st.label}</span></div>`).join("")}</div></section>`
        : ""
    }
    <div class="grid-2">
      <section class="section"><div class="section-head"><h2>${hasProfile() ? "Your best matches" : "Top organizations"}</h2><a href="/discover">See all ${scores.length}</a></div>
        <div class="tbl-wrap panel"><table class="tbl"><tbody>${scores
          .slice(0, 6)
          .map(
            (s) => `<tr class="click" tabindex="0" data-act="open" data-slug="${esc(s.org.slug)}">
          <td><div class="t-main truncate" style="max-width:480px">${esc(s.org.name)}</div><div class="tags" style="margin-top:3px">${whyTags(s) || `<span class="t-sub">${esc(s.org.tagline)}</span>`}</div></td>
          <td>${fit(s.total)}</td><td style="text-align:right">${trackBtn(s.org.slug)}</td></tr>`,
          )
          .join("")}</tbody></table></div></section>
      <section class="section"><div class="section-head"><h2>GSoC ${DATA.targetYear} dates</h2><a href="/calendar">Calendar</a></div>
        <div class="agenda panel">${soon
          .map(
            (
              m,
            ) => `<div class="ag-row" style="grid-template-columns:minmax(0,1fr) auto"><span class="truncate">${esc(m.label)}</span>
          <span class="when">${fmt(m.date)} · ${inDays(m.days)}</span></div>`,
          )
          .join("")}</div></section>
    </div>`;
}
