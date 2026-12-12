// Everything the user creates, kept in localStorage: profile, tracked orgs,
// tasks and contacts. Also the plan generator and date helpers.

const KEY = "orgscout.";
export const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { /* storage unavailable */ } },
  del(k) { try { localStorage.removeItem(KEY + k); } catch { /* storage unavailable */ } },
  keys(prefix) {
    try { return Object.keys(localStorage).filter((k) => k.startsWith(KEY + prefix)).map((k) => k.slice(KEY.length)); }
    catch { return []; }
  },
};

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

export const S = {
  profile: store.get("profile", null),
  tracked: store.get("tracked", {}),     // slug -> { stage, addedAt }
  tasks: store.get("tasks", []),         // { id, slug|null, title, due|null, done, kind, stage? }
  contacts: store.get("contacts", []),   // { id, slug, name, role, where, status, last, note }
  notes: store.get("notes", {}),         // slug -> text
};
// Carry over stars from the first version of the site.
for (const slug of store.get("stars", [])) S.tracked[slug] ??= { stage: "research", addedAt: Date.now() };

/** Each tracked org gets its own colour so its tasks and events are easy to tell apart. Red is kept for GSoC deadlines. */
export const ORG_COLORS = ["blue", "green", "orange", "purple", "pink", "yellow", "brown"];
function nextColor() {
  const used = Object.values(S.tracked).map((t) => t.color);
  return ORG_COLORS.map((c) => [c, used.filter((u) => u === c).length]).sort((a, b) => a[1] - b[1])[0][0];
}
for (const t of Object.values(S.tracked)) if (!ORG_COLORS.includes(t.color)) t.color = nextColor();
export const orgColor = (slug) => S.tracked[slug]?.color || "gray";

export const save = (...keys) => keys.forEach((k) => store.set(k, S[k]));
const uid = () => Math.random().toString(36).slice(2, 10);

// ---------------------------------------------------------------- dates
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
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
  const day = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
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
    ["Ask a mentor about a project idea you like", clamp(announced ? addDays(day(announced), 7) : addDays(from, 42)), "mentors"],
    ["Share a proposal draft for feedback", clamp(opens ? addDays(day(opens), 5) : addDays(from, 56)), "drafting"],
    ["Submit the proposal", clamp(deadline ? addDays(day(deadline), -2) : addDays(from, 70)), "submitted"],
  ];
  // Keep the dates in order even when starting late.
  for (let i = 1; i < steps.length; i++) if (steps[i][1] < steps[i - 1][1]) steps[i][1] = steps[i - 1][1];
  return steps.map(([title, due, stage]) => ({ id: uid(), slug, title, due: iso(due), done: false, kind: "plan", stage }));
}

// ---------------------------------------------------------------- actions
export function track(slug, ms) {
  if (S.tracked[slug]) return;
  S.tracked[slug] = { stage: "research", addedAt: Date.now(), color: nextColor() };
  if (!S.tasks.some((t) => t.slug === slug && t.kind === "plan")) S.tasks.push(...buildPlan(slug, ms));
  save("tracked", "tasks");
}
export function untrack(slug) {
  delete S.tracked[slug];
  S.tasks = S.tasks.filter((t) => !(t.slug === slug && t.kind === "plan" && !t.done));
  save("tracked", "tasks");
}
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
export function removeTask(id) { S.tasks = S.tasks.filter((t) => t.id !== id); save("tasks"); }
export function addContact(c) { S.contacts.push({ id: uid(), status: "todo", last: null, note: "", role: "", where: "", ...c }); save("contacts"); }
export function updateContact(id, patch) { const c = S.contacts.find((x) => x.id === id); if (c) Object.assign(c, patch); save("contacts"); }
export function removeContact(id) { S.contacts = S.contacts.filter((c) => c.id !== id); save("contacts"); }

export const openTasks = () => S.tasks.filter((t) => !t.done)
  .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
export const tasksFor = (slug) => S.tasks.filter((t) => t.slug === slug)
  .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));

// ---------------------------------------------------------------- calendar file
export function toIcs(events) {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const escText = (s) => String(s).replace(/([\\;,])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OrgScout//GSoC//EN", "CALSCALE:GREGORIAN"];
  events.forEach((e, i) => {
    const d = e.date.replace(/-/g, "");
    const next = iso(addDays(fromIso(e.date), 1)).replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:orgscout-${d}-${i}@orgscout`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${escText(e.title)}`, "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
