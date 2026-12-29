// The two public numbers on the welcome page: visitors, and stars on GitHub.
// Loaded by the app and by every public page. Importing it counts the visit.
//
// A visitor is a browser seen for the first time. The database keeps one row per
// day with two totals, and nothing about who came. See "Visitor count" in supabase/schema.sql.

import { CONFIG } from "../config.js";

const REPO = "AmrendraTheCoder/orgscout";
// Not "orgscout.": that prefix belongs to the person's workspace in state.js.
const SEEN = "orgscout-site.visit"; // the last day this browser was counted
const STARS = "orgscout-site.stars"; // { n, at }, so GitHub is asked at most once an hour

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
const isRobot = () =>
  navigator.webdriver || /bot|crawl|spider|slurp|preview|lighthouse|headless/i.test(navigator.userAgent);
const isLocal = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

/** Count this browser at most once a day, and return the number of visitors so far (or null). */
export async function countVisit() {
  if (!CONFIG.supabaseUrl) return null;
  const today = new Date().toISOString().slice(0, 10),
    last = read(SEEN);
  // Where nothing can be remembered, only read the total. Counting would add a new visitor on every page.
  const count = last !== today && !isRobot() && !isLocal() && write(SEEN, today);
  try {
    const res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/${count ? "count_visit" : "visitor_total"}`, {
      method: "POST",
      headers: { apikey: CONFIG.supabaseAnonKey, "Content-Type": "application/json" },
      body: JSON.stringify(count ? { first_time: !last } : {}),
      signal: AbortSignal.timeout(10000),
    });
    const n = res.ok ? await res.json() : null;
    return Number.isInteger(n) ? n : null;
  } catch {
    return null;
  }
}

/** Stars on GitHub, or null if it cannot be read. */
export async function githubStars() {
  const old = read(STARS);
  if (old && Date.now() - old.at < 3600000) return old.n;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}`, { signal: AbortSignal.timeout(10000) });
    const n = res.ok ? (await res.json()).stargazers_count : null;
    if (!Number.isInteger(n)) return old?.n ?? null;
    write(STARS, { n, at: Date.now() });
    return n;
  } catch {
    return old?.n ?? null;
  }
}

const visitors = countVisit();

/** Put the numbers into the page. An element stays hidden until its number is known and above zero. */
export async function showCounts() {
  const show = (selector, n) =>
    document.querySelectorAll(selector).forEach((el) => {
      el.hidden = !n;
      if (n) el.querySelector("b").textContent = n.toLocaleString("en-US");
    });
  await Promise.all([
    visitors.then((n) => show("[data-visitors]", n)),
    githubStars().then((n) => show("[data-stars]", n)),
  ]);
}
