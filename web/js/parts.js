// Small pieces of HTML used on more than one page. Each takes data and returns a string.

import { iso, orgColor, relDay, S, stageOf, STAGES, tasksFor, today } from "./state.js";
import { esc, ic, orgTile, tag } from "./ui.js";
import { bySlug, orgName, ui } from "./data.js";

// One colour per section, used for its sidebar icon and page icon.
export const SECTION = {
  home: "gray",
  plan: "orange",
  discover: "blue",
  tracker: "purple",
  calendar: "red",
  outreach: "green",
  github: "brown",
  assistant: "pink",
  proposals: "yellow",
  profile: "gray",
};

const ICON = {
  home: "home",
  plan: "plan",
  discover: "discover",
  tracker: "tracker",
  calendar: "calendar",
  outreach: "people",
  github: "github",
  assistant: "chat",
  proposals: "doc",
  profile: "user",
};

export const pageIcon = (r) =>
  `<div class="page-icon" style="background:var(--tag-${SECTION[r]}-bg);color:var(--tag-${SECTION[r]})">${ic(ICON[r])}</div>`;

export const orgTag = (slug, tab = "plan") =>
  `<button class="tag tag-${orgColor(slug)}" data-act="open" data-slug="${esc(slug)}" data-tab="${tab}">${esc(orgName(slug))}</button>`;

export const trackBtn = (slug, cls = "btn-sm") =>
  S.tracked[slug]
    ? `<button class="btn btn-ghost ${cls}" data-act="untrack" data-slug="${esc(slug)}">${ic("check")}Tracking</button>`
    : `<button class="btn ${cls}" data-act="track" data-slug="${esc(slug)}">${ic("plus")}Track</button>`;

export function taskRow(t, { org = true } = {}) {
  const late = !t.done && t.due && t.due < iso(today());
  return `<div class="task ${t.done ? "done" : ""}">
    <input type="checkbox" class="check" data-task="${esc(t.id)}" ${t.done ? "checked" : ""} aria-label="Done: ${esc(t.title)}">
    <span class="t-title truncate">${esc(t.title)}${
      org && t.slug && bySlug.has(t.slug) ? ` ${orgTag(t.slug)}` : ""
    }</span>
    <span class="due ${late ? "late" : ""}">${t.due ? relDay(t.due) : ""}</span>
    <button class="btn-icon del" data-act="task-del" data-id="${esc(t.id)}" aria-label="Delete task">${ic("trash")}</button>
  </div>`;
}

export const srTag = (label, text, color) =>
  `<span class="tag tag-${color}"><span class="sr-only">${label}: </span>${esc(text)}</span>`;

export const whyTags = (s, n = 4) => {
  const all = [
    ...s.ms.map((t) => srTag("your skill", t, "blue")),
    ...s.mi.map((t) => srTag("your interest", t, "purple")),
  ];
  return (
    all.slice(0, n).join("") +
    (all.length > n
      ? `<span class="tag" title="${esc([...s.ms, ...s.mi].slice(n).join(", "))}">+${all.length - n}</span>`
      : "")
  );
};

/** An organization's tile in its own colour, or gray when it is not tracked. */
export const tileFor = (o, cls) => orgTile(o.name, S.tracked[o.slug] ? orgColor(o.slug) : "gray", cls);

export const stageTag = (slug) => {
  const st = stageOf(S.tracked[slug]?.stage);
  return tag(st.label, st.color);
};

export const stageSelect = (slug) =>
  `<select class="select select-inline" data-change="stage" data-slug="${esc(slug)}" aria-label="Stage of ${esc(orgName(slug))}">${STAGES.map(
    (st) => `<option value="${esc(st.id)}" ${S.tracked[slug].stage === st.id ? "selected" : ""}>${st.label}</option>`,
  ).join("")}</select>`;

export const progress = (slug) => {
  const t = tasksFor(slug);
  return { done: t.filter((x) => x.done).length, all: t.length, next: t.find((x) => !x.done) };
};

export const tabs = (key, items) =>
  `<div class="tabs" role="tablist">${items
    .map(
      ([v, label, icon]) =>
        `<button class="tab ${ui[key] === v ? "on" : ""}" role="tab" aria-selected="${ui[key] === v}" data-act="view" data-key="${key}" data-v="${v}">${icon ? ic(icon) : ""}${label}</button>`,
    )
    .join("")}</div>`;
