// Live GitHub data for an organization, read from the public API in the browser.
// No sign-in: GitHub allows 60 requests an hour per visitor (10 a minute for
// search), so results are cached for 30 minutes.

import { store } from "./state.js";

const API = "https://api.github.com";
const TTL = 30 * 60 * 1000;

/** "https://github.com/owner[/repo]" -> { owner, repo|null }, or null if not GitHub. */
export function parseSource(url) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]*)(?:\/([A-Za-z0-9._-]+))?/.exec(url || "");
  if (!m || ["orgs", "topics", "search", "sponsors"].includes(m[1])) return null;
  return { owner: m[1], repo: m[2] ? m[2].replace(/\.git$/, "") : null };
}

async function get(path) {
  const res = await fetch(API + path, { headers: { Accept: "application/vnd.github+json" } });
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
    const mins = reset ? Math.max(1, Math.ceil((reset - Date.now()) / 60000)) : 60;
    throw new Error(`GitHub's hourly limit for visitors is used up. Try again in about ${mins} min.`);
  }
  if (res.status === 404) throw new Error("This GitHub account or repository was not found.");
  if (!res.ok) throw new Error(`GitHub returned an error (${res.status}).`);
  return res.json();
}

const slimRepo = (r) => ({ name: r.name, full: r.full_name, desc: r.description || "", url: r.html_url,
  pushed: r.pushed_at, stars: r.stargazers_count, lang: r.language || "", issues: r.open_issues_count });
const slimIssue = (i) => ({ title: i.title, url: i.html_url, updated: i.updated_at, comments: i.comments,
  repo: (i.repository_url || "").split("/").slice(-1)[0], labels: (i.labels || []).map((l) => l.name).slice(0, 3) });

/** { repos, issues, fetchedAt } from cache or the network. Throws with a readable message. */
export async function loadGithub(src, { force = false } = {}) {
  const key = "gh." + src.owner + (src.repo ? "/" + src.repo : "");
  const hit = store.get(key, null);
  if (hit && !force && Date.now() - hit.fetchedAt < TTL) return hit;

  const scope = src.repo ? `repo:${src.owner}/${src.repo}` : `user:${src.owner}`;
  const q = encodeURIComponent(`${scope} is:issue is:open label:"good first issue"`);
  const [repos, issues] = await Promise.all([
    src.repo ? get(`/repos/${src.owner}/${src.repo}`).then((r) => [r])
             : get(`/users/${src.owner}/repos?sort=pushed&per_page=6`),
    get(`/search/issues?q=${q}&sort=updated&order=desc&per_page=6`).then((r) => r.items || []),
  ]);
  const out = { repos: repos.filter((r) => !r.archived).map(slimRepo), issues: issues.map(slimIssue),
                fetchedAt: Date.now() };
  store.set(key, out);
  return out;
}

export function ago(isoTime) {
  const s = (Date.now() - new Date(isoTime)) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(isoTime).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
