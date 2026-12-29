// Discover: every organization ranked, with search and filters.

import { $, cap, esc, fit, tag } from "../ui.js";
import { bySlug, DATA, scores, ui } from "../data.js";
import { pageIcon, tabs, trackBtn, whyTags } from "../parts.js";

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
  if (ui.sort === "reliable")
    list = [...list].sort((a, b) => b.parts.reliability - a.parts.reliability || b.total - a.total);
  if (ui.sort === "capacity") list = [...list].sort((a, b) => b.org._avg - a.org._avg);
  if (ui.sort === "name") list = [...list].sort((a, b) => a.org.name.localeCompare(b.org.name));
  return list;
}

export function viewDiscover() {
  const cats = [...new Set(DATA.orgs.flatMap((o) => o.cats))].sort();
  const opt = (v, l, cur) =>
    `<option value="${esc(v)}" ${String(cur) === String(v) ? "selected" : ""}>${esc(l)}</option>`;
  return `<div class="page-head">${pageIcon("discover")}<h1>Discover</h1><p>${
    DATA.targetAnnounced
      ? `Organizations accepted for GSoC ${DATA.targetYear}, ranked for you.`
      : `GSoC ${DATA.targetYear} organizations are not announced yet, so this ranks every organization from ${DATA.years[0]} to ${DATA.years.at(-1)}.`
  }</p></div>
    <div class="page-tools">${tabs("discover", [
      ["table", "Table", "table"],
      ["gallery", "Gallery", "grid"],
    ])}<span class="spacer"></span>
      <select class="select" data-change="cat" aria-label="Category">${opt("", "All categories", ui.cat)}${cats.map((c) => opt(c, cap(c), ui.cat)).join("")}</select>
      <select class="select" data-change="minYears" aria-label="History">${opt(0, "Any history", ui.minYears)}${opt(3, "3+ years in GSoC", ui.minYears)}${opt(5, "5 years in GSoC", ui.minYears)}</select>
      <select class="select" data-change="sort" aria-label="Sort">${opt("fit", "Sort: best fit", ui.sort)}${opt("reliable", "Sort: most reliable", ui.sort)}${opt("capacity", "Sort: most projects", ui.sort)}${opt("name", "Sort: A to Z", ui.sort)}</select>
    </div>
    <div class="legend" style="margin-bottom:var(--s-3)"><span>Fit:</span>${[
      ["strong", "70+ strong"],
      ["good", "50–69 good"],
      ["partial", "35–49 partial"],
      ["weak", "below 35 weak"],
    ]
      .map(([c, l]) => `<span><span class="meter ${c}" style="width:22px"><i style="width:100%"></i></span>${l}</span>`)
      .join("")}
      <span>${tag("your skill", "blue")}</span><span>${tag("your interest", "purple")}</span></div>
    <div id="discover-body"></div>`;
}

export function renderDiscoverBody() {
  const el = $("#discover-body");
  if (!el) return;
  const list = filtered(),
    shown = list.slice(0, ui.limit);
  if (!list.length) {
    el.innerHTML = `<div class="empty"><h3>No organizations match</h3>Try another search or clear the filters.<br><button class="btn" data-act="clear">Clear filters</button></div>`;
    return;
  }
  const more =
    list.length > ui.limit
      ? `<div style="padding:var(--s-4) 0;text-align:center"><button class="btn" data-act="more">Show ${Math.min(50, list.length - ui.limit)} more</button></div>`
      : "";
  const count = `<p class="small muted" style="margin-bottom:var(--s-2)">${list.length} organization${list.length === 1 ? "" : "s"}</p>`;
  if (ui.discover === "gallery") {
    el.innerHTML =
      count +
      `<div class="gallery">${shown
        .map(
          (s) => `<article class="card gcard" data-act="open" data-slug="${esc(s.org.slug)}" tabindex="0">
      <div class="row"><h3 class="truncate">${esc(s.org.name)}</h3><span class="spacer"></span>${fit(s.total)}</div>
      <p>${esc(s.org.tagline)}</p><div class="tags">${
        whyTags(s) ||
        s.org.rawTech
          .slice(0, 3)
          .map((t) => tag(t))
          .join("")
      }</div>
      <div class="row small muted"><span class="truncate">${s.org._past.length} yr · ~${Math.round(s.org._avg)} projects/yr</span><span class="spacer"></span>${trackBtn(s.org.slug)}</div></article>`,
        )
        .join("")}</div>` +
      more;
    return;
  }
  el.innerHTML =
    count +
    `<div class="tbl-wrap panel"><table class="tbl"><thead><tr><th class="t-num hide-sm">#</th><th>Organization</th><th>Fit</th><th class="hide-md">Why</th><th class="t-num hide-sm">Years</th><th class="t-num hide-sm">Projects/yr</th><th></th></tr></thead>
    <tbody>${shown
      .map(
        (s) => `<tr class="click" tabindex="0" data-act="open" data-slug="${esc(s.org.slug)}">
      <td class="t-num faint hide-sm">${bySlug.get(s.org.slug).rank}</td>
      <td><div class="t-main truncate" style="max-width:560px">${esc(s.org.name)}${s.confirmed ? " " + tag(String(DATA.targetYear), "green") : ""}</div><div class="t-sub truncate" style="max-width:560px">${esc(s.org.tagline)}</div></td>
      <td>${fit(s.total)}</td><td class="hide-md"><div class="tags">${whyTags(s, 4)}</div></td>
      <td class="t-num muted hide-sm">${s.org._past.length}</td><td class="t-num muted hide-sm">${Math.round(s.org._avg) || "–"}</td>
      <td style="text-align:right">${trackBtn(s.org.slug)}</td></tr>`,
      )
      .join("")}</tbody></table></div>` +
    more;
}
