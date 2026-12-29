// Tracker: the organizations a person follows, as a board or a table.

import { orgColor, relDay, S, STAGES } from "../state.js";
import { esc, fit, ic, tag } from "../ui.js";
import { bySlug, trackedSlugs, ui } from "../data.js";
import { pageIcon, progress, stageSelect, tabs } from "../parts.js";
import { contributionsHtml } from "./contributions.js";

export function viewTracker() {
  const tr = trackedSlugs().sort((a, b) => bySlug.get(a).rank - bySlug.get(b).rank);
  const head = `<div class="page-head">${pageIcon("tracker")}<h1>Tracker</h1><p>Each organization you track moves through six stages. Ticking a plan step moves it forward, or drag a card yourself.</p></div>`;
  if (!tr.length)
    return (
      head +
      `<div class="card empty"><h3>You are not tracking any organizations</h3>Pick two or three that fit and track them. Each gets a dated plan.<br><a class="btn btn-primary" href="/discover">Find organizations</a></div>`
    );
  const tools = `<div class="page-tools">${tabs("tracker", [
    ["board", "Board", "tracker"],
    ["table", "Table", "table"],
    ["contributions", "Contributions", "github"],
  ])}<span class="spacer"></span>
    ${ui.tracker === "contributions" ? `<button class="btn btn-sm" data-act="new-contrib">${ic("plus")}Log a contribution</button>` : `<a class="btn btn-sm" href="/discover">${ic("plus")}Add organization</a>`}</div>`;
  if (ui.tracker === "contributions") return head + tools + contributionsHtml(tr);
  if (ui.tracker === "table") {
    return (
      head +
      tools +
      `<div class="tbl-wrap panel"><table class="tbl"><thead><tr><th>Organization</th><th>Stage</th><th>Fit</th><th>Progress</th><th class="hide-sm">Next step</th><th class="hide-sm">Due</th><th class="t-num hide-md">People</th></tr></thead><tbody>${tr
        .map((slug) => {
          const s = bySlug.get(slug),
            p = progress(slug);
          return `<tr class="click" tabindex="0" data-act="open" data-slug="${esc(slug)}" data-tab="plan"><td class="t-main"><span class="row"><span class="dot" style="background:var(--tag-${orgColor(slug)})"></span>${esc(s.org.name)}</span></td><td>${stageSelect(slug)}</td><td>${fit(s.total)}</td>
        <td><span class="meter"><i style="width:${p.all ? (p.done / p.all) * 100 : 0}%"></i></span> <span class="small muted num">${p.done}/${p.all}</span></td>
        <td class="hide-sm truncate" style="max-width:420px">${p.next ? esc(p.next.title) : `<span class="muted">All done</span>`}</td>
        <td class="hide-sm muted">${p.next?.due ? relDay(p.next.due) : ""}</td><td class="t-num muted hide-md">${S.contacts.filter((c) => c.slug === slug).length || "–"}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    );
  }
  return (
    head +
    tools +
    `<div class="board">${STAGES.map((st) => {
      const list = tr.filter((s) => S.tracked[s].stage === st.id);
      return `<div class="col" data-stage="${esc(st.id)}" data-color="${st.color}" style="--c-bg:var(--tag-${st.color}-bg)"><div class="col-head">${tag(st.label, st.color)}<span class="n num">${list.length}</span></div>
      ${
        list
          .map((slug) => {
            const s = bySlug.get(slug),
              p = progress(slug);
            return `<article class="card kcard" style="--c:var(--tag-${orgColor(slug)})" draggable="true" data-act="open" data-slug="${esc(slug)}" data-tab="plan" tabindex="0">
          <div class="row"><span class="dot"></span><h3 class="truncate">${esc(s.org.name)}</h3></div>
          <div class="row">${fit(s.total)}<span class="spacer"></span><span class="xs muted num">${p.done}/${p.all} steps</span></div>
          ${p.next ? `<div class="k-next truncate">${esc(p.next.title)}${p.next.due ? ` · ${relDay(p.next.due)}` : ""}</div>` : ""}</article>`;
          })
          .join("") || `<div class="col-empty">No organizations</div>`
      }</div>`;
    }).join("")}</div>`
  );
}
