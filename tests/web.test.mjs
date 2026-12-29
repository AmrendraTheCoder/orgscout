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
const onDisk = readdirSync(js, { recursive: true }).filter((f) => f.endsWith(".js") && f !== "early.js").sort();
assert.deepEqual(onDisk, [...wanted].sort(), "a file in web/js is not used");
console.log("web ok");
