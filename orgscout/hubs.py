"""Pages built around what people search for: organizations by technology and
topic, steady picks for beginners, program statistics, and an about page.

Every number comes from the public GSoC archive. A technology or topic gets a
page only if enough organizations use it for the page to be worth reading.
"""

import csv
import datetime as dt
import io
from collections import Counter
from html import escape as e
from typing import Dict, List

from .data import Dataset, Org

# From Google's own statistics page. The archive lists completed projects only, so these are the accepted totals.
OFFICIAL_URL = "https://developers.google.com/open-source/gsoc/resources/stats"
OFFICIAL = {2022: (1209, 87.4), 2023: (966, 93.48), 2024: (1213, 92.91), 2025: (1280, 93.27), 2026: (1135, 96.56)}   # year: (accepted, % that passed)
REPO = "https://github.com/AmrendraTheCoder/orgscout"
MIN_ORGS = 7
# slug -> (display name, tags that count, kind)
HUBS = {
    "python": ("Python", {"python"}, "tech"), "c-plus-plus": ("C++", {"cpp"}, "tech"), "javascript": ("JavaScript", {"javascript"}, "tech"),
    "c": ("C", {"c"}, "tech"), "java": ("Java", {"java"}, "tech"), "go": ("Go", {"go"}, "tech"), "rust": ("Rust", {"rust"}, "tech"),
    "typescript": ("TypeScript", {"typescript"}, "tech"), "react": ("React", {"react"}, "tech"), "nodejs": ("Node.js", {"nodejs"}, "tech"),
    "django": ("Django", {"django"}, "tech"), "pytorch": ("PyTorch", {"pytorch"}, "tech"), "docker": ("Docker", {"docker"}, "tech"),
    "kubernetes": ("Kubernetes", {"kubernetes"}, "tech"), "android": ("Android", {"android"}, "tech"), "flutter": ("Flutter", {"flutter"}, "tech"),
    "kotlin": ("Kotlin", {"kotlin"}, "tech"), "php": ("PHP", {"php"}, "tech"), "ruby": ("Ruby", {"ruby", "ruby on rails"}, "tech"),
    "machine-learning": ("Machine learning and AI", {"machine learning", "artificial intelligence", "deep learning", "llms"}, "topic"),
    "web-development": ("Web development", {"web", "web development"}, "topic"), "security": ("Security", {"security", "cybersecurity", "privacy"}, "topic"),
    "cloud": ("Cloud and DevOps", {"cloud", "devops"}, "topic"), "data-science": ("Data science", {"data science", "big data", "data analysis"}, "topic"),
    "robotics": ("Robotics", {"robotics", "ros"}, "topic"), "graphics": ("Graphics", {"graphics", "opengl", "vulkan"}, "topic"),
    "compilers": ("Compilers and languages", {"compilers", "compiler", "programming languages", "llvm"}, "topic"),
    "operating-systems": ("Operating systems", {"operating systems", "operating system", "os", "kernel", "linux kernel"}, "topic"),
    "bioinformatics": ("Bioinformatics", {"bioinformatics", "genomics"}, "topic"), "education": ("Education", {"education"}, "topic"),
}


def _history(ds: Dataset) -> List[int]:
    return [y for y in ds.years if y != ds.target_year]


def _avg(o: Org) -> int:
    s = o.slots_by_year
    return round(sum(s.values()) / len(s)) if s else 0


def _hits(o: Org, tags: set) -> int:
    """Past projects at this organization that used one of the tags."""
    return sum(1 for p in o.projects if tags & (set(p.tech) | set(p.topics)))


def hub_orgs(ds: Dataset, slug: str) -> List[Org]:
    tags = HUBS[slug][1]
    found = [o for o in ds.orgs.values() if tags & (o.tech | o.topics)]
    return sorted(found, key=lambda o: (-_hits(o, tags), -len(o.years), o.name.lower()))


def hubs(ds: Dataset) -> Dict[str, List[Org]]:
    out = {s: hub_orgs(ds, s) for s in HUBS}
    return {s: v for s, v in out.items() if len(v) >= MIN_ORGS}


def org_hubs(o: Org) -> List[str]:
    return [s for s, (_, tags, _) in HUBS.items() if tags & (o.tech | o.topics)]


def related(o: Org, ds: Dataset, n: int = 6) -> List[Org]:
    """Organizations with the most in common. Rare technologies count for more than common ones."""
    freq = getattr(ds, "_tag_freq", None)
    if freq is None:
        freq = ds._tag_freq = Counter(t for x in ds.orgs.values() for t in x.tech | x.topics)
    mine = o.tech | o.topics
    scored = [(sum(1 / freq[t] for t in mine & (x.tech | x.topics)), len(x.years), x) for x in ds.orgs.values() if x.slug != o.slug]
    scored.sort(key=lambda s: (-s[0], -s[1], s[2].name.lower()))
    return [x for score, _, x in scored[:n] if score > 0]


def _table(orgs, ds, extra=None, limit=None) -> str:
    h = _history(ds)
    rows = "".join(
        f"<tr><td><a class='link' href='/orgs/{e(o.slug)}'>{e(o.name)}</a><div class='t-sub'>{e(o.tagline)}</div></td>"
        + (f"<td class='t-num'>{extra[1](o)}</td>" if extra else "")
        + f"<td class='t-num'>{_avg(o) or '–'}</td><td class='t-num'>{len([y for y in o.years if y in h])} of {len(h)}</td></tr>"
        for o in orgs[:limit])
    return (f"<div class='tbl-wrap'><table class='tbl'><thead><tr><th>Organization</th>{f'<th class=t-num>{extra[0]}</th>' if extra else ''}"
            f"<th class='t-num'>Projects a year</th><th class='t-num'>Years in GSoC</th></tr></thead><tbody>{rows}</tbody></table></div>")


def _bars(rows) -> str:
    """Rows of (label, value, text) as horizontal bars. Readable as a list without styles."""
    top = max((v for _, v, _ in rows), default=1) or 1
    return "<ul class='bars'>" + "".join(
        f"<li><span>{e(str(a))}</span><i style='width:{max(1, round(100 * v / top))}%'></i><b>{e(t)}</b></li>" for a, v, t in rows) + "</ul>"


def _names(orgs) -> str:
    links = [f"<a class='link' href='/orgs/{e(o.slug)}'>{e(o.name)}</a>" for o in orgs]
    return links[0] if len(links) == 1 else ", ".join(links[:-1]) + " and " + links[-1]


def _plain(orgs) -> str:
    n = [o.name for o in orgs]
    return n[0] if len(n) == 1 else ", ".join(n[:-1]) + " and " + n[-1]


def hub_page(ds, slug, orgs, base, updated) -> str:
    from .site import _crumbs, _faq, _faq_ld, _page
    name, tags, kind = HUBS[slug]
    h, y = _history(ds), ds.target_year
    by_year = [(yr, sum(1 for o in orgs for p in o.projects if p.year == yr and tags & (set(p.tech) | set(p.topics)))) for yr in h]
    total = sum(n for _, n in by_year)
    every = [o for o in orgs if all(yr in o.years for yr in h)]
    top = orgs[:3]
    other = Counter(t for o in orgs for p in o.projects if tags & (set(p.tech) | set(p.topics)) for t in p.tech if t not in tags)
    use = "use" if kind == "tech" else "work on"
    lower = name if kind == "tech" else name[0].lower() + name[1:]
    known = (f"The GSoC {y} list is out." if ds.target_announced else
             f"The GSoC {y} list is not announced yet, so this uses the {h[0]} to {h[-1]} programs. Organizations that came back every year are the safest to start with.")
    a1 = f"{len(orgs)} organizations that {use} {lower} took part in Google Summer of Code between {h[0]} and {h[-1]}. {len(every)} of them took part every year."
    faq = [(f"How many GSoC organizations {use} {lower}?", e(a1), a1)]
    if total:
        a2 = f"{_plain(top)} had the most completed projects involving {lower}: {', '.join(str(_hits(o, tags)) for o in top)} between {h[0]} and {h[-1]}."
        faq.append((f"Which GSoC organizations have the most {lower} projects?", e(a2), a2))
    a3 = ("Pick one that came back every year, build its project on your machine, and fix a small open issue before you write to a mentor. "
          "Contributions before the proposal window matter more than the proposal's wording.")
    faq.append((f"How do I choose a {lower} organization for GSoC {y}?", e(a3), a3))
    recent = sorted(((p, o) for o in orgs for p in o.projects if p.year == h[-1] and tags & (set(p.tech) | set(p.topics))), key=lambda t: (t[1].name, t[0].title))
    step = max(1, len(recent) // 8)
    sample = recent[::step][:8]
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / <a href="/gsoc">GSoC by technology</a> / {e(name)}</nav>
<h1>{e(name)} organizations in Google Summer of Code</h1>
<p class="doc-lede">{len(orgs)} organizations that {use} {e(lower)} took part in GSoC from {h[0]} to {h[-1]}{f", with {total:,} completed projects involving it" if total else ""}. {len(every)} came back every year. {e(known)}</p>
<p><a class="btn btn-primary" href="/profile">Rank them against my skills</a></p>
{f"<h2>{e(name)} projects each year</h2>" + _bars([(yr, n, f"{n} projects") for yr, n in by_year]) if total else ""}
{f"<h2>Safest bets: in GSoC every year</h2><p>{_names(every[:12])}{f', and {len(every) - 12} more in the table below' if len(every) > 12 else ''}.</p>" if every else ""}
<h2>All {len(orgs)} organizations</h2>
<p>Sorted by how many past projects involved {e(lower)}.</p>
{_table(orgs, ds, (f"{e(name)} projects" if kind == "tech" else "Related projects", lambda o: _hits(o, tags)))}
{f"<h2>What {h[-1]} contributors built</h2><ul>" + "".join(f"<li>{e(p.title)} <span class='muted'>({e(o.name)})</span></li>" for p, o in sample) + "</ul>" if sample else ""}
{f"<h2>Skills that go with it</h2><p>{e(name)} projects also used {e(', '.join(f'{t} ({n})' for t, n in other.most_common(8)))}.</p>" if other else ""}
{_faq(faq)}"""
    desc = f"{len(orgs)} {name} organizations in Google Summer of Code, ranked by past projects, with {len(every)} that return every year. Plan for GSoC {y}."
    ld = [_crumbs(base, [("OrgScout", "/"), ("GSoC by technology", "/gsoc"), (name, f"/gsoc/{slug}")]),
          {"@context": "https://schema.org", "@type": "CollectionPage", "name": f"{name} organizations in Google Summer of Code", "url": f"{base}/gsoc/{slug}",
           "dateModified": updated.isoformat(), "description": desc,
           "mainEntity": {"@type": "ItemList", "numberOfItems": len(orgs), "itemListElement": [
               {"@type": "ListItem", "position": i, "name": o.name, "url": f"{base}/orgs/{o.slug}"} for i, o in enumerate(orgs[:25], 1)]}},
          _faq_ld(faq)]
    return _page(base, f"/gsoc/{slug}", f"{name} GSoC organizations: {len(orgs)} for {y}", desc, body, ld, updated)


def hub_index(ds, found, base, updated) -> str:
    from .site import _crumbs, _page
    h = _history(ds)
    part = lambda kind: "<ul class='hub-list'>" + "".join(
        f"<li><a href='/gsoc/{s}'><b>{e(HUBS[s][0])}</b><span>{len(o)} organizations</span></a></li>"
        for s, o in sorted(found.items(), key=lambda x: -len(x[1])) if HUBS[s][2] == kind) + "</ul>"
    top = max((s for s in found if HUBS[s][2] == "tech"), key=lambda s: len(found[s]), default=None)
    lead = f" {HUBS[top][0]} is the most common: {len(found[top])} of the {len(ds.orgs)} organizations in GSoC from {h[0]} to {h[-1]} use it." if top else ""
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / GSoC by technology</nav>
<h1>GSoC organizations by technology and topic</h1>
<p class="doc-lede">Start from what you already know.{e(lead)}</p>
<h2>By technology</h2>{part("tech")}
<h2>By topic</h2>{part("topic")}
<h2>Not sure yet?</h2>
<p>See <a class="link" href="/gsoc-organizations-for-beginners">steady organizations for beginners</a>, the <a class="link" href="/orgs">full list</a>, or <a class="link" href="/profile">add your skills</a> and get all {len(ds.orgs)} ranked for you.</p>"""
    desc = f"Google Summer of Code organizations grouped by technology and topic: Python, C++, JavaScript, Rust, machine learning and more, from {h[0]} to {h[-1]}."
    ld = [_crumbs(base, [("OrgScout", "/"), ("GSoC by technology", "/gsoc")]),
          {"@context": "https://schema.org", "@type": "CollectionPage", "name": "GSoC organizations by technology and topic", "url": f"{base}/gsoc", "dateModified": updated.isoformat(), "description": desc}]
    return _page(base, "/gsoc", "GSoC organizations by technology and topic", desc, body, ld, updated)


def beginner_orgs(ds: Dataset) -> List[Org]:
    h = _history(ds)
    return sorted((o for o in ds.orgs.values() if all(y in o.years for y in h) and _avg(o) >= 5 and o.guidance_url and o.ideas_link),
                  key=lambda o: (-_avg(o), o.name.lower()))


def beginners_page(ds, base, updated) -> str:
    from .site import _crumbs, _faq, _faq_ld, _page
    h, y, orgs = _history(ds), ds.target_year, beginner_orgs(ds)
    a1 = f"There is no official beginner list. {len(orgs)} organizations meet four checks that lower the risk for a first-timer: in GSoC every year from {h[0]} to {h[-1]}, at least five projects a year on average, a contributor guide, and a public ideas page."
    a2 = "Yes. GSoC is open to students and to people new to open source, aged 18 or over. You do not need earlier open source work to apply, but contributing to the organization before you apply is the strongest thing you can do."
    a3 = "Two or three. You can submit two proposals and only one can be accepted, so depth at one or two organizations beats a little work at many."
    faq = [("Which GSoC organizations are best for beginners?", e(a1), a1), ("Can a beginner get into GSoC?", e(a2), a2), ("How many organizations should I contribute to?", e(a3), a3)]
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / Organizations for beginners</nav>
<h1>GSoC organizations for beginners</h1>
<p class="doc-lede">{e(a1)}</p>
<p><a class="btn btn-primary" href="/profile">Find the ones that fit my skills</a></p>
<h2>Why these four checks</h2>
<ul><li><b>In GSoC every year.</b> The {y} list {'is out' if ds.target_announced else 'is not out yet'}, and time spent on an organization that does not return is hard to recover.</li>
<li><b>Five or more projects a year.</b> More places, and more mentors to answer questions.</li>
<li><b>A contributor guide and an ideas page.</b> You can start without having to ask someone how.</li></ul>
<p>What the archive cannot show is how kind or quick a community is. Read a week of its public chat, and look at how newcomers' pull requests are treated, before you commit.</p>
<h2>The {len(orgs)} organizations</h2>
{_table(orgs, ds)}
<h2>Your first month</h2>
<ol><li>Pick two organizations whose main language you already know.</li><li>Build the project on your machine and run its tests.</li><li>Introduce yourself in the public channel, not in a private message.</li><li>Fix one small issue, then a slightly larger one.</li><li>Only then talk to a mentor about an idea.</li></ol>
<p>The <a class="link" href="/how-gsoc-works">guide to how GSoC works</a> covers proposals and selection, and the <a class="link" href="/gsoc-timeline">timeline</a> has every date.</p>
{_faq(faq)}"""
    desc = f"{len(orgs)} steady Google Summer of Code organizations for beginners: in GSoC every year, five or more projects a year, with a contributor guide. For GSoC {y}."
    ld = [_crumbs(base, [("OrgScout", "/"), ("Organizations for beginners", "/gsoc-organizations-for-beginners")]),
          {"@context": "https://schema.org", "@type": "Article", "headline": "GSoC organizations for beginners", "url": f"{base}/gsoc-organizations-for-beginners", "dateModified": updated.isoformat(),
           "description": desc, "author": {"@type": "Organization", "name": "OrgScout", "url": f"{base}/about"}}, _faq_ld(faq)]
    return _page(base, "/gsoc-organizations-for-beginners", f"GSoC organizations for beginners: {len(orgs)} steady picks", desc, body, ld, updated)


def stats_csv(ds) -> str:
    h, out = _history(ds), io.StringIO()
    w = csv.writer(out, lineterminator="\n")
    w.writerow(["organization", "slug", "years_in_gsoc"] + [f"projects_{y}" for y in h] + ["projects_total"])
    for o in sorted(ds.orgs.values(), key=lambda o: o.name.lower()):
        s = o.slots_by_year
        name = "'" + o.name if o.name[:1] in "=+-@" else o.name     # never a formula when opened in a spreadsheet
        w.writerow([name, o.slug, len([y for y in o.years if y in h])] + [s.get(y, 0) for y in h] + [sum(s.get(y, 0) for y in h)])
    return out.getvalue()


def stats_page(ds, base, updated) -> str:
    from .site import _crumbs, _faq, _faq_ld, _page, program_stats
    rows, h = program_stats(ds), _history(ds)
    last, total = rows[-1], sum(r["projects"] for r in rows)
    every = [o for o in ds.orgs.values() if all(y in o.years for y in h)]
    once = [o for o in ds.orgs.values() if len([y for y in o.years if y in h]) == 1]
    big = sorted(ds.orgs.values(), key=lambda o: -sum(o.slots_by_year.values()))[:15]
    tech = {y: Counter(t for o in ds.orgs.values() for p in o.projects if p.year == y for t in set(p.tech)) for y in h}
    allt = sum(tech.values(), Counter())
    sizes = {y: Counter(p.size for o in ds.orgs.values() for p in o.projects if p.year == y and p.size) for y in h}
    pct = lambda n, d: f"{round(100 * n / d)}%" if d else "–"
    top, n0, n1 = allt.most_common(1)[0][0], rows[0]["projects"], last["projects"]
    back = [r["returned"] for r in rows if r["returned"] is not None]
    acc = OFFICIAL.get(last["year"])
    a1 = (f"Google accepted {acc[0]:,} contributors in GSoC {last['year']}, and {acc[1]}% of them passed. " if acc else "") + f"The archive lists {n1:,} completed projects at {last['orgs']} organizations."
    a2 = f"{top.capitalize()}. It was used in {pct(allt[top], total)} of the {total:,} projects completed from {h[0]} to {h[-1]}."
    a3 = f"On average {round(100 * sum(back) / len(back))}% of one year's organizations took part again the next year. {len(every)} took part in all {len(h)} programs."
    a4 = f"Google does not publish how many proposals each organization receives, so no per-organization acceptance rate can be worked out. The median organization had {last['median']} completed projects in {last['year']}."
    faq = [(f"How many contributors were accepted in GSoC {last['year']}?", e(a1), a1), ("What is the most used language in GSoC?", e(a2), a2), ("How many GSoC organizations return each year?", e(a3), a3), ("What is the GSoC acceptance rate?", e(a4), a4)]
    year_rows = "".join(
        "<tr><td>{}</td><td class='t-num'>{}</td><td class='t-num'>{:,}</td><td class='t-num'>{}</td><td class='t-num'>{}%</td><td class='t-num'>{}</td></tr>".format(
            r["year"], r["orgs"], r["projects"], r["median"], round(100 * r["top10"]), "–" if r["returned"] is None else f"{round(100 * r['returned'])}%") for r in rows)
    share = lambda t, y: 100 * tech[y][t] / max(1, sum(1 for o in ds.orgs.values() for p in o.projects if p.year == y))
    rise = max((t for t, n in allt.most_common(12)), key=lambda t: share(t, h[-1]) / max(1, share(t, h[0])))
    names = {"cpp": "C++", "nodejs": "Node.js", "typescript": "TypeScript", "javascript": "JavaScript", "pytorch": "PyTorch", "html": "HTML", "css": "CSS", "git": "Git", "sql": "SQL"}
    growth = (f"{names.get(top, top.capitalize())} was used in {round(share(top, h[-1]))}% of {h[-1]} projects, and {names.get(rise, rise.capitalize())} grew the most, "
              f"from {round(share(rise, h[0]))}% to {round(share(rise, h[-1]))}%.")
    official = "".join(f"<tr><td>{y}</td><td class='t-num'>{OFFICIAL[y][0]:,}</td><td class='t-num'>{OFFICIAL[y][1]}%</td></tr>" for y in h if y in OFFICIAL)
    official = (f"<h2>Accepted contributors and success rate</h2><p>From <a class='link' href='{OFFICIAL_URL}' rel='noopener'>Google's official statistics</a>. The rest of this page counts completed projects.</p>"
                f"<div class='tbl-wrap'><table class='tbl'><thead><tr><th>Year</th><th class='t-num'>Contributors accepted</th><th class='t-num'>Passed</th></tr></thead><tbody>{official}</tbody></table></div>") if official else ""
    disp = lambda t: names.get(t, t.capitalize() if len(t) > 3 else t.upper())
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / Statistics</nav>
<h1>GSoC statistics, {h[0]} to {h[-1]}</h1>
<p class="doc-lede">Contributors completed {total:,} Google Summer of Code projects at {len(ds.orgs)} organizations between {h[0]} and {h[-1]}. {e(growth)} These figures are counted from the public GSoC archive, which lists projects that passed.</p>
<h2>Completed projects per year</h2>{_bars([(r['year'], r['projects'], f"{r['projects']:,}") for r in rows])}
{official}
<h2>Organizations, year by year</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Year</th><th class="t-num">Organizations</th><th class="t-num">Projects</th><th class="t-num">Median per organization</th><th class="t-num">Share at the 10 largest</th><th class="t-num">Returned from the year before</th></tr></thead><tbody>
{year_rows}</tbody></table></div>
<h2>Most used technologies</h2><p>Share of all completed projects from {h[0]} to {h[-1]} that listed each one.</p>{_bars([(disp(t), n, pct(n, total)) for t, n in allt.most_common(12)])}
<h2>What is growing</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Technology</th>{''.join(f'<th class="t-num">{y}</th>' for y in h)}</tr></thead><tbody>
{''.join(f"<tr><td>{e(disp(t))}</td>" + ''.join(f"<td class='t-num'>{pct(tech[y][t], next(r['projects'] for r in rows if r['year'] == y))}</td>" for y in h) + "</tr>" for t, _ in allt.most_common(10))}</tbody></table></div>
<h2>Project sizes</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Year</th><th class="t-num">Small</th><th class="t-num">Medium</th><th class="t-num">Large</th></tr></thead><tbody>
{''.join(f"<tr><td>{y}</td>" + ''.join(f"<td class='t-num'>{pct(sizes[y][s], sum(sizes[y].values()))}</td>" for s in ('small', 'medium', 'large')) + "</tr>" for y in h)}</tbody></table></div>
<h2>Organizations with the most projects</h2>{_bars([(o.name, sum(o.slots_by_year.values()), str(sum(o.slots_by_year.values()))) for o in big])}
<h2>Who comes back</h2><p>{e(a3)} {len(once)} took part only once in these {len(h)} years.</p>
<h2>Use this data</h2>
<p>Download it as <a class="link" href="/data/gsoc-statistics.csv" download>CSV</a> or <a class="link" href="/data/orgscout.json">JSON</a>. You are welcome to use the numbers and charts; please link to this page as the source.</p>
{_faq(faq)}"""
    desc = f"GSoC statistics from {total:,} completed projects, {h[0]} to {h[-1]}: projects per year, top technologies, project sizes, largest organizations and how many return."
    ld = [_crumbs(base, [("OrgScout", "/"), ("Statistics", "/gsoc-statistics")]),
          {"@context": "https://schema.org", "@type": "Dataset", "name": f"Google Summer of Code statistics, {h[0]} to {h[-1]}", "description": desc, "url": f"{base}/gsoc-statistics", "dateModified": updated.isoformat(),
           "temporalCoverage": f"{h[0]}/{h[-1]}", "isAccessibleForFree": True, "creator": {"@type": "Organization", "name": "OrgScout", "url": f"{base}/about"},
           "isBasedOn": "https://summerofcode.withgoogle.com/archive",
           "distribution": [{"@type": "DataDownload", "encodingFormat": "text/csv", "contentUrl": f"{base}/data/gsoc-statistics.csv"}, {"@type": "DataDownload", "encodingFormat": "application/json", "contentUrl": f"{base}/data/orgscout.json"}]},
          _faq_ld(faq)]
    return _page(base, "/gsoc-statistics", f"GSoC statistics {h[0]}–{h[-1]}: projects, languages, orgs", desc, body, ld, updated)


def about_page(ds, base, updated) -> str:
    from .site import _crumbs, _page
    h = _history(ds)
    body = f"""<nav class="doc-crumbs" aria-label="Breadcrumb"><a href="/">OrgScout</a> / About</nav>
<h1>About OrgScout</h1>
<p class="doc-lede">OrgScout helps people choose a Google Summer of Code organization and follow a plan to get in. It is free, open source, and independent: it is not run by or affiliated with Google.</p>
<h2>Who makes it</h2><p>It is built by <a class="link" href="https://github.com/AmrendraTheCoder" rel="me noopener">AmrendraTheCoder</a>, who is preparing for GSoC {ds.target_year}. The <a class="link" href="{REPO}" rel="noopener">code is on GitHub</a>. To report a mistake or suggest something, <a class="link" href="{REPO}/issues" rel="noopener">open an issue</a>.</p>
<h2>Where the data comes from</h2><p>Organizations, projects and dates come from the public <a class="link" href="https://summerofcode.withgoogle.com" rel="noopener">Google Summer of Code</a> site: {len(ds.orgs)} organizations and {sum(len(o.projects) for o in ds.orgs.values()):,} projects from {h[0]} to {h[-1]}. Technologies and topics are the ones organizations and contributors entered themselves, with spellings such as "golang" and "Go" merged.</p>
<h2>How the fit score works</h2><p>The score is out of 100: 45% skills, 20% interests, 20% how reliably the organization returns, and 15% how many projects it takes. It says how well an organization matches you. It is not a chance of being selected, which nobody can calculate because Google does not publish how many proposals each organization receives.</p>
<h2 id="privacy">Privacy</h2>
<ul><li>Without an account, everything you enter stays in your browser.</li>
<li>If you sign in with GitHub, your profile, tracker, notes, contacts and proposals are stored in our Supabase database so they follow you between devices. Only you can read them through the app. We store your GitHub username and email address to sign you in.</li>
<li>Your resume, GitHub token and Anthropic key are never sent to us. They go only to GitHub or Anthropic, and only when you use those features.</li>
<li>There are no ads and no tracking cookies. We count visitors, once per browser a day, and keep only the daily totals. Nothing about who you are or what you look at is stored.</li>
<li>To delete your synced data, open <a class="link" href="/profile">Profile</a> and press "Delete synced copy". To have your sign-in removed as well, open an issue.</li></ul>"""
    desc = "What OrgScout is, who makes it, where its Google Summer of Code data comes from, how the fit score works, and what happens to your data."
    ld = [_crumbs(base, [("OrgScout", "/"), ("About", "/about")]),
          {"@context": "https://schema.org", "@type": "AboutPage", "name": "About OrgScout", "url": f"{base}/about", "dateModified": updated.isoformat(),
           "mainEntity": {"@type": "Organization", "name": "OrgScout", "url": base, "logo": f"{base}/icons/icon-512.png", "sameAs": [REPO]}}]
    return _page(base, "/about", "About OrgScout: data, method and privacy", desc, body, ld, updated)
