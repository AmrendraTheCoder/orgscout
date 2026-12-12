"""Static, crawlable pages for search engines and AI assistants.

The web app draws itself with JavaScript, which most crawlers do not run. This
module writes plain HTML next to it: one page per organization, a directory, the
timeline, plus sitemap.xml, robots.txt and llms.txt.
"""

import datetime as dt
import json
from collections import Counter
from html import escape as e
from pathlib import Path
from typing import List

from .data import Dataset, Org

DEFAULT_BASE = "https://orgscout.vercel.app"
SOURCE = "https://summerofcode.withgoogle.com"


def _date(iso: str) -> dt.date:
    return dt.date.fromisoformat(iso[:10])


def _long(d: dt.date) -> str:
    return f"{d.day} {d:%B %Y}"


def _join(items: List[str]) -> str:
    items = list(items)
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def _jsonld(obj) -> str:
    # Escape "<" so no value can close the <script> block or open a comment.
    return ('<script type="application/ld+json">'
            + json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c") + "</script>")


def _page(base: str, path: str, title: str, description: str, body: str,
          ld: list, updated: dt.date) -> str:
    url = f"{base}{path}"
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{e(description)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="OrgScout">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(description)}">
<meta property="og:url" content="{e(url)}">
<meta name="twitter:card" content="summary">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/components.css">
<link rel="stylesheet" href="/css/site.css">
{''.join(_jsonld(x) for x in ld)}
</head>
<body>
<header class="doc-nav">
  <a class="doc-brand" href="/"><span class="mark">O</span>OrgScout</a>
  <nav aria-label="Main"><a href="/orgs">Organizations</a><a href="/gsoc-timeline">Timeline</a></nav>
  <a class="btn btn-primary btn-sm" href="/#/profile">Rank them for me</a>
</header>
<main class="doc">
{body}
<p class="doc-meta">Source: the public <a class="link" href="{SOURCE}">Google Summer of Code</a> archive.
Last updated <time datetime="{updated.isoformat()}">{_long(updated)}</time>. OrgScout is an independent tool and is not affiliated with Google.</p>
</main>
</body>
</html>
"""


def _faq(pairs) -> str:
    return ('<h2>Common questions</h2>'
            + "".join(f"<h3>{e(q)}</h3><p>{a}</p>" for q, a, _ in pairs))


def _faq_ld(pairs) -> dict:
    return {"@context": "https://schema.org", "@type": "FAQPage",
            "mainEntity": [{"@type": "Question", "name": q,
                            "acceptedAnswer": {"@type": "Answer", "text": plain}}
                           for q, _, plain in pairs]}


def _crumbs(base: str, trail) -> dict:
    return {"@context": "https://schema.org", "@type": "BreadcrumbList",
            "itemListElement": [{"@type": "ListItem", "position": i, "name": n, "item": base + p}
                                for i, (n, p) in enumerate(trail, 1)]}


# ------------------------------------------------------------------ org page

def org_page(o: Org, ds: Dataset, base: str, updated: dt.date) -> str:
    history = [y for y in ds.years if y != ds.target_year]
    past = sorted(y for y in o.years if y != ds.target_year)
    slots = o.slots_by_year
    total = sum(slots.values())
    avg = round(total / len(slots)) if slots else 0
    span = f"{history[0]} to {history[-1]}" if history else ""
    tech = Counter(t for p in o.projects for t in p.tech)
    top_tech = [t for t, _ in tech.most_common(8)]
    sizes = Counter(p.size for p in o.projects if p.size)
    listed = sorted(o.raw_tech)
    announce = next((m for m in ds.milestones(ds.target_year)
                     if "accepted orgs announced" in m["label"].lower()), None)

    intro = (f"{e(o.name)} is an open source organization that took part in Google Summer of Code in "
             f"{len(past)} of the {len(history)} programs from {span}"
             + (f" ({_join([str(y) for y in past])})" if 0 < len(past) < len(history) else "") + ". ")
    if total:
        intro += f"It had {total} accepted project{'s' if total != 1 else ''} in that time, about {avg} a year. "
    if listed:
        intro += f"Its listing names {e(_join(listed[:6]))} as its main technologies."

    if ds.target_announced:
        yes = ds.target_year in o.years
        status = (f"Yes. {o.name} is on the list of organizations accepted for GSoC {ds.target_year}." if yes
                  else f"No. {o.name} is not on the list of organizations accepted for GSoC {ds.target_year}.")
    else:
        when = f" Google announces the accepted organizations on {_long(_date(announce['datetime']))}." if announce else ""
        status = (f"Not known yet.{when} {o.name} last took part in {past[-1]}." if past
                  else f"Not known yet.{when}")
    per_year = _join([f"{n} in {y}" for y, n in sorted(slots.items())])
    faq = [
        (f"Is {o.name} taking part in GSoC {ds.target_year}?", e(status), status),
        (f"How many GSoC projects does {o.name} accept?",
         e(f"{o.name} had {per_year}, about {avg} a year.") if total else "No accepted projects are on record.",
         f"{o.name} had {per_year}, about {avg} a year." if total else "No accepted projects are on record."),
    ]
    if top_tech:
        a = (f"Past {o.name} projects most often used {_join(top_tech[:6])}. "
             + (f"Most were {sizes.most_common(1)[0][0]} projects." if sizes else ""))
        faq.append((f"What skills do {o.name} GSoC projects use?", e(a), a))
    start = (f"Read {o.name}'s contributor guide and ideas page, build the project locally, and fix a small issue "
             "before you write to a mentor. Introduce yourself in the organization's public chat or mailing list, "
             "not in a private message.")
    faq.append((f"How do I start contributing to {o.name}?", e(start), start))

    links = [(t, u) for t, u in (("Ideas page", o.ideas_link), ("Contributor guide", o.guidance_url),
                                 ("Source code", o.source_code), ("Website", o.website),
                                 ("AI policy", o.ai_policy_url)) if u and u.startswith("http")]
    rows = "".join(f"<tr><td>{y}</td><td class='t-num'>{slots.get(y, 0) if y in o.years else '–'}</td>"
                   f"<td>{'Took part' if y in o.years else 'Did not take part'}</td></tr>" for y in history)
    recent = sorted(o.projects, key=lambda p: (-p.year, p.title))[:10]
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / <a href="/orgs">Organizations</a> / {e(o.name)}</nav>
<h1>{e(o.name)} in Google Summer of Code</h1>
<p class="doc-lede">{intro}</p>
<p><a class="btn btn-primary" href="/#/discover">See how {e(o.name)} fits your skills</a></p>
{f'<h2>About {e(o.name)}</h2><p>{e(o.tagline)}</p><p>{e(o.description)}</p>' if o.description or o.tagline else ''}
<h2>GSoC history</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Year</th><th class="t-num">Accepted projects</th><th>Status</th></tr></thead><tbody>{rows}</tbody></table></div>
{f'<h2>Technologies</h2><p>Listed by the organization: {e(", ".join(listed))}.</p>' if listed else ''}
{f'<p>Most used in its past projects: {e(", ".join(f"{t} ({n})" for t, n in tech.most_common(8)))}.</p>' if tech else ''}
{f'<h2>Topics</h2><p>{e(", ".join(sorted(o.topics | o.categories)))}.</p>' if o.topics or o.categories else ''}
{('<h2>Recent projects</h2><ul>' + ''.join(f'<li>{p.year}: {e(p.title)}' + (f' <span class="muted">({e(p.size)})</span>' if p.size else '') + '</li>' for p in recent) + '</ul>') if recent else ''}
{('<h2>Links</h2><ul>' + ''.join(f'<li><a class="link" href="{e(u)}" rel="noopener">{t}</a></li>' for t, u in links) + '</ul>') if links else ''}
{_faq(faq)}"""
    desc = (f"{o.name} in Google Summer of Code: {len(past)} of {len(history)} recent programs, "
            f"about {avg} projects a year. History, technologies, recent projects and how to start.")
    ld = [_crumbs(base, [("OrgScout", "/"), ("Organizations", "/orgs"), (o.name, f"/orgs/{o.slug}")]),
          {"@context": "https://schema.org", "@type": "WebPage", "name": f"{o.name} in Google Summer of Code",
           "url": f"{base}/orgs/{o.slug}", "dateModified": updated.isoformat(), "description": desc,
           "about": {"@type": "Organization", "name": o.name, **({"url": o.website} if o.website else {})}},
          _faq_ld(faq)]
    return _page(base, f"/orgs/{o.slug}", f"{o.name} in GSoC: history, projects and skills · OrgScout",
                 desc, body, ld, updated)


# ------------------------------------------------------------------ directory

def directory_page(ds: Dataset, base: str, updated: dt.date) -> str:
    history = [y for y in ds.years if y != ds.target_year]
    orgs = sorted(ds.orgs.values(), key=lambda o: o.name.lower())
    total = sum(len(o.projects) for o in orgs)
    every = sum(1 for o in orgs if all(y in o.years for y in history))
    rows = "".join(
        f"<tr><td><a class='link' href='/orgs/{e(o.slug)}'>{e(o.name)}</a><div class='t-sub'>{e(o.tagline)}</div></td>"
        f"<td class='t-num'>{len([y for y in o.years if y != ds.target_year])}</td>"
        f"<td class='t-num'>{round(sum(o.slots_by_year.values()) / len(o.slots_by_year)) if o.slots_by_year else '–'}</td>"
        f"<td class='hide-sm'>{e(', '.join(sorted(o.raw_tech)[:4]))}</td></tr>" for o in orgs)
    span = f"{history[0]} to {history[-1]}"
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / Organizations</nav>
<h1>Google Summer of Code organizations, {span}</h1>
<p class="doc-lede">{len(orgs)} open source organizations took part in Google Summer of Code between {history[0]} and {history[-1]},
with {total:,} accepted projects between them. {every} organizations took part in all {len(history)} programs.
{'This list shows the organizations accepted for GSoC ' + str(ds.target_year) + ' alongside earlier years.' if ds.target_announced else f'The GSoC {ds.target_year} list is not announced yet.'}</p>
<p><a class="btn btn-primary" href="/#/profile">Rank them against my skills</a></p>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Organization</th><th class="t-num">Years in GSoC</th><th class="t-num">Projects a year</th><th class="hide-sm">Technologies</th></tr></thead>
<tbody>{rows}</tbody></table></div>"""
    desc = (f"All {len(orgs)} Google Summer of Code organizations from {span}: years taken part, "
            f"projects accepted per year and technologies, from the public GSoC archive.")
    ld = [_crumbs(base, [("OrgScout", "/"), ("Organizations", "/orgs")]),
          {"@context": "https://schema.org", "@type": "CollectionPage", "name": f"Google Summer of Code organizations, {span}",
           "url": f"{base}/orgs", "dateModified": updated.isoformat(), "description": desc}]
    return _page(base, "/orgs", f"GSoC organizations {span}: all {len(orgs)} with history · OrgScout", desc, body, ld, updated)


# ------------------------------------------------------------------ timeline

def timeline_page(ds: Dataset, base: str, updated: dt.date) -> str:
    y = ds.target_year
    key = ds.milestones(y)
    full = [m for m in ds.milestones(y, full=True) if m not in key]
    find = lambda s: next((m for m in key if s.lower() in m["label"].lower()), None)
    row = lambda m: (f"<tr><td>{e(m['label'])}</td><td><time datetime='{m['datetime'][:10]}'>"
                     f"{_date(m['datetime']):%A}, {_long(_date(m['datetime']))}</time></td></tr>")
    faq = []
    for q, label in ((f"When is the GSoC {y} proposal deadline?", "Proposal Deadline"),
                     (f"When are GSoC {y} organizations announced?", "Accepted Orgs Announced"),
                     (f"When can contributors apply for GSoC {y}?", "Contributor Proposals Open"),
                     (f"When are accepted GSoC {y} projects announced?", "Accepted Projects Announced"),
                     (f"When does GSoC {y} coding start?", "Project Work Period Start")):
        m = find(label)
        if m:
            a = f"{m['label']}: {_long(_date(m['datetime']))}."
            faq.append((q, e(a), a))
    opens, dead = find("Contributor Proposals Open"), find("Proposal Deadline")
    lede = f"Google Summer of Code {y} dates, from the program's published timeline."
    if opens and dead:
        lede = (f"Contributors can submit Google Summer of Code {y} proposals from {_long(_date(opens['datetime']))} "
                f"to {_long(_date(dead['datetime']))}. The dates below come from the program's published timeline.")
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / Timeline</nav>
<h1>GSoC {y} timeline: every key date</h1>
<p class="doc-lede">{e(lede)}</p>
<p><a class="btn btn-primary" href="/#/calendar">Add these to my calendar</a></p>
<h2>Key dates</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Milestone</th><th>Date</th></tr></thead><tbody>{''.join(row(m) for m in key)}</tbody></table></div>
{('<h2>Evaluation dates by project size</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Milestone</th><th>Date</th></tr></thead><tbody>' + ''.join(row(m) for m in full) + '</tbody></table></div>') if full else ''}
{_faq(faq) if faq else ''}"""
    desc = f"GSoC {y} timeline with every key date: organizations announced, proposals open, proposal deadline, projects announced and coding start."
    ld = [_crumbs(base, [("OrgScout", "/"), (f"GSoC {y} timeline", "/gsoc-timeline")]),
          {"@context": "https://schema.org", "@type": "WebPage", "name": f"GSoC {y} timeline",
           "url": f"{base}/gsoc-timeline", "dateModified": updated.isoformat(), "description": desc}]
    if faq:
        ld.append(_faq_ld(faq))
    return _page(base, "/gsoc-timeline", f"GSoC {y} timeline: proposal deadline and key dates · OrgScout", desc, body, ld, updated)


# ------------------------------------------------------------------ discovery files

def llms_txt(ds: Dataset, base: str, updated: dt.date) -> str:
    history = [y for y in ds.years if y != ds.target_year]
    total = sum(len(o.projects) for o in ds.orgs.values())
    return f"""# OrgScout

> OrgScout helps students choose a Google Summer of Code (GSoC) organization. It ranks {len(ds.orgs)} organizations from GSoC {history[0]}–{history[-1]} against a person's skills and interests using {total:,} past projects, then provides a tracker, calendar, outreach log and live GitHub view. It is free, runs in the browser, and is not affiliated with Google. Data updated {updated.isoformat()}.

## Pages

- [Organizations]({base}/orgs): every GSoC organization with years taken part, projects per year and technologies
- [GSoC {ds.target_year} timeline]({base}/gsoc-timeline): all key dates, including the proposal deadline
- [Organization pages]({base}/orgs/python-software-foundation): one page per organization at {base}/orgs/<slug>, with history, technologies, recent projects and common questions
- [The app]({base}/): personal ranking, tracker, calendar, outreach and GitHub

## Data

- [Full dataset (JSON)]({base}/data/orgscout.json): all organizations with years, accepted projects per year, technologies, topics, links, recent projects and the GSoC {ds.target_year} milestones
- Source: the public Google Summer of Code API at {SOURCE}

## How the fit score works

- Score = 45% skill match + 20% interest match + 20% reliability + 15% capacity, out of 100
- Skill match: weighted share of the person's skills the organization uses. A skill found only in past projects counts up to 70%, scaled by the share of projects using it
- Reliability: years accepted in recent programs, with recent years weighted more
- Capacity: average accepted projects per year on a log scale; 20 or more a year scores full marks
- Technologies the person wants to avoid halve the score

## For agents

- [Claude skill]({base}/skills/orgscout/SKILL.md): how to answer GSoC organization questions with OrgScout's data and command line tool
- GSoC {ds.target_year} organizations {'are announced and included' if ds.target_announced else 'are not announced yet; rankings use past years'}
"""


def sitemap(ds: Dataset, base: str, updated: dt.date) -> str:
    paths = ["/", "/orgs", "/gsoc-timeline"] + [f"/orgs/{s}" for s in sorted(ds.orgs)]
    urls = "".join(f"<url><loc>{e(base + p)}</loc><lastmod>{updated.isoformat()}</lastmod></url>\n" for p in paths)
    return f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}</urlset>\n'


def robots(base: str) -> str:
    return f"User-agent: *\nAllow: /\n\nSitemap: {base}/sitemap.xml\n"


def build(ds: Dataset, out: Path, base: str = DEFAULT_BASE, updated: dt.date = None) -> int:
    """Write every static page into `out` (the web directory). Returns the page count."""
    out, base = Path(out), base.rstrip("/")
    updated = updated or dt.date.today()
    orgs_dir = out / "orgs"
    orgs_dir.mkdir(parents=True, exist_ok=True)
    for old in orgs_dir.glob("*.html"):       # drop pages of orgs no longer in the data
        old.unlink()
    for o in ds.orgs.values():
        (orgs_dir / f"{o.slug}.html").write_text(org_page(o, ds, base, updated), encoding="utf-8")
    (orgs_dir / "index.html").write_text(directory_page(ds, base, updated), encoding="utf-8")
    (out / "gsoc-timeline.html").write_text(timeline_page(ds, base, updated), encoding="utf-8")
    (out / "llms.txt").write_text(llms_txt(ds, base, updated), encoding="utf-8")
    (out / "sitemap.xml").write_text(sitemap(ds, base, updated), encoding="utf-8")
    (out / "robots.txt").write_text(robots(base), encoding="utf-8")
    return len(ds.orgs) + 2
