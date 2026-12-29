// GitHub data for an organization, read from GitHub's API in the browser.
//
// Without a connection GitHub allows 60 requests an hour per visitor. Connecting
// a personal access token raises that to 5,000 and lets OrgScout find your own
// pull requests. The token is kept in this browser's localStorage and is sent
// only to api.github.com. OrgScout only ever reads.

import { store } from "./state.js";

const API = "https://api.github.com";
const TTL = 30 * 60 * 1000;
const TOKEN = "gh.token",
  USER = "gh.user",
  CACHE = "gh.cache.";

export const ghToken = () => store.get(TOKEN, null);
/** { login, name, kind, scopes, writes, limit, remaining, checkedAt, invalid } or null. */
export const ghUser = () => store.get(USER, null);

/** "https://github.com/owner[/repo]" -> { owner, repo|null }, or null if not GitHub. */
export function parseSource(url) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]*)(?:\/([A-Za-z0-9._-]+))?/.exec(url || "");
  if (!m || ["orgs", "topics", "search", "sponsors"].includes(m[1])) return null;
  return { owner: m[1], repo: m[2] ? m[2].replace(/\.git$/, "") : null };
}

let pausedUntil = 0,
  pausedFor = null; // after GitHub says "too many requests", ask nothing until it resets
const limitError = (token, until) =>
  new Error(
    (token
      ? "GitHub's request limit is used up. Try again"
      : "GitHub's hourly limit for visitors is used up. Connect GitHub for a higher limit, or try again") +
      ` in about ${Math.max(1, Math.ceil((until - Date.now()) / 60000))} min.`,
  );

async function request(path, token = ghToken()) {
  if (Date.now() < pausedUntil && pausedFor === (token || "")) throw limitError(token, pausedUntil);
  const headers = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(API + path, { headers, signal: AbortSignal.timeout(15000) });
  } catch (err) {
    throw new Error(
      err.name === "TimeoutError"
        ? "GitHub took too long to answer. Try again in a moment."
        : "Could not reach GitHub. Check your connection and try again.",
    );
  }
  if (res.status === 401) {
    const err = new Error("GitHub rejected the token. It may be mistyped, expired or revoked.");
    err.code = 401;
    throw err;
  }
  if (res.status === 403 || res.status === 429) {
    // A 403 can also mean "not allowed" while requests remain, so only pause when the limit is really used up.
    const left = res.headers.get("x-ratelimit-remaining"),
      after = Number(res.headers.get("retry-after")) * 1000;
    if (res.status === 403 && left !== "0" && !after)
      throw new Error("GitHub refused this request. The token may not have access.");
    pausedUntil = after
      ? Date.now() + after
      : Number(res.headers.get("x-ratelimit-reset")) * 1000 || Date.now() + 60000;
    pausedFor = token || "";
    throw limitError(token, pausedUntil);
  }
  if (res.status === 404) throw new Error("This GitHub account or repository was not found.");
  if (!res.ok) throw new Error(`GitHub returned an error (${res.status}).`);
  return res;
}
const get = (path) => request(path).then((r) => r.json());

// ---------------------------------------------------------------- connection

/** Scopes that let a classic token change things, not just read. */
const WRITE_SCOPE =
  /^(repo|public_repo|workflow|gist|user|user:follow|delete_repo|notifications|codespace|project)$|^(repo[:_]|admin:|write:|delete:|manage_)/;

/** What a token can do, from GitHub's own response headers. */
export function describeAccess(token, scopesHeader) {
  if (scopesHeader === null || scopesHeader === undefined) {
    const fine = token.startsWith("github_pat_");
    return { kind: fine ? "fine-grained" : "unknown", scopes: [], writes: [] };
  }
  const scopes = scopesHeader
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return { kind: "classic", scopes, writes: scopes.filter((s) => WRITE_SCOPE.test(s)) };
}

/** Verify a token with GitHub and store the connection. Throws if GitHub rejects it. */
export async function connectGithub(token) {
  token = String(token || "").trim();
  if (!token) throw new Error("Paste a token first.");
  const res = await request("/user", token);
  const me = await res.json();
  const user = {
    login: me.login,
    name: me.name || "",
    ...describeAccess(token, res.headers.get("x-oauth-scopes")),
    limit: Number(res.headers.get("x-ratelimit-limit")) || null,
    remaining: Number(res.headers.get("x-ratelimit-remaining")),
    checkedAt: Date.now(),
    invalid: false,
  };
  clearCache();
  store.set(TOKEN, token);
  store.set(USER, user);
  return user;
}

/** Re-run the check for the stored token. Marks the connection invalid on a 401. */
export async function checkGithub() {
  const token = ghToken();
  if (!token) return null;
  try {
    return await connectGithub(token);
  } catch (err) {
    if (err.code === 401) {
      const u = ghUser();
      if (u) store.set(USER, { ...u, invalid: true, checkedAt: Date.now() });
    }
    throw err;
  }
}

export function disconnectGithub() {
  store.del(TOKEN);
  store.del(USER);
  clearCache();
}
function clearCache() {
  store.keys(CACHE).forEach((k) => store.del(k));
}

// ---------------------------------------------------------------- org data

const slimRepo = (r) => ({
  name: r.name,
  full: r.full_name,
  desc: r.description || "",
  url: r.html_url,
  pushed: r.pushed_at,
  stars: r.stargazers_count,
  lang: r.language || "",
  issues: r.open_issues_count,
});
const repoOf = (i) => (i.repository_url || "").split("/").slice(-1)[0];
const slimIssue = (i) => ({
  title: i.title,
  url: i.html_url,
  updated: i.updated_at,
  comments: i.comments,
  repo: repoOf(i),
  labels: (i.labels || []).map((l) => l.name).slice(0, 3),
});
const slimPr = (i) => ({
  title: i.title,
  url: i.html_url,
  updated: i.updated_at,
  repo: repoOf(i),
  state: i.pull_request?.merged_at ? "merged" : i.state,
});

/**
 * { repos, issues, mine, fetchedAt } from cache or the network.
 * `mine` is { total, prs } when GitHub is connected, else null.
 */
const connectedLogin = () => {
  const u = ghUser();
  return u && !u.invalid ? u.login : "";
};
const cacheKey = (src, login) => CACHE + src.owner + (src.repo ? "/" + src.repo : "") + (login ? "@" + login : "");
/** The last result for this org, however old, without touching the network. */
export const cachedGithub = (src) => store.get(cacheKey(src, connectedLogin()), null);

export async function loadGithub(src, { force = false } = {}) {
  const login = connectedLogin();
  const key = cacheKey(src, login);
  const hit = store.get(key, null);
  if (hit && !force && Date.now() - hit.fetchedAt < TTL) return hit;

  const scope = src.repo ? `repo:${src.owner}/${src.repo}` : `user:${src.owner}`;
  const search = (q, n) => get(`/search/issues?q=${encodeURIComponent(q)}&sort=updated&order=desc&per_page=${n}`);
  const [repos, issues, mine, mineIssues] = await Promise.all([
    src.repo
      ? get(`/repos/${src.owner}/${src.repo}`).then((r) => [r])
      : get(`/users/${src.owner}/repos?sort=pushed&per_page=6`),
    search(`${scope} is:issue is:open label:"good first issue"`, 6).then((r) => r.items || []),
    login ? search(`${scope} is:pr author:${login}`, 50) : null,
    login ? search(`${scope} is:issue author:${login}`, 1) : null,
  ]);
  const prs = mine ? (mine.items || []).map(slimPr) : [];
  const count = (state) => prs.filter((p) => p.state === state).length;
  const out = {
    repos: repos.filter((r) => !r.archived).map(slimRepo),
    issues: issues.map(slimIssue),
    // Counts are exact up to 50 pull requests, which covers any pre-GSoC contributor.
    mine: mine
      ? {
          total: mine.total_count || 0,
          merged: count("merged"),
          open: count("open"),
          closed: count("closed"),
          issues: mineIssues?.total_count || 0,
          last: prs[0]?.updated || null,
          prs: prs.slice(0, 8),
        }
      : null,
    fetchedAt: Date.now(),
  };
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
