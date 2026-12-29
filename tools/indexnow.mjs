// Tell Bing, Yandex, Naver and other IndexNow search engines that pages are new or changed.
// ChatGPT and Copilot search use Bing's index. Google does not take part: use Search Console for it.
//   node tools/indexnow.mjs            every page in the sitemap
import { readFileSync, readdirSync } from "node:fs";
const web = new URL("../web/", import.meta.url), host = "orgscout.vercel.app";
const key = readdirSync(web).map((f) => /^([a-f0-9]{32})\.txt$/.exec(f)?.[1]).find(Boolean);   // public by design: it proves the site is ours
const urlList = [...readFileSync(new URL("sitemap.xml", web), "utf8").matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const res = await fetch("https://api.indexnow.org/indexnow", { method: "POST", signal: AbortSignal.timeout(20000), headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList }) });
const said = (await res.text()).slice(0, 300);
console.log(res.ok ? `${urlList.length} pages accepted (${res.status})` : `Not accepted (${res.status}): ${said}`);
process.exit(res.ok ? 0 : 1);
