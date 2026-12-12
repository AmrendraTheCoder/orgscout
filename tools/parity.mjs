// Check the JavaScript scoring against the Python CLI.
// Usage: python3 -m orgscout rank --profile P --top 400 --json > py.json
//        node tools/parity.mjs P py.json
import { readFileSync } from "node:fs";
import { prepare, rank, profileFromJSON } from "../web/js/scoring.js";

const [profilePath, pyPath] = process.argv.slice(2);
const data = JSON.parse(readFileSync(new URL("../web/data/orgscout.json", import.meta.url)));
const ctx = prepare(data);
const profile = profileFromJSON(JSON.parse(readFileSync(profilePath)), data.aliases);
const js = new Map(rank(ctx, profile).map((s) => [s.org.slug, s]));
const py = JSON.parse(readFileSync(pyPath));
let bad = 0;
for (const p of py) {
  const j = js.get(p.slug);
  const same = j && Math.abs(j.total - p.score) <= 0.1001
    && JSON.stringify(j.reasons) === JSON.stringify(p.reasons);
  if (!same) {
    bad++;
    if (bad <= 5) console.log("MISMATCH", p.slug, p.score, j?.total, p.reasons, j?.reasons);
  }
}
console.log(`${py.length} orgs compared, ${bad} mismatches`);
process.exit(bad ? 1 : 0);
