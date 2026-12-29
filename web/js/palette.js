// Quick jump: Cmd/Ctrl+K, type a few letters, press Enter.

import { orgColor, S } from "./state.js";
import { $, esc, ic } from "./ui.js";
import { bySlug, DATA, scores, trackedSlugs } from "./data.js";
import { SECTION } from "./parts.js";
import { NAV } from "./shell.js";
import { go } from "./router.js";
import { openPeek } from "./peek.js";

export const pal = { items: [], index: 0 };

function paletteItems(q) {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (text) => words.every((w) => text.toLowerCase().includes(w));
  const pages = [
    ...NAV.map(([k, label, icon]) => ({ kind: "page", label, icon, path: "/" + k, color: SECTION[k] })),
    { kind: "page", label: "Profile", icon: "user", path: "/profile", color: SECTION.profile },
    { kind: "page", label: "How GSoC works", icon: "book", path: "/how-gsoc-works", color: "gray", full: true },
    { kind: "page", label: "All organizations (public list)", icon: "list", path: "/orgs", color: "gray", full: true },
  ].filter((p) => hit(p.label));
  const pool = words.length
    ? scores.filter((s) => hit(`${s.org.name} ${s.org.slug} ${s.org.tech.join(" ")}`))
    : trackedSlugs().map((s) => bySlug.get(s));
  const orgs = pool
    .slice(0, 7)
    .map((s) => ({
      kind: "org",
      label: s.org.name,
      slug: s.org.slug,
      sub: `fit ${Math.round(s.total)}`,
      color: S.tracked[s.org.slug] ? orgColor(s.org.slug) : "gray",
    }));
  return [...pages, ...orgs];
}

export function renderPalette() {
  const q = $("#pal-q").value;
  pal.items = paletteItems(q);
  pal.index = Math.min(pal.index, Math.max(0, pal.items.length - 1));
  const row = (
    it,
    i,
  ) => `<button class="pal-item ${i === pal.index ? "on" : ""}" role="option" aria-selected="${i === pal.index}" data-act="pal-go" data-i="${i}">
    ${it.kind === "page" ? `<span style="color:var(--tag-${it.color});display:flex">${ic(it.icon)}</span>` : `<span class="dot" style="background:var(--tag-${it.color})"></span>`}
    <span class="truncate">${esc(it.label)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ""}</button>`;
  const pages = pal.items.filter((x) => x.kind === "page"),
    orgs = pal.items.filter((x) => x.kind === "org");
  $("#pal-list").innerHTML = pal.items.length
    ? (pages.length
        ? `<div class="pal-group">Pages</div>${pages.map((it) => row(it, pal.items.indexOf(it))).join("")}`
        : "") +
      (orgs.length
        ? `<div class="pal-group">${q.trim() ? "Organizations" : "Tracking"}</div>${orgs.map((it) => row(it, pal.items.indexOf(it))).join("")}`
        : "")
    : `<div class="pal-empty">Nothing matches “${esc(q)}”.</div>`;
  $(".pal-item.on")?.scrollIntoView({ block: "nearest" });
}

export function openPalette() {
  const d = $("#pal");
  if (d.open || !DATA) return;
  d.innerHTML = `<div class="pal-input">${ic("discover")}<input id="pal-q" placeholder="Jump to a page or an organization" autocomplete="off" aria-label="Quick jump" aria-controls="pal-list"><span class="kbd">esc</span></div>
    <div class="pal-list" id="pal-list" role="listbox"></div>`;
  pal.index = 0;
  d.showModal();
  renderPalette();
  $("#pal-q").focus();
}

export function paletteGo(i) {
  const it = pal.items[i];
  if (!it) return;
  $("#pal").close();
  if (it.kind === "org") openPeek(it.slug);
  else if (it.full) location.href = it.path;
  else if (it.path !== location.pathname) go(it.path);
}
