// The frame around every page: sidebar, top bar, and the phone's tab bar with its "More" sheet.

import { orgColor, S } from "./state.js";
import { account, syncEnabled } from "./sync.js";
import { $, esc, ic, LOGO, themePicker } from "./ui.js";
import { DATA, fmt, inDays, nextMilestone, orgName, trackedSlugs, ui } from "./data.js";
import { SECTION } from "./parts.js";
import { go, route } from "./router.js";
import { renderDiscoverBody } from "./pages/discover.js";
import { SYNC_LABEL } from "./pages/account.js";

export const NAV = [
  ["home", "Home", "home"],
  ["plan", "Game plan", "plan"],
  ["discover", "Discover", "discover"],
  ["tracker", "Tracker", "tracker"],
  ["proposals", "Proposals", "doc"],
  ["calendar", "Calendar", "calendar"],
  ["outreach", "Outreach", "people"],
  ["github", "GitHub", "github"],
  ["assistant", "Assistant", "chat"],
];

// On a phone the tab bar holds four pages; the rest sit behind "More".
const NAV_GROUP = { tracker: "Your work", outreach: "Community" }; // a small heading above these items

// a small heading above these items
const PRIMARY = NAV.filter(([k]) => ["home", "plan", "discover", "tracker"].includes(k));

const MORE = NAV.filter(([k]) => !PRIMARY.some(([p]) => p === k));

export const PAGE_NAMES = {
  home: "Home",
  plan: "Game plan",
  discover: "Discover",
  tracker: "Tracker",
  calendar: "Calendar",
  outreach: "Outreach",
  github: "GitHub",
  assistant: "Assistant",
  proposals: "Proposals",
  profile: "Profile",
};

export function ensureShell() {
  if ($(".app")) return;
  $("#app").innerHTML = `<div class="app">
    <aside class="sidebar" id="sidebar"></aside>
    <main class="main">
      <header class="topbar">
        <div class="crumbs"><span class="hide-sm">OrgScout</span><span class="hide-sm faint">/</span><b id="crumb"></b></div>
        <span class="spacer"></span>
        <label class="search">${ic("discover")}<input id="q" type="search" placeholder="Search organizations" autocomplete="off" aria-label="Search organizations"><span class="kbd hide-sm">/</span></label>
        <button class="btn btn-sm" data-act="new-task">${ic("plus")}<span class="hide-sm">New task</span></button>
      </header>
      <div class="page" id="view"></div>
    </main>
    <nav class="tabbar" id="tabbar" aria-label="Main"></nav></div>`;
  let typing;
  $("#q").addEventListener("input", (e) => {
    ui.q = e.target.value;
    ui.limit = 50;
    clearTimeout(typing); // redraw once typing pauses, not on every letter
    typing = setTimeout(() => {
      if (route() !== "discover") go("/discover");
      else renderDiscoverBody();
    }, 120);
  });
}

const user_sync = () =>
  !syncEnabled
    ? ""
    : account.phase === "signed-out"
      ? `<span class="count">Sign in</span>`
      : `<span class="count" title="${SYNC_LABEL[account.phase]}"><span class="sync-dot ${account.phase}"></span><span class="sr-only">${SYNC_LABEL[account.phase]}</span></span>`;

export function renderSidebar(r) {
  const next = nextMilestone();
  const name = (S.profile?.name || "").trim();
  const tr = trackedSlugs();
  $("#sidebar").innerHTML = `
    <a class="sb-ws" href="/welcome">${LOGO}OrgScout<small>GSoC ${DATA.targetYear}</small></a>
    <button class="sb-item sb-jump" data-act="palette">${ic("discover")}<span>Quick jump</span><span class="count kbd">${/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K"}</span></button>
    <nav class="sb-nav" aria-label="Main">${NAV.map(
      ([k, label, icon]) =>
        `${NAV_GROUP[k] ? `<div class="sb-group">${NAV_GROUP[k]}</div>` : ""}<a class="sb-item ${r === k ? "on" : ""}" href="/${k}"><span style="color:var(--tag-${SECTION[k]});display:flex">${ic(icon)}</span><span>${label}</span>${k === "tracker" && tr.length ? `<span class="count">${tr.length}</span>` : ""}${k === "proposals" && S.proposals.length ? `<span class="count">${S.proposals.length}</span>` : ""}</a>`,
    ).join("")}
      <a class="sb-item" href="/how-gsoc-works"><span style="color:var(--tag-gray);display:flex">${ic("book")}</span><span>How GSoC works</span></a></nav>
    <div class="sb-tracked">${tr.length ? `<div class="sb-label">Tracking</div>` : ""}
      ${tr.map((slug) => `<button class="sb-item" data-act="open" data-slug="${esc(slug)}"><span class="dot" style="background:var(--tag-${orgColor(slug)})"></span><span class="truncate">${esc(orgName(slug))}</span></button>`).join("")}</div>
    <div class="sb-foot">
      ${next ? `<div class="sb-next"><span class="muted">${esc(next.label)}</span><b>${next.days} day${next.days === 1 ? "" : "s"}</b><span class="faint">${fmt(next.date, { weekday: "short", day: "numeric", month: "short" })}</span></div>` : ""}
      <a class="sb-item ${r === "profile" ? "on" : ""}" href="/profile"><span class="avatar">${esc((name[0] || "?").toUpperCase())}</span><span class="truncate">${esc(name || "Set up profile")}</span>${user_sync()}</a>
      ${themePicker()}
    </div>`;
}

/** The phone's "More" sheet: every page that is not on the tab bar. */
export function openMore() {
  const d = $("#dlg"),
    next = nextMilestone(),
    r = route();
  d.classList.add("sheet");
  d.innerHTML = `<div class="sheet-body"><div class="sheet-grip"></div>
    ${next ? `<div class="sheet-next"><span class="muted">${esc(next.label)}</span><b>${inDays(next.days)}</b></div>` : ""}
    <nav class="sheet-list" aria-label="More pages">${MORE.map(
      ([k, label, icon]) =>
        `<a class="sheet-item ${r === k ? "on" : ""}" href="/${k}"><span class="si-ic" style="background:var(--tag-${SECTION[k]}-bg);color:var(--tag-${SECTION[k]})">${ic(icon)}</span>${label}</a>`,
    ).join("")}
      <a class="sheet-item ${r === "profile" ? "on" : ""}" href="/profile"><span class="si-ic" style="background:var(--tag-gray-bg);color:var(--tag-gray)">${ic("user")}</span>Profile</a>
      <a class="sheet-item" href="/how-gsoc-works"><span class="si-ic" style="background:var(--tag-gray-bg);color:var(--tag-gray)">${ic("book")}</span>How GSoC works</a></nav>
    <div class="sheet-theme"><span class="muted">Theme</span>${themePicker()}</div></div>`;
  d.showModal();
}

export function renderTabbar(r) {
  const inMore = MORE.some(([k]) => k === r) || r === "profile";
  $("#tabbar").innerHTML =
    PRIMARY.map(
      ([k, label, icon]) =>
        `<a class="tb-item ${r === k ? "on" : ""}" href="/${k}" ${r === k ? 'aria-current="page"' : ""}>${ic(icon)}<span>${label === "Game plan" ? "Plan" : label}</span></a>`,
    ).join("") +
    `<button class="tb-item ${inMore ? "on" : ""}" data-act="more-sheet" aria-haspopup="dialog">${ic("more")}<span>More</span></button>`;
}
