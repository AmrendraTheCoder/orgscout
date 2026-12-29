// Check that the live site works and is fast. Prints one JSON line per check, exits 1 if anything is wrong.
//   node tools/health.mjs [address]
// Runs after every release (tools/release.sh) and every six hours (.github/workflows/health.yml).
const base = (process.argv[2] || "https://orgscout.vercel.app").replace(/\/$/, "");
const SLOW_P95 = 1500;   // milliseconds
let failed = 0;
const log = (check, ok, more = {}) => { if (!ok) failed++; console.log(JSON.stringify({ time: new Date().toISOString(), level: ok ? "info" : "error", check, ok, ...more })); };
async function get(path) {
  const start = performance.now();
  const res = await fetch(base + path, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  const body = await res.text();
  return { res, body, ms: Math.round(performance.now() - start) };
}
async function check(name, path, test, status = 200) {
  try { const r = await get(path); const problem = r.res.status !== status ? `status ${r.res.status}` : test?.(r) || ""; log(name, !problem, { path, ms: r.ms, ...(problem ? { problem } : {}) }); return r; }
  catch (err) { log(name, false, { path, problem: err.message }); return null; }
}
await check("home", "/", ({ res, body }) => (!body.includes("/js/app.js") ? "app script missing" : !res.headers.get("content-security-policy") ? "no security policy" : ""));
for (const p of ["plan", "discover", "tracker", "profile"]) await check("route", "/" + p, ({ body }) => (body.includes("/js/app.js") ? "" : "not the app"));
await check("data", "/data/orgscout.json", ({ body }) => { const d = JSON.parse(body); return d.orgs.length < 100 ? `only ${d.orgs.length} organizations` : ""; });
await check("org page", "/orgs/uc-ospo", ({ body }) => (body.includes("<h1") ? "" : "no heading"));
await check("env not served", "/.env", null, 404);
const config = await check("config", "/config.js", ({ body }) => (/sb_secret_|service_role/.test(body) ? "a secret key is public" : ""));
const m = /"supabaseUrl": "([^"]+)",\s*"supabaseAnonKey": "([^"]+)"/.exec(config?.body || "");
if (m) {
  try {
    const headers = { apikey: m[2] }, signal = AbortSignal.timeout(15000);
    const s = await (await fetch(m[1] + "/auth/v1/settings", { headers, signal })).json();
    log("sign-in", !!s.external?.github, s.external?.github ? {} : { problem: "GitHub sign-in is off" });
    const t = await fetch(m[1] + "/rest/v1/workspaces?select=user_id&limit=1", { headers, signal });
    log("private data", t.status === 401, t.status === 401 ? {} : { problem: `signed-out request got ${t.status}` });
  } catch (err) { log("sign-in", false, { problem: err.message }); }
}
const times = [];
for (let i = 0; i < 20; i++) { try { times.push((await get(i % 2 ? "/" : "/data/orgscout.json")).ms); } catch { times.push(15000); } }
times.sort((a, b) => a - b);
log("speed", times[18] <= SLOW_P95, { p50: times[9], p95: times[18] });
process.exit(failed ? 1 : 0);
