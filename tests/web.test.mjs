// Resume reading, GitHub back-off and the config guard. No network.
import assert from "node:assert";
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
const R = await import("../web/js/resume.js"), G = await import("../web/js/github.js"), C = await import("../tools/write-config.mjs");

const text = "Asha Verma\nasha@example.com | github.com/ashav | Jaipur, India\nEDUCATION\nLNM Institute\tAug 2023 – May 2027\nB.Tech\nEXPERIENCE\nIntern\tJun 2025 – Present\nExample Corp\n• Cut p95\nPROJECTS\nparser\t2024\n• In Rust\nAWARDS\nWon it\t2024\nSKILLS\nLanguages: Python, C, Go";
const d = R.toDetails(R.structure(text));
assert.equal(d.name, "Asha Verma"); assert.equal(d.email, "asha@example.com"); assert.equal(R.githubUser(d.links), "ashav");
assert.equal(d.work[0].detail, "Example Corp"); assert.deepEqual(d.other, ["Awards"]); assert.equal(d.projects[0].title, "parser");
const found = R.findTerms(text, ["python", "c", "go", "rust", "java", "make"], { golang: "go" });
assert.deepEqual([...found].sort(), ["c", "go", "python", "rust"]);
assert.deepEqual(R.findTerms("I go to make rust proof things", ["go", "make", "rust"], {}), []);

let calls = 0, reply;
globalThis.fetch = async () => { calls++; if (reply instanceof Error) throw reply; return reply; };
const src = { owner: "x", repo: null }, limited = (h) => new Response("{}", { status: 403, headers: h });
reply = limited({ "x-ratelimit-remaining": "12" });
await assert.rejects(G.loadGithub(src), /may not have access/);          // refused, but not a limit: keep asking
reply = Object.assign(new Error("t"), { name: "TimeoutError" });
await assert.rejects(G.loadGithub(src), /took too long/);
reply = limited({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(Math.floor(Date.now() / 1000) + 600) });
await assert.rejects(G.loadGithub(src), /used up/);
calls = 0; await assert.rejects(G.loadGithub(src), /in about 1?\d min/); assert.equal(calls, 0);   // paused: GitHub is not asked again

const url = "https://a.supabase.co";
assert.equal(C.buildConfig({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x" }).supabaseAnonKey, "sb_publishable_x");
assert.throws(() => C.buildConfig({ SUPABASE_URL: url, SUPABASE_ANON_KEY: "sb_secret_x" }), /secret/);
assert.throws(() => C.buildConfig({ SUPABASE_URL: url }), /both/);
// The visitor count: once per browser a day, never for robots or local previews, and quiet when offline.
const { CONFIG } = await import("../web/config.js");
Object.assign(CONFIG, { supabaseUrl: url, supabaseAnonKey: "k" });
const visits = [];
globalThis.fetch = async (u, o) => { visits.push([String(u).split("/").pop(), o.body]); return Response.json(41); };
const agent = (userAgent, hostname) => { Object.defineProperty(globalThis, "navigator", { value: { userAgent }, configurable: true }); globalThis.location = { hostname }; };
agent("Mozilla/5.0 Safari", "orgscout.vercel.app");
const { countVisit, githubStars } = await import("../web/js/visit.js");
await countVisit(); await countVisit();
assert.deepEqual(visits, [["count_visit", '{"first_time":true}'], ["visitor_total", "{}"], ["visitor_total", "{}"]]);   // importing it counted once
mem["orgscout-site.visit"] = '"2020-01-01"'; visits.length = 0;
assert.equal(await countVisit(), 41); assert.deepEqual(visits, [["count_visit", '{"first_time":false}']]);      // back on another day: a visit, not a new visitor
for (const [ua, host] of [["Googlebot/2.1", "orgscout.vercel.app"], ["Mozilla/5.0", "localhost"]]) { agent(ua, host); delete mem["orgscout-site.visit"]; visits.length = 0; await countVisit(); assert.equal(visits[0][0], "visitor_total"); }
globalThis.fetch = async () => { throw new Error("offline"); };
assert.equal(await countVisit(), null); assert.equal(await githubStars(), null);
globalThis.fetch = async () => Response.json({ stargazers_count: 7 });
assert.equal(await githubStars(), 7);

// The second visit: whatever the counters saved must not get in the app's way, and nor must a damaged old value.
assert.ok(mem["orgscout-site.stars"] && !Object.keys(mem).some((k) => /^orgscout\.(visit|stars)/.test(k)));
mem["orgscout.stars"] = '{"n":0,"at":1}';
await import("../web/js/state.js?second-visit");
mem["orgscout.stars"] = '["zulip"]';
assert.ok((await import("../web/js/state.js?old-stars")).S.tracked.zulip);   // the old list still carries over

// Every file the app loads is preloaded, and nothing else is.
const { readFileSync, readdirSync, existsSync } = await import("node:fs");
const js = new URL("../web/js/", import.meta.url), wanted = new Set();
(function follow(file) {
  if (wanted.has(file)) return;
  wanted.add(file);
  const code = readFileSync(new URL(file, js), "utf8");
  for (const m of code.matchAll(/(?:from|^import) "(\.{1,2}\/[^"]+)"/gm)) { const to = new URL(m[1], new URL(file, js)); if (to.href.startsWith(js.href)) { assert.ok(existsSync(to), `${file} imports a missing file: ${m[1]}`); follow(to.href.slice(js.href.length)); } }
})("app.js");
const preloaded = [...readFileSync(new URL("../web/index.html", import.meta.url), "utf8").matchAll(/modulepreload" href="\/js\/([^"]+)"/g)].map((m) => m[1]);
assert.deepEqual([...preloaded].sort(), [...wanted].sort());
const onDisk = readdirSync(js, { recursive: true }).filter((f) => f.endsWith(".js") && !["early.js", "theme.js"].includes(f)).sort();
assert.deepEqual(onDisk, [...wanted].sort(), "a file in web/js is not used");

// Themes: the choice survives a visit, and dark.css covers every colour the light theme sets.
const css = (f) => readFileSync(new URL(`../web/css/${f}`, import.meta.url), "utf8");
const names = (f) => new Set([...css(f).replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/(--[\w-]+):\s*([^;]+)/g)].filter((m) => /#|rgb/.test(m[2])).map((m) => m[1]));
const dark = names("dark.css");
assert.deepEqual([...names("tokens.css")].filter((n) => !dark.has(n)), [], "a colour has no dark value");
assert.ok(!/prefers-color-scheme/.test(["tokens.css", "components.css", "app.css", "site.css"].map(css).join("")), "dark colours belong in dark.css");
{
  const on = {}, link = { dataset: { scheme: "dark" }, media: "" }, bar = { dataset: { scheme: "light" }, media: "" }, saved = {};
  const button = (t) => ({ dataset: { themeSet: t }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, closest() { return this; } });
  const btns = ["light", "dark", "system"].map(button);
  const run = () => new Function("document", "localStorage", "addEventListener", readFileSync(new URL("theme.js", js), "utf8"))(
    { documentElement: { dataset: on, setAttribute() {}, removeAttribute() {} }, querySelectorAll: (s) => (s === "[data-scheme]" ? [link, bar] : btns), addEventListener: (t, f) => (on["_" + t] = f) },
    { getItem: (k) => saved[k] ?? null, setItem: (k, v) => (saved[k] = v) }, () => {});
  run(); assert.equal(on.theme, "system"); assert.equal(link.media, "(prefers-color-scheme: dark)");
  on._click({ target: btns[0] }); assert.equal(on.theme, "light"); assert.equal(link.media, "not all"); assert.equal(bar.media, "all"); assert.equal(btns[0].attrs["aria-pressed"], "true");
  run(); assert.equal(on.theme, "light");
  on._click({ target: btns[1] }); assert.equal(link.media, "all");
  saved["orgscout-site.theme"] = "purple"; run(); assert.equal(on.theme, "system");
}
console.log("web ok");
