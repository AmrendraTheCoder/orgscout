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

from . import hubs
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


def _title(title: str, limit: int = 60) -> str:
    """Add the site name only where it still fits in a search result."""
    full = f"{title} · OrgScout"
    return full if len(full) <= limit else title


def _clip(text: str, limit: int = 158) -> str:
    """Shorten to whole words, so a description is not cut mid-word in results."""
    return text if len(text) <= limit else text[:limit].rsplit(" ", 1)[0].rstrip(",;:. ") + "…"


FOOTER = [("Find an organization", [("All organizations", "/orgs"), ("By technology", "/gsoc"), ("For beginners", "/gsoc-organizations-for-beginners")]),
          ("Popular", [("Python", "/gsoc/python"), ("JavaScript", "/gsoc/javascript"), ("C++", "/gsoc/c-plus-plus"), ("Rust", "/gsoc/rust"), ("Machine learning", "/gsoc/machine-learning"), ("Web development", "/gsoc/web-development")]),
          ("Plan", [("Timeline", "/gsoc-timeline"), ("How GSoC works", "/how-gsoc-works"), ("Statistics", "/gsoc-statistics")]),
          ("OrgScout", [("Open the app", "/home"), ("About", "/about"), ("Privacy", "/about#privacy"), ("Source code", hubs.REPO)])]


def _page(base: str, path: str, title: str, description: str, body: str,
          ld: list, updated: dt.date) -> str:
    url = f"{base}{path}"
    title, description = _title(title), _clip(description)
    footer = "".join(f"<div><h2>{e(h)}</h2>" + "".join(f'<a href="{e(u)}">{e(t)}</a>' for t, u in links) + "</div>" for h, links in FOOTER)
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
<meta property="og:image" content="{base}/icons/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="OrgScout: find your GSoC org, then follow a plan to get in">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/icon-180.png">
<link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/dark.css" media="(prefers-color-scheme: dark)" data-scheme="dark">
<script src="/js/theme.js"></script>
<link rel="stylesheet" href="/css/components.css">
<link rel="stylesheet" href="/css/site.css">
{''.join(_jsonld(x) for x in ld)}
</head>
<body>
<header class="doc-nav">
  <a class="doc-brand" href="/"><svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="4.8" stroke-linecap="round"><path d="M6.33 22.04A11.4 11.4 0 0 1 22.04 6.33"/><path d="M25.67 9.96A11.4 11.4 0 0 1 9.96 25.67" opacity=".38"/></g><circle cx="16" cy="16" r="4.6" fill="#e8833a"/></svg>OrgScout</a>
  <nav aria-label="Main"><a href="/orgs">Organizations</a><a href="/gsoc">By technology</a><a href="/gsoc-timeline">Timeline</a><a href="/how-gsoc-works">Guide</a><a href="/gsoc-statistics">Statistics</a></nav>
  <div class="theme-pick" role="group" aria-label="Theme"><button type="button" data-theme-set="light" aria-pressed="false" title="Light" aria-label="Light theme"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg></button><button type="button" data-theme-set="dark" aria-pressed="false" title="Dark" aria-label="Dark theme"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/></svg></button><button type="button" data-theme-set="system" aria-pressed="false" title="System" aria-label="System theme"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg></button></div>
  <a class="btn btn-primary btn-sm" href="/profile">Rank them for me</a>
</header>
<main class="doc">
{body}
<p class="doc-meta">Source: the public <a class="link" href="{SOURCE}">Google Summer of Code</a> archive.
Last updated <time datetime="{updated.isoformat()}">{_long(updated)}</time>. OrgScout is an independent tool and is not affiliated with Google.</p>
</main>
<footer class="doc-foot"><nav aria-label="Footer">{footer}</nav></footer>
<script type="module" src="/js/visit.js"></script>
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

def _related(o: Org, ds: Dataset) -> str:
    out = ""
    groups = [s for s in hubs.org_hubs(o) if len(hubs.hub_orgs(ds, s)) >= hubs.MIN_ORGS]
    if groups:
        out += "<h2>Browse similar organizations</h2><p>" + ", ".join(f"<a class='link' href='/gsoc/{s}'>{e(hubs.HUBS[s][0])} organizations</a>" for s in groups[:8]) + ".</p>"
    near = hubs.related(o, ds)
    if near:
        out += f"<p>Organizations with the most in common with {e(o.name)}:</p><ul>" + "".join(
            f"<li><a class='link' href='/orgs/{e(x.slug)}'>{e(x.name)}</a>" + (f" <span class='muted'>{e(x.tagline)}</span>" if x.tagline else "") + "</li>" for x in near) + "</ul>"
    return out


def org_title(o: Org, ds: Dataset) -> str:
    """The longest of these that fits, and never the same for two organizations that share a name."""
    past = sorted(y for y in o.years if y != ds.target_year)
    twin = any(x.slug != o.slug and x.name == o.name for x in ds.orgs.values())
    when = f" ({past[0]}–{past[-1]})" if twin and len(past) > 1 else f" ({past[0]})" if twin and past else ""
    options = [f"{o.name} GSoC {ds.target_year}: projects, skills and history", f"{o.name} GSoC {ds.target_year}: past projects", f"{o.name} GSoC {ds.target_year}", f"{o.name} GSoC"]
    return next((t + when for t in options if len(t + when) <= 60), o.name + when)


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
        intro += f"It had {total} completed project{'s' if total != 1 else ''} in that time, about {avg} a year. "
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
         e(f"{o.name} had {per_year}, about {avg} a year.") if total else "No completed projects are on record.",
         f"{o.name} had {per_year}, about {avg} a year." if total else "No completed projects are on record."),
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
<p><a class="btn btn-primary" href="/discover">See how {e(o.name)} fits your skills</a></p>
{f'<h2>About {e(o.name)}</h2><p>{e(o.tagline)}</p><p>{e(o.description)}</p>' if o.description or o.tagline else ''}
<h2>GSoC history</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Year</th><th class="t-num">Completed projects</th><th>Status</th></tr></thead><tbody>{rows}</tbody></table></div>
{f'<h2>Technologies</h2><p>Listed by the organization: {e(", ".join(listed))}.</p>' if listed else ''}
{f'<p>Most used in its past projects: {e(", ".join(f"{t} ({n})" for t, n in tech.most_common(8)))}.</p>' if tech else ''}
{f'<h2>Topics</h2><p>{e(", ".join(sorted(o.topics | o.categories)))}.</p>' if o.topics or o.categories else ''}
{('<h2>Recent projects</h2><ul>' + ''.join(f'<li>{p.year}: {e(p.title)}' + (f' <span class="muted">({e(p.size)})</span>' if p.size else '') + '</li>' for p in recent) + '</ul>') if recent else ''}
{_related(o, ds)}
{('<h2>Links</h2><ul>' + ''.join(f'<li><a class="link" href="{e(u)}" rel="noopener">{t}</a></li>' for t, u in links) + '</ul>') if links else ''}
{_faq(faq)}"""
    twin = any(x.slug != o.slug and x.name == o.name for x in ds.orgs.values())
    desc = (f"{o.name} in Google Summer of Code: {_join([str(y) for y in past]) if twin else f'{len(past)} of {len(history)} recent programs'}, "
            f"about {avg} projects a year. History, technologies, recent projects and how to start.")
    ld = [_crumbs(base, [("OrgScout", "/"), ("Organizations", "/orgs"), (o.name, f"/orgs/{o.slug}")]),
          {"@context": "https://schema.org", "@type": "WebPage", "name": f"{o.name} in Google Summer of Code",
           "url": f"{base}/orgs/{o.slug}", "dateModified": updated.isoformat(), "description": desc,
           "about": {"@type": "Organization", "name": o.name, **({"url": o.website} if o.website else {})}},
          _faq_ld(faq)]
    return _page(base, f"/orgs/{o.slug}", org_title(o, ds),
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
with {total:,} completed projects between them. {every} organizations took part in all {len(history)} programs.
{'This list shows the organizations accepted for GSoC ' + str(ds.target_year) + ' alongside earlier years.' if ds.target_announced else f'The GSoC {ds.target_year} list is not announced yet.'}</p>
<p><a class="btn btn-primary" href="/profile">Rank them against my skills</a></p>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Organization</th><th class="t-num">Years in GSoC</th><th class="t-num">Projects a year</th><th class="hide-sm">Technologies</th></tr></thead>
<tbody>{rows}</tbody></table></div>"""
    desc = (f"All {len(orgs)} Google Summer of Code organizations from {span}: years taken part, "
            f"projects completed per year and technologies, from the public GSoC archive.")
    ld = [_crumbs(base, [("OrgScout", "/"), ("Organizations", "/orgs")]),
          {"@context": "https://schema.org", "@type": "CollectionPage", "name": f"Google Summer of Code organizations, {span}",
           "url": f"{base}/orgs", "dateModified": updated.isoformat(), "description": desc}]
    return _page(base, "/orgs", f"GSoC organizations {span}: all {len(orgs)} with history", desc, body, ld, updated)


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
<p><a class="btn btn-primary" href="/calendar">Add these to my calendar</a></p>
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
    return _page(base, "/gsoc-timeline", f"GSoC {y} timeline: proposal deadline and key dates", desc, body, ld, updated)


# ------------------------------------------------------------------ guide

FAQ_URL = "https://developers.google.com/open-source/gsoc/faq"
GUIDE_URL = "https://google.github.io/gsocguides/student"
STIPEND_URL = "https://developers.google.com/open-source/gsoc/help/student-stipends"


def program_stats(ds: Dataset) -> list:
    """Per-year numbers from the archive: orgs, completed projects, and how many orgs came back."""
    history = [y for y in ds.years if y != ds.target_year]
    rows = []
    for i, y in enumerate(history):
        orgs = [o for o in ds.orgs.values() if y in o.years]
        counts = sorted(o.slots_by_year.get(y, 0) for o in orgs)
        total = sum(counts)
        prev = history[i - 1] if i else None
        back = (sum(1 for o in ds.orgs.values() if prev in o.years and y in o.years)
                / max(1, sum(1 for o in ds.orgs.values() if prev in o.years))) if prev else None
        top10 = sum(counts[-10:]) / total if total else 0
        rows.append({"year": y, "orgs": len(orgs), "projects": total,
                     "median": counts[len(counts) // 2] if counts else 0,
                     "returned": back, "top10": top10})
    return rows


def guide_page(ds: Dataset, base: str, updated: dt.date) -> str:
    y = ds.target_year
    stats = program_stats(ds)
    latest = stats[-1] if stats else None
    sizes = Counter(p.size for o in ds.orgs.values() for p in o.projects
                    if latest and p.year == latest["year"] and p.size)
    size_total = sum(sizes.values()) or 1
    src = lambda url, label: f'<a class="link" href="{url}" rel="noopener">{label}</a>'
    faq_src, guide_src = src(FAQ_URL, "Google's GSoC FAQ"), src(GUIDE_URL + "/", "Google's contributor guide")
    returned = [r["returned"] for r in stats if r["returned"] is not None]
    avg_back = sum(returned) / len(returned) if returned else 0
    dead = next((m for m in ds.milestones(y) if "proposal deadline" in m["label"].lower()), None)

    pct = lambda v: "–" if v is None else f"{v:.0%}"
    stat_rows = "".join(
        "<tr><td>{}</td><td class='t-num'>{}</td><td class='t-num'>{:,}</td><td class='t-num'>{}</td>"
        "<td class='t-num'>{}</td><td class='t-num'>{}</td></tr>".format(
            r["year"], r["orgs"], r["projects"], r["median"], pct(r["returned"]), pct(r["top10"]))
        for r in stats)

    faq = [
        ("Who can apply to Google Summer of Code?",
         "You must be at least 18 when you register, eligible to work in the country you live in, and either a student or a beginner in open source. You can have been accepted into GSoC at most once before. Residents of U.S. embargoed countries are not eligible.",),
        ("How many GSoC proposals can I submit?",
         "Up to two. Only one can be accepted. Google's guide advises against spreading effort over several medium-quality proposals.",),
        ("Who decides which GSoC proposals are accepted?",
         "The organization. Its org admins are the final authority on which projects are accepted and who mentors them. Google's program administrators do not select proposals.",),
        ("How much is the GSoC stipend?",
         "It depends on project size and your country of residence, adjusted for purchasing power. For 2027, a medium project pays between $1,500 and $3,300, and a large project between $3,000 and $6,600.",),
        ("Can I use AI to write my GSoC proposal?",
         "Check the organization's AI policy first. Google's FAQ says AI-written proposals may be rejected immediately, and its contributor guide calls AI-generated material an automatic reject for most organizations.",),
    ]
    faq_html = [(q, e(a), a) for q, a in faq]

    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / How GSoC works</nav>
<h1>How Google Summer of Code works, and what gets a proposal accepted</h1>
<p class="doc-lede">Google Summer of Code pays newcomers to open source to work on a project with a mentoring organization. The organization, not Google, chooses whom to accept, and Google's own FAQ says prior interaction with the mentor is the most critical factor. This guide sets out the rules from Google's pages and the numbers from the program archive.</p>
<p><a class="btn btn-primary" href="/profile">Find organizations that fit me</a></p>

<h2>Who can apply</h2>
<ul>
<li>You are 18 or older when you register.</li>
<li>You are eligible to work in the country where you live.</li>
<li>You are a student or a beginner in open source. The FAQ counts someone with fewer than 10 issues or pull requests across projects as a beginner.</li>
<li>You have been accepted into GSoC no more than once before.</li>
<li>You do not live in a U.S. embargoed country. Individuals only: groups cannot submit a proposal.</li>
</ul>
<p class="doc-src">Source: {faq_src}.</p>

<h2>How selection works</h2>
<ol>
<li><strong>Organizations apply and are announced.</strong> Each publishes an ideas page listing projects it wants done.</li>
<li><strong>You contribute and talk to the community</strong> in the weeks before proposals open. This is where most decisions are really made.</li>
<li><strong>You submit up to two proposals</strong> through the GSoC site{f", by {_long(_date(dead['datetime']))}" if dead else ""}. The guide says there are absolutely no extensions.</li>
<li><strong>The organization chooses.</strong> Its org admins are the final authority on which projects are accepted and who mentors them. Google's administrators do not select proposals.</li>
<li><strong>You are accepted to at most one project</strong>, then spend about three weeks getting to know the community before coding starts.</li>
</ol>
<p class="doc-src">Sources: {faq_src}; {src(GUIDE_URL + "/how-gsoc-works", "How GSoC works")} in the contributor guide.</p>

<h2>Project sizes, schedule and evaluations</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Size</th><th class="t-num">Hours</th><th class="t-num">2027 stipend range</th><th class="t-num">Share of {latest['year'] if latest else ''} projects</th></tr></thead><tbody>
<tr><td>Small</td><td class="t-num">about 90</td><td class="t-num">$750 – $1,650</td><td class="t-num">{sizes.get('small', 0) / size_total:.0%}</td></tr>
<tr><td>Medium</td><td class="t-num">about 175</td><td class="t-num">$1,500 – $3,300</td><td class="t-num">{sizes.get('medium', 0) / size_total:.0%}</td></tr>
<tr><td>Large</td><td class="t-num">about 350</td><td class="t-num">$3,000 – $6,600</td><td class="t-num">{sizes.get('large', 0) / size_total:.0%}</td></tr>
</tbody></table></div>
<ul>
<li>A standard project runs 12 weeks. It can be extended to 22 weeks in total if you and your mentor agree. Start dates are fixed.</li>
<li>Your mentor evaluates you at the midpoint and at the end. You also evaluate your mentor, and skipping that final evaluation is an automatic fail.</li>
<li>The stipend depends on where you live during the coding period, adjusted for purchasing power, and on passing evaluations. It is paid in two parts: 45% after the first evaluation and 55% after the final one.</li>
</ul>
<p class="doc-src">Sources: {faq_src}; {src(STIPEND_URL, "contributor stipends for 2027")}. The share column is from the GSoC archive.</p>

<h2>What the numbers say</h2>
<p>From the public archive of completed projects. {f"On average, {avg_back:.0%} of one year's organizations were back the next year, so an organization's history is a good but imperfect guide to {y}." if returned else ""}</p>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Year</th><th class="t-num">Organizations</th><th class="t-num">Completed projects</th><th class="t-num">Median per org</th><th class="t-num">Orgs back from the year before</th><th class="t-num">Projects at the 10 largest orgs</th></tr></thead><tbody>{stat_rows}</tbody></table></div>
<p>Two things follow. Most organizations take only a handful of contributors{f" (the median was {latest['median']} in {latest['year']})" if latest else ""}, so a small organization where you are known can be a better bet than a famous one. And Google does not publish how many proposals each organization receives, so nobody can state your odds. Treat any acceptance percentage you see as a guess.</p>

<h2>What a proposal must contain</h2>
<p>Google's guide lists these elements of a quality proposal. Organizations often add their own template, and ignoring it can get a proposal discarded.</p>
<ol><li>Name and contact information</li><li>Title</li><li>Synopsis</li><li>Benefits to the community</li><li>Deliverables</li><li>Related work</li><li>Biographical information</li><li>Following the organization's rules and format</li></ol>
<p class="doc-src">Source: {src(GUIDE_URL + "/writing-a-proposal", "Writing a proposal")} in the contributor guide.</p>

<h2>Why proposals get rejected</h2>
<ul>
<li>They ignore the organization's instructions or template.</li>
<li>No mentor is willing to take the project.</li>
<li>The scope is too large. The guide describes organizations as risk averse and says a smaller, well-defined project is preferred.</li>
<li>The work is vague, already done, or belongs to another organization.</li>
<li>They are late.</li>
</ul>
<p class="doc-src">Source: {src(GUIDE_URL + "/writing-a-proposal", "Writing a proposal")}.</p>

<h2>How to approach an organization</h2>
<ul>
<li>Watch first: join the mailing list or chat, read the archives and past GSoC projects.</li>
<li>Introduce yourself and ask real questions. Do not wait for the application period.</li>
<li>Talk before you open a pull request. The FAQ warns that pull requests sent without communicating first may lead to automatic rejection.</li>
<li>Use the organization's own channels. Do not contact mentors on private social media such as LinkedIn.</li>
</ul>
<p class="doc-src">Sources: {src(GUIDE_URL + "/making-first-contact", "Making first contact")}; {faq_src}.</p>

<h2>AI tools</h2>
<p>Check each organization's AI policy before you apply. Google's FAQ says AI-written proposals may be rejected immediately and that code relying heavily on AI rather than your own skills may be rejected. The contributor guide calls AI-generated material an automatic reject for most organizations.</p>
<p class="doc-src">Sources: {faq_src}; {guide_src}.</p>

<h2>What to track, and where</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Track this</th><th>Why</th><th>In OrgScout</th></tr></thead><tbody>
<tr><td>Two or three organizations that fit</td><td>Depth beats breadth, and you can submit two proposals</td><td><a class="link" href="/discover">Discover</a> and <a class="link" href="/tracker">Tracker</a></td></tr>
<tr><td>Your contributions to each</td><td>Prior interaction with mentors is the most critical factor</td><td><a class="link" href="/tracker">Tracker, Contributions</a></td></tr>
<tr><td>Who you spoke to and when</td><td>So follow-ups happen and nobody is asked twice</td><td><a class="link" href="/outreach">Outreach</a></td></tr>
<tr><td>Each proposal's sections and feedback</td><td>Missing sections and ignored templates get proposals discarded</td><td><a class="link" href="/proposals">Proposals</a></td></tr>
<tr><td>Every deadline</td><td>There are no extensions</td><td><a class="link" href="/calendar">Calendar</a> and the <a class="link" href="/gsoc-timeline">timeline</a></td></tr>
</tbody></table></div>
{_faq(faq_html)}"""
    desc = (f"How GSoC {y} works: who can apply, the two-proposal limit, who selects, project sizes and "
            f"stipends, and why proposals are rejected.")
    ld = [_crumbs(base, [("OrgScout", "/"), ("How GSoC works", "/how-gsoc-works")]),
          {"@context": "https://schema.org", "@type": "Article", "headline": "How Google Summer of Code works, and what gets a proposal accepted",
           "url": f"{base}/how-gsoc-works", "dateModified": updated.isoformat(), "description": desc,
           "author": {"@type": "Organization", "name": "OrgScout"}},
          _faq_ld(faq_html)]
    return _page(base, "/how-gsoc-works", f"How GSoC {y} works: eligibility, stipend, selection", desc, body, ld, updated)


# ------------------------------------------------------------------ discovery files

def llms_txt(ds: Dataset, base: str, updated: dt.date) -> str:
    history = [y for y in ds.years if y != ds.target_year]
    total = sum(len(o.projects) for o in ds.orgs.values())
    return f"""# OrgScout

> OrgScout helps students choose a Google Summer of Code (GSoC) organization. It ranks {len(ds.orgs)} organizations from GSoC {history[0]}–{history[-1]} against a person's skills and interests using {total:,} past projects, then provides a tracker, calendar, outreach log and live GitHub view. It is free, runs in the browser, and is not affiliated with Google. Data updated {updated.isoformat()}.

## Pages

- [Organizations]({base}/orgs): every GSoC organization with years taken part, projects per year and technologies
- [GSoC {ds.target_year} timeline]({base}/gsoc-timeline): all key dates, including the proposal deadline
- [GSoC statistics]({base}/gsoc-statistics): projects per year, most used technologies, project sizes, largest organizations and return rates, with a CSV
- [Organizations by technology and topic]({base}/gsoc): {', '.join(f"[{hubs.HUBS[s][0]}]({base}/gsoc/{s})" for s in hubs.hubs(ds))}
- [Organizations for beginners]({base}/gsoc-organizations-for-beginners): steady organizations chosen by four stated checks
- [How GSoC works]({base}/how-gsoc-works): eligibility, the two-proposal limit, who selects, stipends, why proposals are rejected, and year-by-year numbers from the archive
- [Organization pages]({base}/orgs/python-software-foundation): one page per organization at {base}/orgs/<slug>, with history, technologies, recent projects and common questions
- [About]({base}/about): who makes OrgScout, data sources, method and privacy
- [The app]({base}/): personal ranking, tracker, calendar, outreach and GitHub

## Data

- [Dataset (JSON)]({base}/data/orgscout.json): all organizations with years, completed projects per year, technologies, topics, links and the GSoC {ds.target_year} milestones
- [Per-organization details (JSON)]({base}/data/orgscout-details.json): recent projects, recent mentors and community links, keyed by slug
- Source: the public Google Summer of Code API at {SOURCE}

## How the fit score works

- Score = 45% skill match + 20% interest match + 20% reliability + 15% capacity, out of 100
- Skill match: weighted share of the person's skills the organization uses. A skill found only in past projects counts up to 70%, scaled by the share of projects using it
- Reliability: years accepted in recent programs, with recent years weighted more
- Capacity: average completed projects per year on a log scale; 20 or more a year scores full marks
- Technologies the person wants to avoid halve the score

## For agents

- [Claude skill]({base}/skills/orgscout/SKILL.md): how to answer GSoC organization questions with OrgScout's data and command line tool
- GSoC {ds.target_year} organizations {'are announced and included' if ds.target_announced else 'are not announced yet; rankings use past years'}
"""


def sitemap(ds: Dataset, base: str, updated: dt.date) -> str:
    paths = ["/", "/orgs", "/gsoc", "/gsoc-timeline", "/how-gsoc-works", "/gsoc-statistics", "/gsoc-organizations-for-beginners", "/about"] + [f"/gsoc/{s}" for s in hubs.hubs(ds)] + [f"/orgs/{s}" for s in sorted(ds.orgs)]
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
    found, hub_dir = hubs.hubs(ds), out / "gsoc"
    hub_dir.mkdir(exist_ok=True)
    for old in hub_dir.glob("*.html"):
        old.unlink()
    for slug, orgs in found.items():
        (hub_dir / f"{slug}.html").write_text(hubs.hub_page(ds, slug, orgs, base, updated), encoding="utf-8")
    (hub_dir / "index.html").write_text(hubs.hub_index(ds, found, base, updated), encoding="utf-8")
    (out / "gsoc-statistics.html").write_text(hubs.stats_page(ds, base, updated), encoding="utf-8")
    (out / "gsoc-organizations-for-beginners.html").write_text(hubs.beginners_page(ds, base, updated), encoding="utf-8")
    (out / "about.html").write_text(hubs.about_page(ds, base, updated), encoding="utf-8")
    (out / "data").mkdir(exist_ok=True)
    (out / "data" / "gsoc-statistics.csv").write_text(hubs.stats_csv(ds), encoding="utf-8")
    (out / "gsoc-timeline.html").write_text(timeline_page(ds, base, updated), encoding="utf-8")
    (out / "how-gsoc-works.html").write_text(guide_page(ds, base, updated), encoding="utf-8")
    (out / "llms.txt").write_text(llms_txt(ds, base, updated), encoding="utf-8")
    (out / "sitemap.xml").write_text(sitemap(ds, base, updated), encoding="utf-8")
    (out / "robots.txt").write_text(robots(base), encoding="utf-8")
    return len(ds.orgs) + len(found) + 7
