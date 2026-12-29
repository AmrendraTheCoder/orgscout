// Check every public page for SEO mistakes. Runs in the tests, so a bad page cannot be released.
//   node tools/seo-check.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
const web = fileURLToPath(new URL("../web/", import.meta.url)), base = "https://orgscout.vercel.app";
const APP = new Set(["home", "plan", "discover", "tracker", "proposals", "calendar", "outreach", "github", "assistant", "profile", "welcome"]);
const un = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
const pages = new Map(), problems = [], bad = (p, m) => problems.push(`${p}: ${m}`);
(function walk(dir, at) {
  for (const f of readdirSync(dir)) {
    if (["vendor", "data", "js", "css", "fonts", "icons", "skills"].includes(f) || f.startsWith("_")) continue;
    if (statSync(dir + f).isDirectory()) walk(dir + f + "/", at + f + "/");
    else if (f.endsWith(".html")) pages.set(("/" + at + f).replace(/(\/)?index\.html$/, "").replace(/\.html$/, "") || "/", readFileSync(dir + f, "utf8"));
  }
})(web, "");
const one = (s, re) => { const m = [...s.matchAll(re)]; return m.length === 1 ? un(m[0][1]) : null; };
const titles = new Map(), descs = new Map(), linksIn = new Map();
let words = 0;
for (const [p, s] of pages) {
  const title = one(s, /<title>([^<]*)<\/title>/g), desc = one(s, /<meta name="description" content="([^"]*)"/g), canon = one(s, /<link rel="canonical" href="([^"]*)"/g);
  if (!title) bad(p, "needs exactly one title"); else { if (title.length > 65) bad(p, `title is ${title.length} characters`); if (titles.has(title)) bad(p, `same title as ${titles.get(title)}`); titles.set(title, p); }
  if (!desc) bad(p, "needs a description"); else { if (desc.length > 165 || desc.length < 60) bad(p, `description is ${desc.length} characters`); if (descs.has(desc)) bad(p, `same description as ${descs.get(desc)}`); descs.set(desc, p); }
  if (canon !== base + p) bad(p, `canonical is ${canon}`);
  if ((s.match(/<h1[\s>]/g) || []).length !== 1) bad(p, "needs exactly one h1");
  if (!s.includes('name="viewport" content="width=device-width, initial-scale=1"')) bad(p, "no mobile viewport");
  if (!s.includes('property="og:image"')) bad(p, "no share image");
  if (/<meta name="robots"[^>]*noindex/.test(s)) bad(p, "is hidden from search engines");
  for (const m of s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { if (!JSON.parse(m[1])["@type"]) bad(p, "structured data has no type"); } catch { bad(p, "structured data does not parse"); } }
  const n = s.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ").split(/\s+/).length; words += n;
  if (n < 150) bad(p, `only ${n} words`);
  for (const m of s.matchAll(/<a[^>]+href=["'](\/[^"'#?]*)/g)) {
    const to = m[1].replace(/\/$/, "") || "/";
    if (to !== p) linksIn.set(to, (linksIn.get(to) || 0) + 1);
    if (!pages.has(to) && !APP.has(to.slice(1)) && !existsSync(web + to.slice(1))) bad(p, `broken link to ${to}`);
  }
}
const map = new Set([...readFileSync(web + "sitemap.xml", "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => un(m[1]).slice(base.length) || "/"));
for (const p of pages.keys()) { if (!map.has(p)) bad(p, "not in the sitemap"); if (p !== "/" && (linksIn.get(p) || 0) < 1) bad(p, "no page links to it"); }
for (const p of map) if (!pages.has(p)) bad(p, "in the sitemap but does not exist");
if (!/Sitemap: /.test(readFileSync(web + "robots.txt", "utf8"))) bad("/robots.txt", "does not name the sitemap");
const orgs = [...pages.keys()].filter((p) => p.startsWith("/orgs/")).map((p) => linksIn.get(p) || 0).sort((a, b) => a - b);
console.log(`${pages.size} pages, ${Math.round(words / pages.size)} words on average, organization pages have ${orgs[0]} to ${orgs.at(-1)} links in (median ${orgs[orgs.length >> 1]})`);
if (problems.length) { console.error(problems.slice(0, 40).join("\n") + (problems.length > 40 ? `\n... and ${problems.length - 40} more` : "")); process.exit(1); }
console.log("seo ok");
