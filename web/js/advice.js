// Advice about one organization: is it a good target, and how prepared is this person?

import { roundEven } from "./scoring.js";
import { decided, PROPOSAL_STATUS, relDay, S } from "./state.js";
import { cachedGithub, ghUser, loadGithub, parseSource } from "./github.js";
import { cap } from "./ui.js";
import { bySlug, CTX, hasProfile } from "./data.js";
import { progress } from "./parts.js";
import { refresh, route } from "./router.js";
import { contribLoading } from "./pages/contributions.js";
import { syncPullRequests } from "./pages/github.js";

export const picks = (kind) => decided(kind).filter((s) => bySlug.has(s) && (kind === "skip" || S.tracked[s]));

/** Your own pull request counts at an org, from the GitHub cache. Loads them in the background the first time. */
export function mineFor(slug, { load = false } = {}) {
  const u = ghUser(),
    src = parseSource(bySlug.get(slug).org.source);
  if (!src) return null;
  const hit = cachedGithub(src);
  if (load && !hit && u && !u.invalid && !contribLoading.has(slug)) {
    contribLoading.add(slug);
    loadGithub(src).then(
      (d) => {
        syncPullRequests(slug, d);
        if (route() === "plan") refresh();
      },
      () => {},
    );
  }
  return hit?.mine || null;
}

/** A suggestion for one org, with its reason. The person's own decision always wins over it. */
export function advise(s) {
  const o = s.org,
    yrs = o._past.length,
    all = CTX.history.length,
    avg = roundEven(o._avg || 0),
    gh = mineFor(o.slug);
  const back = `in GSoC ${yrs} of the last ${all} years`;
  if (s.avoided.length) return ["Skip", "gray", `Built on ${s.avoided.join(", ")}, which you avoid`];
  if (gh?.merged)
    return [
      "Strong target",
      "green",
      `You already have ${gh.merged} merged pull request${gh.merged === 1 ? "" : "s"} here`,
    ];
  if (yrs <= 1) return ["Risky", "orange", `Only ${back}, so it may not return`];
  if (!hasProfile())
    return yrs >= all - 1
      ? ["Reliable", "blue", `${cap(back)}. Add your skills to see if it fits you`]
      : ["Unknown fit", "gray", "Add your skills to see if it fits you"];
  if (s.total < 35) return ["Skip", "gray", "Little overlap with your skills and interests"];
  if (s.total >= 65 && yrs >= all - 1) return ["Strong target", "green", `Strong fit and ${back}`];
  if (s.total >= 50 && o._n && avg <= 2)
    return ["Backup", "yellow", `Good fit, but it takes about ${Math.max(1, avg)} project${avg > 1 ? "s" : ""} a year`];
  if (s.total >= 50) return ["Good target", "blue", `Good fit and ${back}`];
  return ["Backup", "yellow", `Partial fit, ${back}`];
}

/** How prepared you are at one org, from what the workspace and GitHub already know. Not a chance of selection. */
export function readiness(slug) {
  const p = progress(slug),
    gh = mineFor(slug, { load: true }),
    logged = S.contribs.filter((c) => c.slug === slug).length;
  const people = S.contacts.filter((c) => c.slug === slug),
    replied = people.filter((c) => c.status === "replied").length,
    reached = people.filter((c) => c.status !== "todo").length;
  const idx = (x) => PROPOSAL_STATUS.findIndex((st) => st.id === x.status);
  const prop = S.proposals.filter((x) => x.slug === slug).sort((a, b) => idx(b) - idx(a))[0];
  const u = ghUser(),
    connected = !!u && !u.invalid;
  const leaves = [
    {
      k: "plan",
      name: "Plan",
      w: 0.25,
      v: p.all ? p.done / p.all : 0,
      tab: "plan",
      text: p.all
        ? `${p.done} of ${p.all} steps done${p.next ? ` · next: ${p.next.title}${p.next.due ? ` (${relDay(p.next.due)})` : ""}` : ""}`
        : "No plan steps",
    },
    {
      k: "code",
      name: "Code",
      w: 0.35,
      v: gh?.merged ? 1 : gh?.open || logged ? 0.5 : 0,
      tab: "github",
      text: gh
        ? `${gh.merged} merged, ${gh.open} open pull request${gh.open === 1 ? "" : "s"}${logged ? ` · ${logged} logged by hand` : ""}`
        : logged
          ? `${logged} contribution${logged === 1 ? "" : "s"} logged by hand`
          : connected
            ? "No pull requests found yet"
            : "Connect GitHub to count your pull requests",
    },
    {
      k: "people",
      name: "People",
      w: 0.15,
      v: replied ? 1 : reached ? 0.5 : 0,
      tab: "people",
      text: people.length ? `${reached} contacted, ${replied} replied` : "Nobody added yet",
    },
    {
      k: "proposal",
      name: "Proposal",
      w: 0.25,
      v: prop ? (idx(prop) + 1) / PROPOSAL_STATUS.length : 0,
      href: "/proposals",
      text: prop ? `${PROPOSAL_STATUS[idx(prop)].label}: ${prop.title}` : "Not started",
    },
  ];
  return { leaves, score: Math.round(100 * leaves.reduce((a, l) => a + l.w * l.v, 0)) };
}
