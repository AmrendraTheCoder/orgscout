# OrgScout

Find the Google Summer of Code organizations that fit you, before GSoC 2027 opens.

OrgScout downloads the public GSoC data: every accepted org for 2022–2026 and all
5,000+ completed projects. It ranks the orgs against your skills and interests and
explains each score. Once the GSoC 2027 org list is published (18 Feb 2027), one
`fetch` switches the ranking to only the orgs accepted for 2027.

Plain Python 3.9+, standard library only.

## Web app

`web/` is a static site built on the same ranking. Everything you enter stays in
your browser's local storage.

| Page | What it does |
|---|---|
| Home | Next steps across your organizations, pipeline counts, best matches, GSoC dates. |
| Discover | Every organization ranked for you. Table or gallery, search and filters. |
| Game plan | The season in six phases with where you stand, a Targets view to mark each organization as target, backup or skip, an Ideas view to compare project ideas inside each organization on five checks, and a Map that shows how prepared you are at each target. |
| Tracker | Organizations you track, as a board or a table, across six stages. A Contributions view counts your merged and open pull requests per organization. |
| Proposals | Up to two proposals: the section checklist from Google's guide, status, draft link and mentor feedback. |
| Calendar | GSoC dates and your plan steps. Month or agenda, with `.ics` export. |
| Outreach | A log of people you contact, recent mentors from the GSoC archive, a playbook and message templates. |
| GitHub | Good first issues and recently active repositories, live from GitHub. Connect a token to see your own pull requests. |
| Assistant | Ask questions in plain language. Runs on Claude with the visitor's own Anthropic API key. |
| Profile | Upload a resume (PDF, Word or text) to fill in your skills, education, experience and projects. Skills, interests and tech to avoid, with a live preview. Imports and exports the CLI's `profile.json`. Backs up and restores the whole workspace as one file. |

Each page has its own address (`/discover`, `/tracker`, and so on), and Cmd/Ctrl+K
opens a quick jump to any page or organization. How the app is put together, why it
is fast and how Supabase fits in is in [ARCHITECTURE.md](ARCHITECTURE.md).

Tracking an organization creates a dated seven-step plan, worked backward from the
proposal deadline. Ticking a step moves the organization forward in the tracker.

### Connecting GitHub

The GitHub page works without signing in, at GitHub's limit of 60 requests an hour.
Connecting a personal access token raises that to 5,000, lists your own pull
requests in each tracked organization, and ticks the plan's "first pull request"
step when it finds one.

OrgScout only reads public data, so use a token with no scopes (classic) or
"Public repositories" access only (fine-grained). The app checks the token with
GitHub before saving it, shows who it belongs to and how many requests are left,
and warns if the token can write to your account. The token is kept in the
browser's local storage and sent only to `api.github.com`. Disconnect removes it.

### Assistant

The Assistant page is a chat that answers from OrgScout's data. It runs on Claude
with each visitor's own Anthropic API key, so the site has no server and no usage
bill. The key is checked with Anthropic before it is saved, kept in the browser's
local storage, and sent only to `api.anthropic.com`.

Claude does not receive the whole dataset. It calls five lookups that run in the
browser (`search_orgs`, `get_org`, `rank_orgs`, `get_timeline`,
`get_my_workspace`) and answers from their results. The visitor picks the model:
Claude Opus 5.5 (default), Sonnet 5.5 or Haiku 5.5. The chat is kept for the
visit only.

The official Anthropic SDK is bundled into `web/vendor/anthropic-sdk.js`, loaded
only when the assistant is used. Rebuild it with `tools/vendor-sdk.sh`.

Resumes are read in the browser. PDF reading uses Mozilla's pdf.js (Apache-2.0),
copied into `web/vendor` by `tools/vendor-pdfjs.sh` and loaded only when a PDF is
uploaded. A resume leaves the browser only when you ask Claude to read it, with your own key.

### Running it in production

| Need | How |
|---|---|
| Release | `tools/release.sh` runs the tests, deploys, checks the live site, and goes back to the previous version by itself if the check fails |
| Tests | `python3 -m pytest` and `npm install && npm test`. The second runs the real database rules and sync code against an in-memory Postgres. GitHub runs both on every push |
| Monitoring | `tools/health.mjs` checks pages, sign-in, privacy and p95 response time. GitHub runs it every six hours and emails the owner if it fails |
| Backups | Supabase keeps a copy from before the first change of each day, for 14 days. People restore their own from Profile > Earlier copies |
| Security | The policy in `vercel.json` lets the site load code only from itself and talk only to GitHub, Anthropic and Supabase. A new outside service must be added there |

## Environment variables

The site works with no configuration. Environment variables are only needed for
Supabase (accounts and sync, see [ARCHITECTURE.md](ARCHITECTURE.md)).

| Variable | What it is |
|---|---|
| `SUPABASE_URL` | Your project address, like `https://abc123.supabase.co` |
| `SUPABASE_ANON_KEY` | The anon (publishable) key. Safe to publish. Never the `service_role` key. |

Locally, copy the example file and fill it in. `.env` is ignored by git.

```bash
cp .env.example .env
node tools/serve.mjs          # serves /config.js straight from .env
```

On Vercel, add the same two variables, then deploy:

```bash
vercel env add SUPABASE_URL production
vercel env add SUPABASE_ANON_KEY production
vercel deploy --prod
```

On each deploy, `tools/write-config.mjs` writes them into `web/config.js`, which
the browser loads. Everything in that file is public, so the script refuses a
Supabase secret key and stops the deploy.

### Search engines and AI assistants

The app draws itself with JavaScript, which most crawlers do not run. `orgscout
site` writes plain HTML alongside it:

- `/orgs/<slug>`: one page per organization with its GSoC history, technologies,
  recent projects and common questions
- `/orgs`: the directory of all organizations
- `/gsoc-timeline`: every key date for the target year
- `/how-gsoc-works`: eligibility, selection, stipends and proposals from Google's own
  pages, with year-by-year numbers from the archive
- `sitemap.xml`, `robots.txt` and `llms.txt`

Every page has a canonical address, a description, structured data (breadcrumbs,
FAQ) and a "last updated" date taken from the last `fetch`. Pass `--base-url` if
the site lives somewhere other than orgscout.vercel.app.

`web/skills/orgscout/SKILL.md` is a Claude skill. Copy the `orgscout` folder into
`~/.claude/skills/` and Claude can answer GSoC questions from OrgScout's data and
command line tool.

```bash
orgscout fetch && orgscout export     # refresh web/data/orgscout.json
orgscout site                         # rebuild the public pages
node tools/serve.mjs                  # preview on http://localhost:4173
vercel deploy --prod                  # deploy (vercel.json serves web/)
```

The scoring in `web/js/scoring.js` is a port of `orgscout/scoring.py`;
`tools/parity.mjs` checks that both give the same scores and reasons. The design
system is described in [DESIGN.md](DESIGN.md).

After the 2027 organizations are announced on 18 Feb 2027, run `fetch`, `export`,
`site` and deploy again. The site then ranks only the accepted organizations.

## Quick start

```bash
pip install -e .            # or run as: python3 -m orgscout ...
orgscout fetch              # download data into ./data (~3 MB gzipped)
orgscout init               # write profile.json, then edit it
orgscout rank               # top 20 orgs for your profile
orgscout report             # orgscout-report.html, a shareable shortlist
```

No profile yet? Pass one inline:

```bash
orgscout rank --skills "python,django,react" --interests "machine learning,web"
```

## Commands

| Command | What it does |
|---|---|
| `fetch [--years ...] [--no-projects]` | Refresh the cache. Re-run after 18 Feb 2027 to pick up the 2027 orgs. |
| `init [-o FILE] [--force]` | Write an example `profile.json`. |
| `timeline [--full]` | GSoC 2027 deadlines with days remaining. |
| `rank [--top N] [--json] [--min-years N] [--confirmed \| --all]` | Ranked orgs, each with the reasons for its score. |
| `report [-o FILE] ...` | Self-contained HTML shortlist with score bars, links, recent projects and a filter box. |
| `org SLUG` | One org: years, projects per year, tech, contacts, recent projects, and your fit score. |
| `search WORDS...` | Find orgs by name, tech or topic. |
| `export [-o FILE]` | Write the two data files the web app reads: the core file and a details file beside it. |
| `site [-o DIR] [--base-url URL]` | Write the crawlable pages, sitemap, robots.txt and llms.txt. |

Global options: `--data-dir DIR` (or `$ORGSCOUT_DATA`) and `--year YYYY` (default 2027).

## Profile

```json
{
  "name": "Your Name",
  "skills": {"python": 3, "django": 2, "javascript": 2, "react": 1, "git": 2},
  "interests": ["machine learning", "web", "education"],
  "avoid": ["java"],
  "project_size": "medium"
}
```

Skills are weighted 1 (familiar) to 3 (strong). A plain list is also accepted
(every skill gets weight 2). Common aliases are normalized: `C++`, `c/c++`, `cpp`;
`js`, `javascript`; `ML`, `machine learning`.

## How the score works

```
score = 100 × (0.45 skill + 0.20 interest + 0.20 reliability + 0.15 capacity)
        × 0.5 if the org's stack includes something in "avoid"
```

- **skill**: weighted share of your skills the org uses. A skill in the org's own
  tags counts fully. A skill seen only in its past projects' tags counts up to 70%,
  scaled by how many of its projects use it (25% or more of them gets the full 70%).
  One stray project at a big umbrella org adds almost nothing. These matches are
  marked `*`.
- **interest**: share of your interests found in its own topics, categories,
  tagline or description (full credit), or in its past project topics (partial
  credit, scaled the same way, marked `*`).
- **reliability**: years accepted out of 2022–2026, with recent years weighted
  more. This is the best available signal for whether the org returns in 2027.
- **capacity**: average completed projects per year on a log scale, with 20 or more
  getting full marks. More slots mean better odds.

Before the 2027 list is out, every org from past years is ranked. Afterwards only
the 2027 orgs are ranked, marked ✓. Use `--all` to keep the old behaviour, or
`--confirmed` to force the new one.

## Suggested workflow for GSoC 2027

1. **Now to January:** `rank` and `report` to get a shortlist of 5–10 orgs. Use
   `org SLUG` to read each one's past projects and join their chat.
2. **18 Feb 2027:** `fetch` again. The ranking drops orgs that weren't accepted.
3. **15–30 Mar 2027:** proposals open. `timeline` keeps the deadlines in view.

## Development

```bash
pip install -e '.[dev]'
pytest
```

Tests use small fixture data and never touch the network.

## Data source

The public, unauthenticated JSON endpoints behind
[summerofcode.withgoogle.com](https://summerofcode.withgoogle.com):
`/api/program/`, `/api/program/<year>/organizations/` and `/api/projects/`.
The project list only includes projects that passed, so OrgScout doesn't report a
completion rate. OrgScout is not affiliated with Google.
