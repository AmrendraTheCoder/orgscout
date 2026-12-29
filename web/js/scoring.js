// Port of orgscout/scoring.py, orgscout/tags.py and orgscout/profile.py.
// Keep in step with the Python: tools/parity.mjs compares the two.

export const WEIGHTS = { skill: 0.45, interest: 0.2, reliability: 0.2, capacity: 0.15 };
const PROJECT_ONLY_CREDIT = 0.7;
const PROJECT_SHARE_FULL = 0.25;
const MIN_SHOWN_CREDIT = 0.2;
const AVOID_PENALTY = 0.5;
const SPLIT = /\s*[,;|/\\]\s*/;

/** Round half to even, like Python's format(x, ".0f"). */
export function roundEven(x) {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

const reEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordCache = new Map();
function wordRe(term) {
  let re = wordCache.get(term);
  if (!re) {
    re = new RegExp("(?<![a-z0-9])" + reEscape(term) + "(?![a-z0-9])");
    wordCache.set(term, re);
  }
  return re;
}

export function normalize(tag, aliases) {
  const raw = String(tag).trim().toLowerCase();
  if (!raw) return [];
  if (aliases[raw]) return [aliases[raw]];
  return [
    ...new Set(
      raw
        .split(SPLIT)
        .filter(Boolean)
        .map((p) => aliases[p] || p),
    ),
  ];
}

/** Exact tag, or a whole word inside a multi-word tag. */
export function matchesTag(wanted, tag) {
  if (wanted === tag) return true;
  return wanted.length >= 3 && wordRe(wanted).test(tag);
}
const matchesAny = (wanted, tags) => tags.some((t) => matchesTag(wanted, t));

/** Build a profile from the CLI's profile.json shape. */
export function profileFromJSON(d, aliases) {
  const skills = {};
  let raw = d.skills && typeof d.skills === "object" ? d.skills : {};
  if (Array.isArray(raw)) raw = Object.fromEntries(raw.filter((s) => typeof s === "string").map((s) => [s, 2]));
  for (const [k, w0] of Object.entries(raw)) {
    const w = Math.max(1, Math.min(3, parseInt(w0, 10) || 1));
    for (const tok of normalize(k, aliases)) skills[tok] = Math.max(w, skills[tok] || 0);
  }
  const canon = (xs) =>
    [
      ...new Set(
        (Array.isArray(xs) ? xs : []).filter((x) => typeof x === "string").flatMap((x) => normalize(x, aliases)),
      ),
    ].sort();
  const size =
    String(d.project_size || "")
      .trim()
      .toLowerCase() || null;
  return {
    name: typeof d.name === "string" ? d.name : "",
    skills,
    interests: canon(d.interests),
    avoid: canon(d.avoid),
    project_size: ["small", "medium", "large"].includes(size) ? size : null,
  };
}

export const emptyProfile = () => ({ name: "", skills: {}, interests: [], avoid: [], project_size: null });

/** Precompute per-org lookups. Returns the context every other call needs. */
export function prepare(data) {
  const history = data.years.filter((y) => y !== data.targetYear).sort((a, b) => a - b);
  const yearWeight = new Map(history.map((y, i) => [y, i + 1]));
  const weightSum = [...yearWeight.values()].reduce((a, b) => a + b, 0);
  for (const o of data.orgs) {
    o._own = [...o.topics, ...o.cats];
    o._text = `${o.tagline} ${o.description}`.toLowerCase();
    o._n = o.pj.length;
    const slots = Object.values(o.slots);
    o._avg = slots.length ? slots.reduce((a, b) => a + b, 0) / slots.length : 0;
    o._capacity = slots.length ? Math.min(1, Math.log1p(o._avg) / Math.log1p(20)) : 0;
    o._reliability = weightSum ? o.years.reduce((a, y) => a + (yearWeight.get(y) || 0), 0) / weightSum : 0;
    o._past = o.years.filter((y) => y !== data.targetYear);
    o._confirmed = o.years.includes(data.targetYear);
    o._credit = new Map();
  }
  return { data, history };
}

function projectCredit(org, term, field) {
  const key = field + "|" + term;
  let c = org._credit.get(key);
  if (c !== undefined) return c;
  c = 0;
  if (org._n) {
    const vocab = field === 0 ? org.pt : org.pp;
    const hit = new Set();
    vocab.forEach((t, i) => {
      if (matchesTag(term, t)) hit.add(i);
    });
    if (hit.size) {
      let n = 0;
      for (const p of org.pj) if (p[field].some((i) => hit.has(i))) n++;
      c = PROJECT_ONLY_CREDIT * Math.min(1, n / org._n / PROJECT_SHARE_FULL);
    }
  }
  org._credit.set(key, c);
  return c;
}

export function scoreOrg(org, profile, ctx) {
  const skillEntries = Object.entries(profile.skills);
  let skill = 0;
  const ms = [];
  if (skillEntries.length) {
    let got = 0,
      total = 0;
    for (const [s, w] of skillEntries) {
      total += w;
      if (matchesAny(s, org.tech)) {
        got += w;
        ms.push(s);
      } else {
        const c = projectCredit(org, s, 0);
        got += w * c;
        if (c >= MIN_SHOWN_CREDIT) ms.push(s + "*");
      }
    }
    skill = got / total;
  }

  let interest = 0;
  const mi = [];
  if (profile.interests.length) {
    let got = 0;
    for (const i of profile.interests) {
      if (matchesAny(i, org._own) || new RegExp("\\b" + reEscape(i) + "\\b").test(org._text)) {
        got += 1;
        mi.push(i);
      } else {
        const c = projectCredit(org, i, 1);
        got += c;
        if (c >= MIN_SHOWN_CREDIT) mi.push(i + "*");
      }
    }
    interest = got / profile.interests.length;
  }

  const parts = { skill, interest, reliability: org._reliability, capacity: org._capacity };
  let total = 100 * Object.keys(WEIGHTS).reduce((a, k) => a + WEIGHTS[k] * parts[k], 0);
  const avoided = profile.avoid.filter((a) => matchesAny(a, org.tech));
  if (avoided.length) total *= AVOID_PENALTY;

  const reasons = [];
  const year = ctx.data.targetYear;
  if (org._confirmed) reasons.push(`Accepted for GSoC ${year}`);
  if (ms.length) reasons.push("Uses " + ms.join(", "));
  if (mi.length) reasons.push("Works on " + mi.join(", "));
  if (org._past.length) reasons.push(`In GSoC ${org._past.length}x (${org._past.join(", ")})`);
  if (org._n) reasons.push(`~${roundEven(org._avg)} projects/year`);
  if (profile.project_size && org._n) {
    const fit = (org.sizes[profile.project_size] || 0) / org._n;
    if (fit >= 0.5) reasons.push(`Mostly ${profile.project_size} projects`);
  }
  if (avoided.length) reasons.push("Stack includes " + avoided.join(", ") + " (avoided)");

  return { org, total: Math.round(total * 10) / 10, parts, ms, mi, avoided, confirmed: org._confirmed, reasons };
}

/** Every org scored and sorted. Once the target year is announced, only its orgs. */
export function rank(ctx, profile, { onlyConfirmed = null } = {}) {
  const only = onlyConfirmed === null ? ctx.data.targetAnnounced : onlyConfirmed;
  const out = [];
  for (const org of ctx.data.orgs) {
    if (only && !org._confirmed) continue;
    out.push(scoreOrg(org, profile, ctx));
  }
  out.sort((a, b) => b.total - a.total || a.org.name.toLowerCase().localeCompare(b.org.name.toLowerCase()));
  return out;
}
