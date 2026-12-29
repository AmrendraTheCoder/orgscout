// The data the whole app shares: organizations, scores, dates, and what the person is looking at.
// Other files read these directly. To change one, use its setter here.

import { emptyProfile, prepare, rank } from "./scoring.js";
import { daysBetween, fromIso, iso, S, today } from "./state.js";

/** Everything in web/data/orgscout.json, and the same data prepared for scoring. Set once, at boot. */
export let DATA, CTX;

export function setData(data) {
  DATA = data;
  CTX = prepare(DATA);
}

/** Every organization scored for this person, best first, and the same by slug. */
export let scores = [],
  bySlug = new Map();

/** The profile being edited on the Profile page, or null. */
export let draft = null;

export function setDraft(profile) {
  draft = profile;
}

/** What the person is looking at: filters, open tabs, messages. Forgotten on reload. */
export const ui = {
  q: "",
  cat: "",
  minYears: 0,
  sort: "fit",
  limit: 50,
  discover: "list",
  quick: [], // the quick filters switched on in Discover
  dockOff: false, // closed the details beside the list, so keep it closed until one is opened
  tracker: "board",
  plan: "season",
  cal: "month",
  month: null,
  outreach: "people",
  tplOrg: "",
  peek: null,
  peekTab: "overview",
  ghError: "",
  aiError: "",
  resumeError: "",
  resumeBusy: false,
  resumeAi: false,
};

export const hasProfile = () =>
  !!S.profile && (Object.keys(S.profile.skills).length > 0 || S.profile.interests.length > 0);

export const trackedSlugs = () => Object.keys(S.tracked).filter((s) => bySlug.has(s));

export function recompute() {
  scores = rank(CTX, S.profile || emptyProfile());
  bySlug = new Map(scores.map((s, i) => [s.org.slug, { ...s, rank: i + 1 }]));
}

export const milestones = () =>
  DATA.milestones
    .filter((m) => !/\((small|medium|large) project\)/.test(m.label))
    .map((m) => {
      const d = fromIso(m.at.slice(0, 10));
      return { label: m.label, date: d, iso: iso(d), days: daysBetween(today(), d), time: `${m.at.slice(11, 16)} UTC` };
    });

export const nextMilestone = () => milestones().find((m) => m.days >= 0);

export const inDays = (n) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

export const fmt = (d, o = { day: "numeric", month: "short" }) => d.toLocaleDateString("en-GB", o);

export const orgName = (slug) => bySlug.get(slug)?.org.name || "";

export function events() {
  const ev = milestones().map((m) => ({ date: m.iso, title: m.label, kind: "ms" }));
  for (const t of S.tasks) if (t.due) ev.push({ date: t.due, title: t.title, kind: "task", task: t });
  return ev.sort((a, b) => a.date.localeCompare(b.date) || (a.kind === "ms" ? -1 : 1));
}

export function topTags(kind) {
  const count = new Map();
  for (const o of DATA.orgs)
    for (const t of kind === "tech" ? o.tech : [...o.topics, ...o.cats]) count.set(t, (count.get(t) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map((t) => t[0]);
}
