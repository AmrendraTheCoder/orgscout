// Everything the user creates, kept in localStorage: profile, tracked orgs,
// tasks and contacts. Also the plan generator and date helpers.

const KEY = "orgscout.";
export const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(KEY + k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(KEY + k, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  },
  del(k) {
    try {
      localStorage.removeItem(KEY + k);
    } catch {
      /* storage unavailable */
    }
  },
  keys(prefix) {
    try {
      return Object.keys(localStorage)
        .filter((k) => k.startsWith(KEY + prefix))
        .map((k) => k.slice(KEY.length));
    } catch {
      return [];
    }
  },
};

/** Each tracked org gets its own colour so its tasks and events are easy to tell apart. Red is kept for GSoC deadlines. */
export const ORG_COLORS = ["blue", "green", "orange", "purple", "pink", "yellow", "brown"];
export const STAGES = [
  { id: "research", label: "Researching", color: "gray" },
  { id: "community", label: "In the community", color: "blue" },
  { id: "contributing", label: "Contributing", color: "purple" },
  { id: "mentors", label: "Talking to mentors", color: "orange" },
  { id: "drafting", label: "Drafting proposal", color: "yellow" },
  { id: "submitted", label: "Submitted", color: "green" },
];
export const stageOf = (id) => STAGES.find((s) => s.id === id) || STAGES[0];
const stageIndex = (id) => STAGES.findIndex((s) => s.id === id);

export const CONTACT_STATUS = [
  { id: "todo", label: "To contact", color: "gray" },
  { id: "sent", label: "Contacted", color: "blue" },
  { id: "replied", label: "Replied", color: "green" },
  { id: "follow", label: "Follow up", color: "orange" },
];

// ---------------------------------------------------------------- dates
export const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromIso = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const today = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const daysBetween = (a, b) => Math.round((b - a) / 864e5);
export function relDay(dateIso) {
  const n = daysBetween(today(), fromIso(dateIso));
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n < 0) return `${-n} days ago`;
  if (n < 7) return fromIso(dateIso).toLocaleDateString("en-GB", { weekday: "long" });
  return fromIso(dateIso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const uid = () => Math.random().toString(36).slice(2, 10);
const PROPOSAL_STATUS_IDS = ["idea", "drafting", "feedback", "revising", "ready", "submitted"];
const PROPOSAL_SECTION_KEYS = [
  "contact",
  "title",
  "synopsis",
  "benefits",
  "deliverables",
  "timeline",
  "related",
  "bio",
  "rules",
];

/**
 * Rebuild a workspace from untrusted input (localStorage or a backup file), keeping
 * only fields of the expected type and shape. Ids, slugs, dates and statuses are
 * checked against strict formats, so nothing read back can break out of the HTML
 * it is later written into or make a view throw.
 */
const IDEA_CHECK_KEYS = ["mentor", "skills", "alive", "crowd", "size"];
const DECISIONS = ["target", "backup", "skip"];
function cleanWorkspace(d) {
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const arr = (v) => (Array.isArray(v) ? v.filter(isObj) : []);
  const str = (v, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
  const id = (v) => (typeof v === "string" && /^[a-z0-9]{4,16}$/.test(v) ? v : uid());
  const slug = (v) => (typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,80}$/.test(v) ? v : null);
  const date = (v) =>
    typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
  const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
  const tags = (v) =>
    Array.isArray(v)
      ? [...new Set(v.filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim().toLowerCase().slice(0, 60)))]
      : [];
  const stages = STAGES.map((s) => s.id);
  d = isObj(d) ? d : {};

  let profile = null;
  if (isObj(d.profile)) {
    const skills = {};
    if (isObj(d.profile.skills))
      for (const [k, w] of Object.entries(d.profile.skills)) {
        const key = k.trim().toLowerCase().slice(0, 60);
        if (key) skills[key] = Math.max(1, Math.min(3, Math.round(Number(w)) || 2));
      }
    profile = {
      name: str(d.profile.name, 80),
      skills,
      interests: tags(d.profile.interests),
      avoid: tags(d.profile.avoid),
      project_size: oneOf(d.profile.project_size, ["small", "medium", "large"], null),
    };
  }
  let resume = null;
  if (isObj(d.resume) && str(d.resume.text, 40000).trim()) {
    const x = isObj(d.resume.details) ? d.resume.details : null,
      lines = (v, n, max) =>
        Array.isArray(v)
          ? v
              .filter((t) => typeof t === "string" && t.trim())
              .slice(0, n)
              .map((t) => t.slice(0, max))
          : [];
    const items = (v) =>
      arr(v)
        .filter((e) => str(e.title).trim())
        .slice(0, 30)
        .map((e) => ({
          title: str(e.title),
          detail: str(e.detail, 600),
          date: str(e.date, 60),
          points: lines(e.points, 20, 1000),
        }));
    resume = {
      file: str(d.resume.file, 120),
      at: date(d.resume.at),
      text: str(d.resume.text, 40000),
      details: x && {
        name: str(x.name, 80),
        email: str(x.email, 200),
        links: lines(x.links, 10, 300).filter((l) => /^https:\/\/\S+$/.test(l)),
        education: items(x.education),
        work: items(x.work),
        projects: items(x.projects),
        other: lines(x.other, 20, 60),
      },
    };
  }
  const tracked = {};
  if (isObj(d.tracked))
    for (const [k, t] of Object.entries(d.tracked))
      if (slug(k) && isObj(t)) {
        tracked[k] = {
          stage: oneOf(t.stage, stages, "research"),
          addedAt: Number(t.addedAt) || Date.now(),
          ...(ORG_COLORS.includes(t.color) ? { color: t.color } : {}),
          ...(t.prSynced ? { prSynced: true } : {}),
        };
      }
  const decisions = {};
  if (isObj(d.decisions))
    for (const [k, v] of Object.entries(d.decisions)) if (slug(k) && DECISIONS.includes(v)) decisions[k] = v;
  const notes = {};
  if (isObj(d.notes))
    for (const [k, v] of Object.entries(d.notes))
      if (slug(k) && typeof v === "string" && v.trim()) notes[k] = v.slice(0, 5000);
  return {
    profile,
    resume,
    tracked,
    notes,
    decisions,
    tasks: arr(d.tasks)
      .filter((t) => str(t.title).trim())
      .map((t) => ({
        id: id(t.id),
        slug: slug(t.slug),
        title: str(t.title),
        due: date(t.due),
        done: !!t.done,
        kind: oneOf(t.kind, ["plan", "custom"], "custom"),
        ...(stages.includes(t.stage) ? { stage: t.stage } : {}),
      })),
    contacts: arr(d.contacts)
      .filter((c) => slug(c.slug) && str(c.name).trim())
      .map((c) => ({
        id: id(c.id),
        slug: c.slug,
        name: str(c.name, 120),
        role: str(c.role, 120),
        where: str(c.where, 120),
        status: oneOf(
          c.status,
          CONTACT_STATUS.map((s) => s.id),
          "todo",
        ),
        last: date(c.last),
        note: str(c.note, 1000),
      })),
    proposals: arr(d.proposals)
      .filter((p) => slug(p.slug) && str(p.title).trim())
      .map((p) => ({
        id: id(p.id),
        slug: p.slug,
        title: str(p.title),
        link: str(p.link, 500),
        size: oneOf(p.size, ["small", "medium", "large"], ""),
        status: oneOf(p.status, PROPOSAL_STATUS_IDS, "idea"),
        checks: Object.fromEntries(
          PROPOSAL_SECTION_KEYS.filter((k) => isObj(p.checks) && p.checks[k]).map((k) => [k, true]),
        ),
        feedback: arr(p.feedback)
          .filter((f) => str(f.note, 2000).trim())
          .map((f) => ({
            id: id(f.id),
            date: date(f.date) || iso(today()),
            from: str(f.from, 120),
            note: str(f.note, 2000),
          })),
        createdAt: Number(p.createdAt) || Date.now(),
      })),
    ideas: arr(d.ideas)
      .filter((i) => slug(i.slug) && str(i.title).trim())
      .map((i) => ({
        id: id(i.id),
        slug: i.slug,
        title: str(i.title),
        url: str(i.url, 500),
        size: oneOf(i.size, ["small", "medium", "large"], ""),
        note: str(i.note, 1000),
        checks: Object.fromEntries(
          IDEA_CHECK_KEYS.filter((k) => isObj(i.checks) && typeof i.checks[k] === "boolean").map((k) => [
            k,
            i.checks[k],
          ]),
        ),
      })),
    contribs: arr(d.contribs)
      .filter((c) => slug(c.slug) && str(c.title).trim() && date(c.date))
      .map((c) => ({
        id: id(c.id),
        slug: c.slug,
        title: str(c.title),
        url: str(c.url, 500),
        date: c.date,
        kind: str(c.kind, 20) || "pr",
      })),
  };
}

/** Everything a person creates. Backup, restore and (later) account sync cover exactly these keys. */
export const DATA_KEYS = [
  "profile",
  "tracked",
  "tasks",
  "contacts",
  "notes",
  "proposals",
  "contribs",
  "decisions",
  "ideas",
  "resume",
];
// decisions: slug -> "target" | "backup" | "skip"; profile; tracked: slug -> { stage, addedAt, color }; tasks; contacts; notes: slug -> text; proposals; contribs (logged by hand); ideas: project ideas per org; resume: { file, at, text, details }
export const S = cleanWorkspace(Object.fromEntries(DATA_KEYS.map((k) => [k, store.get(k, undefined)])));
// Carry over stars from the first version of the site.
for (const slug of [store.get("stars", [])].flat().filter((x) => typeof x === "string"))
  S.tracked[slug] ??= { stage: "research", addedAt: Date.now() };

function nextColor() {
  const used = Object.values(S.tracked).map((t) => t.color);
  return ORG_COLORS.map((c) => [c, used.filter((u) => u === c).length]).sort((a, b) => a[1] - b[1])[0][0];
}
for (const t of Object.values(S.tracked)) if (!ORG_COLORS.includes(t.color)) t.color = nextColor();
export const orgColor = (slug) => S.tracked[slug]?.color || "gray";

const listeners = [];
/** Subscribe to saves. This is the one seam a sync layer (for example Supabase) plugs into. */
export const onSave = (fn) => {
  listeners.push(fn);
};
export const save = (...keys) => {
  keys.forEach((k) => {
    store.set(k, S[k]);
    listeners.forEach((fn) => fn(k, S[k]));
  });
  // When this browser last changed the workspace. A sync layer compares it with the server's copy to decide which is newer.
  if (keys.length) store.set("meta", { updatedAt: new Date().toISOString() });
};
export const lastChange = () => store.get("meta", null)?.updatedAt || null;
// ---------------------------------------------------------------- plan
/**
 * A dated plan for one org, worked backward from the GSoC timeline.
 * `ms` is a list of { label, date } milestones.
 */
export function buildPlan(slug, ms, from = today()) {
  const find = (re) => ms.find((m) => re.test(m.label))?.date;
  const announced = find(/Accepted Orgs Announced/i);
  const opens = find(/Contributor Proposals Open/i);
  const deadline = find(/Proposal Deadline/i);
  const day = (d) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const floor = addDays(from, 1);
  const clamp = (d) => (d < floor ? floor : d);

  // The first four steps fit into the run-up to proposals opening (at most four weeks).
  const runway = opens ? Math.max(4, Math.min(28, daysBetween(from, day(opens)))) : 28;
  const early = (f) => addDays(from, Math.max(1, Math.round(runway * f)));
  const steps = [
    ["Read the contributor guide and the ideas page", early(0.1), "research"],
    ["Join the community chat and introduce yourself", early(0.25), "community"],
    ["Build the project locally and run the tests", early(0.5), "community"],
    ["Open a first pull request on a good first issue", early(1), "contributing"],
    [
      "Ask a mentor about a project idea you like",
      clamp(announced ? addDays(day(announced), 7) : addDays(from, 42)),
      "mentors",
    ],
    ["Share a proposal draft for feedback", clamp(opens ? addDays(day(opens), 5) : addDays(from, 56)), "drafting"],
    ["Submit the proposal", clamp(deadline ? addDays(day(deadline), -2) : addDays(from, 70)), "submitted"],
  ];
  // Keep the dates in order even when starting late.
  for (let i = 1; i < steps.length; i++) if (steps[i][1] < steps[i - 1][1]) steps[i][1] = steps[i - 1][1];
  return steps.map(([title, due, stage]) => ({
    id: uid(),
    slug,
    title,
    due: iso(due),
    done: false,
    kind: "plan",
    stage,
  }));
}

// ---------------------------------------------------------------- actions
export function track(slug, ms) {
  if (S.tracked[slug]) return;
  S.tracked[slug] = { stage: "research", addedAt: Date.now(), color: nextColor() };
  if (!S.tasks.some((t) => t.slug === slug && t.kind === "plan")) S.tasks.push(...buildPlan(slug, ms));
  save("tracked", "tasks");
}
/** Stop tracking. The whole plan goes, done steps included, so tracking again starts a clean plan. Tasks you added yourself stay. */
export function untrack(slug) {
  delete S.tracked[slug];
  S.tasks = S.tasks.filter((t) => !(t.slug === slug && t.kind === "plan"));
  if (S.decisions[slug] && S.decisions[slug] !== "skip") delete S.decisions[slug]; // a target or backup is always tracked
  save("tracked", "tasks", "decisions");
}
/** Mark an org as a target, a backup or one to skip. Pass null to clear the decision. */
export function setDecision(slug, decision) {
  if (DECISIONS.includes(decision)) S.decisions[slug] = decision;
  else delete S.decisions[slug];
  save("decisions");
}
export const decided = (kind) => Object.keys(S.decisions).filter((s) => S.decisions[s] === kind);
export function setStage(slug, stage) {
  if (!S.tracked[slug]) return;
  S.tracked[slug].stage = stage;
  save("tracked");
}
export function addTask({ title, due = null, slug = null }) {
  S.tasks.push({ id: uid(), slug, title, due, done: false, kind: "custom" });
  save("tasks");
}
/** Ticking a plan step moves the org forward to that step's stage. */
export function toggleTask(id) {
  const t = S.tasks.find((x) => x.id === id);
  if (!t) return;
  t.done = !t.done;
  if (t.done && t.stage && S.tracked[t.slug] && stageIndex(t.stage) > stageIndex(S.tracked[t.slug].stage)) {
    S.tracked[t.slug].stage = t.stage;
    save("tracked");
  }
  save("tasks");
}
export function removeTask(id) {
  S.tasks = S.tasks.filter((t) => t.id !== id);
  save("tasks");
}
export function addContact(c) {
  S.contacts.push({ id: uid(), status: "todo", last: null, note: "", role: "", where: "", ...c });
  save("contacts");
}
export function updateContact(id, patch) {
  const c = S.contacts.find((x) => x.id === id);
  if (c) Object.assign(c, patch);
  save("contacts");
}
export function removeContact(id) {
  S.contacts = S.contacts.filter((c) => c.id !== id);
  save("contacts");
}

// ---------------------------------------------------------------- proposals
/** GSoC accepts up to two proposals per contributor (official FAQ). */
export const MAX_PROPOSALS = 2;
export const PROPOSAL_STATUS = [
  { id: "idea", label: "Choosing an idea", color: "gray" },
  { id: "drafting", label: "Drafting", color: "blue" },
  { id: "feedback", label: "With mentors for feedback", color: "orange" },
  { id: "revising", label: "Revising", color: "purple" },
  { id: "ready", label: "Ready to submit", color: "yellow" },
  { id: "submitted", label: "Submitted", color: "green" },
];
/** The sections Google's contributor guide lists for a quality proposal, plus the timeline mentors expect. */
export const PROPOSAL_SECTIONS = [
  ["contact", "Name and contact information"],
  ["title", "Title"],
  ["synopsis", "Synopsis"],
  ["benefits", "Benefits to the community"],
  ["deliverables", "Deliverables"],
  ["timeline", "Week-by-week timeline"],
  ["related", "Related work"],
  ["bio", "Biographical information and past contributions"],
  ["rules", "Follows the organization's template and format rules"],
];
export function addProposal(p) {
  S.proposals.push({
    id: uid(),
    status: "idea",
    link: "",
    size: "",
    checks: {},
    feedback: [],
    createdAt: Date.now(),
    ...p,
  });
  save("proposals");
}
export function updateProposal(id, patch) {
  const p = S.proposals.find((x) => x.id === id);
  if (p) Object.assign(p, patch);
  save("proposals");
}
export function removeProposal(id) {
  S.proposals = S.proposals.filter((p) => p.id !== id);
  save("proposals");
}
export function toggleProposalCheck(id, key) {
  const p = S.proposals.find((x) => x.id === id);
  if (p) {
    p.checks[key] = !p.checks[key];
    save("proposals");
  }
}
export function addFeedback(id, f) {
  const p = S.proposals.find((x) => x.id === id);
  if (p) {
    p.feedback.push({ id: uid(), ...f });
    save("proposals");
  }
}
export function removeFeedback(id, fid) {
  const p = S.proposals.find((x) => x.id === id);
  if (p) {
    p.feedback = p.feedback.filter((f) => f.id !== fid);
    save("proposals");
  }
}

// ---------------------------------------------------------------- idea shortlist
/** The checks used to compare project ideas inside one org: key, short label, question. A "no" on a `must` rules the idea out. */
export const IDEA_CHECKS = [
  { k: "mentor", label: "Mentor", must: true, q: "Is a named mentor replying in public?", no: "no active mentor" },
  {
    k: "skills",
    label: "Skills",
    must: true,
    q: "Can you run the project and fix a small issue in it?",
    no: "you cannot do the work yet",
  },
  {
    k: "alive",
    label: "Active",
    must: true,
    q: "Does the repo have recent commits and reviewed pull requests?",
    no: "the repo is quiet",
  },
  {
    k: "crowd",
    label: "Room",
    must: false,
    q: "Is there room, with few others asking about it?",
    no: "many people want it",
  },
  { k: "size", label: "Size", must: false, q: "Does its size fit your summer?", no: "the size is a poor fit" },
];
export function addIdea(i) {
  S.ideas.push({ id: uid(), url: "", size: "", note: "", checks: {}, ...i });
  save("ideas");
}
export function updateIdea(id, patch) {
  const i = S.ideas.find((x) => x.id === id);
  if (i) Object.assign(i, patch);
  save("ideas");
}
export function removeIdea(id) {
  S.ideas = S.ideas.filter((i) => i.id !== id);
  save("ideas");
}
/** Not checked -> yes -> no -> not checked. */
export function cycleIdeaCheck(id, key) {
  const i = S.ideas.find((x) => x.id === id);
  if (!i || !IDEA_CHECK_KEYS.includes(key)) return;
  if (i.checks[key] === undefined) i.checks[key] = true;
  else if (i.checks[key]) i.checks[key] = false;
  else delete i.checks[key];
  save("ideas");
}

// ---------------------------------------------------------------- contributions logged by hand
export function addContrib(c) {
  S.contribs.push({ id: uid(), kind: "pr", url: "", ...c });
  save("contribs");
}
export function removeContrib(id) {
  S.contribs = S.contribs.filter((c) => c.id !== id);
  save("contribs");
}

// ---------------------------------------------------------------- backup and restore
const BACKUP_VERSION = 1;
/** A plain object with everything the person created. Never includes API keys, tokens or caches. */
export function exportWorkspace() {
  return {
    app: "orgscout",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: Object.fromEntries(DATA_KEYS.map((k) => [k, S[k]])),
  };
}
/** Replace the workspace with a backup. Throws a readable Error if the file is not a valid backup. */
export function importWorkspace(obj) {
  if (!obj || obj.app !== "orgscout" || typeof obj.data !== "object" || obj.data === null)
    throw new Error("This file is not an OrgScout backup.");
  if (obj.version > BACKUP_VERSION) throw new Error("This backup was made by a newer version of OrgScout.");
  if (typeof obj.data !== "object" || obj.data === null || Array.isArray(obj.data))
    throw new Error("This file is not an OrgScout backup.");
  const expect = {
    profile: "object",
    tracked: "object",
    notes: "object",
    decisions: "object",
    resume: "object",
    tasks: "array",
    contacts: "array",
    proposals: "array",
    contribs: "array",
    ideas: "array",
  };
  for (const k of DATA_KEYS)
    if (k in obj.data && obj.data[k] !== null) {
      const got = Array.isArray(obj.data[k]) ? "array" : typeof obj.data[k];
      if (got !== expect[k]) throw new Error(`The backup's "${k}" section is damaged.`);
    }
  Object.assign(S, cleanWorkspace(obj.data));
  for (const t of Object.values(S.tracked)) if (!ORG_COLORS.includes(t.color)) t.color = nextColor();
  save(...DATA_KEYS);
  return {
    tracked: Object.keys(S.tracked).length,
    tasks: S.tasks.length,
    contacts: S.contacts.length,
    proposals: S.proposals.length,
  };
}

export const openTasks = () =>
  S.tasks.filter((t) => !t.done).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
export const tasksFor = (slug) =>
  S.tasks.filter((t) => t.slug === slug).sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));

// ---------------------------------------------------------------- calendar file
export function toIcs(events) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const escText = (s) =>
    String(s)
      .replace(/([\\;,])/g, "\\$1")
      .replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OrgScout//GSoC//EN", "CALSCALE:GREGORIAN"];
  events.forEach((e, i) => {
    const d = e.date.replace(/-/g, "");
    const next = iso(addDays(fromIso(e.date), 1)).replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:orgscout-${d}-${i}@orgscout`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${escText(e.title)}`,
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
