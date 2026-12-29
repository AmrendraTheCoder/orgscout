// The panel that slides in from the right with one organization's details.

import { matchesTag, normalize, WEIGHTS } from "./scoring.js";
import { CONTACT_STATUS, relDay, S, tasksFor } from "./state.js";
import { $, $$, cap, esc, fitBand, ic, safeUrl, tag } from "./ui.js";
import { bySlug, CTX, DATA, scores, ui } from "./data.js";
import { srTag, stageSelect, taskRow, tileFor, trackBtn } from "./parts.js";
import { fillGh, ghBlock } from "./pages/github.js";

export function renderPeek() {
  const s = bySlug.get(ui.peek);
  if (!s) return closePeek();
  const o = s.org,
    tracked = !!S.tracked[o.slug],
    mine = Object.keys(S.profile?.skills || {});
  const links = [
    ["Ideas page", o.ideas],
    ["Contributor guide", o.guide],
    ["Source code", o.source],
    ["Website", o.website],
    ["AI policy", o.ai],
  ].filter(([, u]) => safeUrl(u));
  const publicPage = `/orgs/${encodeURIComponent(o.slug)}`;
  const pkTab = (v, l, n) =>
    `<button class="tab ${ui.peekTab === v ? "on" : ""}" data-act="peek-tab" data-v="${v}">${l}${n ? ` <span class="faint">${n}</span>` : ""}</button>`;
  const contacts = S.contacts.filter((c) => c.slug === o.slug);
  const tasks = tasksFor(o.slug);
  const facts = [
    [`${Math.round(s.total)}`, `Fit, rank ${s.rank} of ${scores.length}`, "fit-" + fitBand(Math.round(s.total))],
    [`${o._past.length} of ${CTX.history.length}`, "Years in GSoC"],
    [Math.round(o._avg) || "–", "Projects a year"],
  ];
  let body = "";
  if (ui.peekTab === "overview") {
    const smax = Math.max(1, ...Object.values(o.slots));
    body = `<div class="pk-sec"><h3>Why it ranks here</h3><div class="breakdown">${Object.keys(WEIGHTS)
      .map(
        (k) =>
          `<span>${cap(k)} <span class="faint">${WEIGHTS[k] * 100}%</span></span><span class="meter wide"><i style="width:${s.parts[k] * 100}%"></i></span><span class="v">${Math.round(s.parts[k] * 100)}%</span>`,
      )
      .join("")}</div>
        <ul class="reasons" style="margin-top:var(--s-3)">${s.reasons.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
        ${[...s.ms, ...s.mi].some((t) => t.endsWith("*")) ? `<p class="xs" style="margin-top:6px">* seen only in past projects, so it counts partly.</p>` : ""}</div>
      ${o.description ? `<div class="pk-sec"><h3>About</h3><p class="clamp" data-act="unclamp" tabindex="0" role="button" aria-label="Show the full description">${esc(o.description)}</p></div>` : ""}
      <div class="pk-sec"><h3>Tech</h3><div class="tags">${o.rawTech
        .map((t) => {
          const c = normalize(t, DATA.aliases);
          if (c.some((y) => (S.profile?.avoid || []).some((k) => matchesTag(k, y)))) return tag("avoid: " + t, "red");
          return c.some((y) => mine.some((k) => matchesTag(k, y))) ? srTag("your skill", t, "blue") : tag(t);
        })
        .join("")}</div></div>
      <div class="pk-sec"><h3>Topics</h3><div class="tags">${[...o.topics, ...o.cats].map((t) => tag(t, s.mi.some((m) => matchesTag(m.replace(/\*$/, ""), t)) ? "purple" : "gray")).join("")}</div></div>
      <div class="pk-sec"><h3>Completed projects per year</h3><div class="years">${DATA.years
        .map((y) => {
          const on = o.years.includes(y),
            n = o.slots[y] || 0;
          return `<div class="${on ? "" : "off"}"><span>${on ? n : "–"}</span><i style="height:${on ? Math.max(4, (n / smax) * 100) : 3}%"></i><span>${y}</span></div>`;
        })
        .join("")}</div></div>
      ${
        o.recent.length
          ? `<div class="pk-sec"><h3>Recent projects</h3><div class="plist">${o.recent
              .map(
                (p) => `<div><span class="muted num">${p.y}</span>
        <span>${safeUrl(p.u) ? `<a class="link" href="${safeUrl(p.u)}" target="_blank" rel="noopener">${esc(p.t)}</a>` : esc(p.t)}</span><span class="muted">${esc(p.s || "")}</span></div>`,
              )
              .join("")}</div></div>`
          : ""
      }`;
  } else if (ui.peekTab === "plan") {
    body = tracked
      ? `<div class="pk-sec"><div class="section-head"><h3>Plan</h3><button class="btn btn-ghost btn-sm" data-act="new-task" data-slug="${esc(o.slug)}">${ic("plus")}Add step</button></div>
        <div class="tasks">${tasks.map((t) => taskRow(t, { org: false })).join("")}</div>
        <p class="xs faint" style="margin-top:var(--s-2)">Dates are worked backward from the GSoC ${DATA.targetYear} timeline. Ticking a step moves this organization forward in the tracker.</p></div>
      <div class="pk-sec"><h3>Notes</h3><textarea class="textarea" data-note="${esc(o.slug)}" placeholder="Issues to try, project ideas, things mentors said">${esc(S.notes[o.slug] || "")}</textarea></div>`
      : `<div class="empty"><h3>No plan yet</h3>Track this organization to get seven dated steps, from reading the guide to submitting your proposal.<br>${trackBtn(o.slug, "")}</div>`;
  } else if (ui.peekTab === "people") {
    const known = new Set(contacts.map((c) => c.name.toLowerCase()));
    const chan = Object.entries(o.contacts).filter(([, u]) => safeUrl(u));
    body = `<div class="pk-sec"><div class="section-head"><h3>Your contacts</h3><button class="btn btn-ghost btn-sm" data-act="new-contact" data-slug="${esc(o.slug)}">${ic("plus")}Add person</button></div>
        ${
          contacts.length
            ? `<div class="plist">${contacts
                .map((c) => {
                  const st = CONTACT_STATUS.find((x) => x.id === c.status) || CONTACT_STATUS[0];
                  return `<div style="grid-template-columns:minmax(0,1fr) auto auto"><span>${esc(c.name)}${c.role ? ` <span class="muted">· ${esc(c.role)}</span>` : ""}</span>${tag(st.label, st.color)}<span class="muted">${c.last ? relDay(c.last) : ""}</span></div>`;
                })
                .join("")}</div>`
            : `<p class="small">No one yet. Add people as you get in touch.</p>`
        }</div>
      ${chan.length ? `<div class="pk-sec"><h3>Where the community talks</h3><div class="row wrap">${chan.map(([k, u]) => `<a class="btn btn-sm" href="${safeUrl(u)}" target="_blank" rel="noopener">${k === "mailingList" ? "Mailing list" : cap(k)}${ic("ext")}</a>`).join("")}</div></div>` : ""}
      ${
        o.mentors.length
          ? `<div class="pk-sec"><h3>Recent mentors</h3><p class="small" style="margin-bottom:var(--s-2)">From the public GSoC archive. Introduce yourself in the public channel first.</p>
        <div class="plist">${o.mentors
          .map(
            (
              m,
            ) => `<div style="grid-template-columns:minmax(0,1fr) auto auto"><span>${esc(m.n)}</span><span class="muted">${m.c} project${m.c === 1 ? "" : "s"} · ${m.y}</span>
          ${known.has(m.n.toLowerCase()) ? `<span class="muted small">Added</span>` : `<button class="btn btn-ghost btn-sm" data-act="add-mentor" data-slug="${esc(o.slug)}" data-name="${esc(m.n)}">${ic("plus")}Add</button>`}</div>`,
          )
          .join("")}</div></div>`
          : ""
      }`;
  } else {
    body = `<div class="pk-sec">${ghBlock(o.slug)}</div>`;
  }
  $("#peek").innerHTML =
    `<div class="pk-bar"><button class="btn-icon" data-act="close" aria-label="Close">${ic("x")}</button><span class="spacer"></span>
      ${safeUrl(o.ideas) ? `<a class="btn btn-ghost btn-sm" href="${safeUrl(o.ideas)}" target="_blank" rel="noopener">Ideas page${ic("ext")}</a>` : ""}${trackBtn(o.slug, tracked ? "btn-sm" : "btn-sm btn-primary")}</div>
    <div class="pk-body"><div class="pk-head">${tileFor(o, "lg")}<div><h1>${esc(o.name)}</h1><p class="muted">${esc(o.tagline)}</p></div></div>
      <div class="facts">${facts.map(([v, l, c]) => `<div><b class="${c || ""}">${v}</b><span>${l}</span></div>`).join("")}</div>
      <dl class="props"><dt>Stage</dt><dd>${tracked ? stageSelect(o.slug) : `<span class="muted">Not tracked</span>`}</dd>
        <dt>In GSoC</dt><dd><div class="tags">${o.years.map((y) => tag(String(y), y === DATA.targetYear ? "green" : "gray")).join("")}</div></dd>
        <dt>Links</dt><dd><div class="row wrap" style="gap:var(--s-3)">${links.map(([l, u]) => `<a class="link small" href="${safeUrl(u)}" target="_blank" rel="noopener">${l}</a>`).join("")}<a class="link small" href="${publicPage}" target="_blank" rel="noopener">Shareable page</a></div></dd></dl>
      <div class="pk-tabs">${pkTab("overview", "Overview")}${pkTab("plan", "Plan", tasks.length ? `${tasks.filter((t) => t.done).length}/${tasks.length}` : "")}${pkTab("people", "People", contacts.length || "")}${pkTab("github", "GitHub")}</div>
      ${body}</div>`;
  if (ui.peekTab === "github") fillGh(o.slug);
}

export function openPeek(slug, tab = "overview") {
  if (!ui.peek) peekOpener = document.activeElement;
  ui.peek = slug;
  ui.peekTab = tab;
  $("#peek").classList.remove("still");
  renderPeek();
  if (!ui.peek) return;
  const panel = $("#peek");
  panel.inert = false;
  panel.classList.add("on");
  panel.setAttribute("aria-hidden", "false");
  ui.dockOff = false;
  dock();
  if (canDock()) return; // beside the list, focus stays where the person is
  $(".pk-bar .btn-icon", panel)?.focus({ preventScroll: true });
}

let peekOpener = null;

/** On a wide screen, Discover's list shows the details beside it instead of over it. */
export const canDock = () =>
  location.pathname === "/discover" && ui.discover === "list" && matchMedia("(min-width: 1200px)").matches;

function dock() {
  const beside = !!ui.peek && canDock(),
    panel = $("#peek");
  document.body.classList.toggle("docked", beside);
  $("#scrim").classList.toggle("on", !!ui.peek && !beside);
  panel.setAttribute("role", beside ? "region" : "dialog");
  if (beside) panel.removeAttribute("aria-modal");
  else panel.setAttribute("aria-modal", "true");
  for (const c of $$(".jcard")) {
    const on = beside && c.dataset.slug === ui.peek;
    c.classList.toggle("on", on);
    if (on) c.setAttribute("aria-current", "true");
    else c.removeAttribute("aria-current");
  }
}

/** After the list is drawn: keep an organization from it open beside it. */
export function dockFirst(slugs) {
  if (!canDock()) {
    if (document.body.classList.contains("docked")) closePeek();
    return;
  }
  if (ui.peek && !slugs.includes(ui.peek)) closePeek();
  if (!ui.peek && !ui.dockOff && slugs.length) openPeek(slugs[0]);
  else dock();
}

export function closePeek() {
  const was = ui.peek;
  ui.peek = null;
  $("#peek").classList.remove("on");
  dock();
  $("#peek").setAttribute("aria-hidden", "true");
  $("#peek").inert = true;
  if (was && peekOpener?.isConnected) peekOpener.focus({ preventScroll: true });
  peekOpener = null;
}
