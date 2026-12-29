---
name: orgscout
description: Answer questions about Google Summer of Code (GSoC) organizations using OrgScout's data and command line tool. Use when someone asks which GSoC org fits their skills, how reliable or large an org is, what an org's past projects used, when GSoC deadlines are, or wants a shortlist or plan for applying to GSoC.
---

# OrgScout

OrgScout ranks Google Summer of Code organizations against a person's skills and
interests. It has a web app, a public dataset and a Python command line tool. This
skill tells you how to use each to answer GSoC questions with real data instead of
memory.

## Pick a source

| You have | Use |
|---|---|
| Web access only | The public dataset and pages (below) |
| A shell with the `orgscout` repo or package | The command line tool |
| Neither | Say so. Do not guess org history or dates from memory |

## Public dataset and pages

- Dataset: `https://orgscout.vercel.app/data/orgscout.json` (about 0.9 MB)
- Per-org extras: `https://orgscout.vercel.app/data/orgscout-details.json`, an object
  keyed by slug with `recent`, `mentors` and `contacts`
- How GSoC works (rules and numbers): `https://orgscout.vercel.app/how-gsoc-works`
- One page per org: `https://orgscout.vercel.app/orgs/<slug>`
- All orgs: `https://orgscout.vercel.app/orgs`
- Timeline: `https://orgscout.vercel.app/gsoc-timeline`
- Summary for agents: `https://orgscout.vercel.app/llms.txt`

Dataset shape:

```
generatedAt      unix seconds; say how old the data is when it matters
targetYear       the upcoming program, e.g. 2027
targetAnnounced  false until Google publishes that year's organizations
years            program years that have organization data
milestones[]     { label, at } for the target year
aliases          tag spellings mapped to canonical ones ("js" -> "javascript")
orgs[]
  slug, name, tagline, description
  website, source, ideas, guide, ai     links; `ai` is the org's AI policy
  years[]        years the org was accepted
  slots          { "2025": 14, ... } completed projects per year
  tech[], topics[], cats[]   normalized tags; rawTech[] is as the org wrote them
  sizes          { small, medium, large } counts of past project sizes
  pt[], pp[]     distinct tech and topic tags seen in its past projects
  pj[]           one [techIndexes, topicIndexes] pair per past project, indexing pt and pp
```

`orgscout-details.json`, keyed by slug:

```
  recent[]       { y, t, s, u }: year, title, size, code link
  mentors[]      { n, c, y }: name, projects mentored, last year (two most recent years)
  contacts       public chat and mailing list links
```

## Command line tool

Needs Python 3.9+. From the repo: `pip install -e .`, or run `python3 -m orgscout`.

```bash
orgscout fetch                      # download GSoC data into ./data (run first)
orgscout rank --skills "python,rust" --interests "compilers" --top 10 --json
orgscout rank --profile profile.json --min-years 3
orgscout org <slug> --projects 10   # history, tech, contacts, recent projects
orgscout search rust compiler       # find orgs by name, tech or topic
orgscout timeline                   # deadlines with days remaining
orgscout report -o shortlist.html   # shareable HTML shortlist
orgscout export                     # rebuild web/data/orgscout.json
orgscout site                       # rebuild the public pages, sitemap and llms.txt
```

`profile.json`:

```json
{"name": "Ada", "skills": {"python": 3, "django": 2}, "interests": ["machine learning"],
 "avoid": ["php"], "project_size": "medium"}
```

Skill levels: 1 familiar, 2 comfortable, 3 strong. `rank --json` returns, per org,
`slug`, `name`, `score`, `parts` (skill, interest, reliability, capacity as 0–1),
`confirmed`, `reasons` and `ideas`.

## How the score works

```
score = 100 × (0.45 skill + 0.20 interest + 0.20 reliability + 0.15 capacity)
        × 0.5 if the org lists a technology the person wants to avoid
```

- **skill**: weighted share of the person's skills the org uses. A skill in the
  org's own tags counts fully. One seen only in past projects counts up to 70%,
  scaled by the share of projects using it (25% of projects earns the full 70%).
  These are marked `*` in the reasons.
- **interest**: share of interests found in the org's topics, categories, tagline or
  description, with the same partial credit for past project topics.
- **reliability**: years accepted, recent years weighted more.
- **capacity**: average completed projects a year on a log scale; 20+ is full marks.

## Answering well

1. Ask for skills (with rough levels) and interests if you do not have them. A
   ranking without them only reflects history and size.
2. Give five to ten orgs, each with its score and the reasons. Do not present the
   score as a chance of acceptance. It measures fit, not odds.
3. Until `targetAnnounced` is true, say that the list for the target year is not
   out and that the ranking uses past years. An org's past participation does not
   guarantee it returns.
4. Quote dates from `milestones` or `orgscout timeline`, never from memory. A person
   may submit up to two proposals and be accepted to one.
5. For "how do I reach mentors": point to the org's public chat or mailing list
   first, a small merged pull request before any direct message, and the org's AI
   policy if `ai` is set. Mentor names in the data come from the public GSoC
   archive; do not suggest mass messaging them.
6. Link the org's page (`/orgs/<slug>`) and its ideas page so the person can check.

## Limits

- The archive lists only projects that passed, so there is no completion rate.
- Tags are written by the orgs and vary; matching is by whole word after aliases.
- The dataset is a snapshot. Check `generatedAt`, and run `orgscout fetch` for
  current data.
- OrgScout is independent and not affiliated with Google.
