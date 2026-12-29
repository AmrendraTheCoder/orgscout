// The GSoC year in six phases, worked out from the published dates.

import { daysBetween, today } from "./state.js";
import { esc } from "./ui.js";
import { inDays, milestones } from "./data.js";

// The season in six phases. Each runs from one published milestone to the next.
const PHASES = [
  [
    "prepare",
    "Prepare",
    /Program Announce/i,
    /Accepted Orgs Announced/i,
    "This year's org list is not out yet, so work from history: orgs that came back most years are the safest bets.",
    [
      "Shortlist three to five orgs and mark two as targets",
      "Build one target's project on your machine and run its tests",
      "Get a first small pull request merged",
    ],
  ],
  [
    "explore",
    "Explore and contribute",
    /Accepted Orgs Announced/i,
    /Contributor Proposals Open/i,
    "Accepted orgs and their idea lists are public. This is when mentors notice who shows up.",
    [
      "Check your targets were accepted and replace any that were not",
      "Pick one or two ideas from each target's ideas list",
      "Discuss your idea in the org's public channel before writing it up",
    ],
  ],
  [
    "apply",
    "Apply",
    /Contributor Proposals Open/i,
    /Proposal Deadline/i,
    "The proposal window. Mentors can only give feedback on drafts they see early.",
    [
      "Share a draft with mentors in the first week",
      "Follow the org's own template exactly",
      "Submit a day early: the deadline is not extended",
    ],
  ],
  [
    "wait",
    "Review period",
    /Proposal Deadline/i,
    /Accepted Projects Announced/i,
    "Orgs rank proposals. Staying active is the only thing that still helps.",
    ["Keep contributing at the same pace", "Answer mentors' questions quickly", "Do not ask where your proposal ranks"],
  ],
  [
    "bonding",
    "Community bonding",
    /Accepted Projects Announced/i,
    /Project Work Period Start/i,
    "If you are accepted, get to know your mentors and settle how you will work together.",
    [
      "Agree on a weekly check-in and where updates go",
      "Tighten the timeline with your mentor",
      "Finish your environment setup before coding starts",
    ],
  ],
  [
    "coding",
    "Coding",
    /Project Work Period Start/i,
    /Program End/i,
    "The project itself, with a midterm and a final evaluation.",
    [
      "Post a short progress update every week",
      "Raise blockers early and in public",
      "Submit both evaluations before their deadlines",
    ],
  ],
];

export function phases() {
  const ms = milestones(),
    at = (re) => ms.find((m) => re.test(m.label))?.date,
    now = today();
  return PHASES.map(([id, name, a, b, focus, moves]) => ({ id, name, focus, moves, from: at(a), to: at(b) }))
    .filter((p) => p.from && p.to && p.to > p.from)
    .map((p) => ({
      ...p,
      len: daysBetween(p.from, p.to),
      left: daysBetween(now, p.to),
      starts: daysBetween(now, p.from),
      state: now >= p.to ? "done" : now >= p.from ? "now" : "next",
    }));
}

export const currentPhase = () => {
  const ps = phases();
  return ps.find((p) => p.state === "now") || ps.find((p) => p.state === "next") || null;
};

/** The season at a glance: the current phase, how long it lasts, and what comes next. */
export const seasonBar = (
  ps,
) => `<div class="season" role="img" aria-label="${esc(ps.map((p) => `${p.name}: ${p.state === "done" ? "finished" : p.state === "now" ? `${p.left} days left` : `starts ${inDays(p.starts)}`}`).join(". "))}" style="grid-template-columns:${ps.map((p) => `minmax(18px, ${p.len}fr)`).join(" ")}">
  ${ps.map((p) => `<div class="seg ${p.state}" title="${esc(p.name)}"><i style="width:${p.state === "done" ? 100 : p.state === "now" ? Math.max(4, Math.round((100 * (p.len - p.left)) / p.len)) : 0}%"></i></div>`).join("")}</div>`;
