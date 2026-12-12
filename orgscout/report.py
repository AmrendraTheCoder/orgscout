"""Self-contained HTML report of a ranking (no external assets)."""

import datetime as dt
from html import escape
from typing import List

from .data import Dataset
from .profile import Profile
from .scoring import Score

CSS = """
:root{--bg:#fafaf9;--fg:#1c1917;--mut:#78716c;--line:#e7e5e4;--acc:#b45309;--card:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#1c1917;--fg:#f5f5f4;--mut:#a8a29e;--line:#44403c;--acc:#f59e0b;--card:#292524}}
*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui,sans-serif;background:var(--bg);color:var(--fg)}
main{max-width:980px;margin:0 auto;padding:32px 20px 64px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:32px 0 12px}
.mut{color:var(--mut)}a{color:var(--acc)}
.tl{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin:12px 0}
.ms{border:1px solid var(--line);border-radius:8px;padding:8px 10px;background:var(--card);font-size:13px}
.ms.past{opacity:.5}.ms b{display:block}
input{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--card);color:var(--fg);font:inherit;margin-bottom:12px}
.org{border:1px solid var(--line);border-radius:10px;background:var(--card);padding:14px 16px;margin-bottom:10px}
.hd{display:flex;gap:12px;align-items:baseline;justify-content:space-between}
.hd h3{margin:0;font-size:16px}.sc{font-variant-numeric:tabular-nums;font-weight:700;color:var(--acc);font-size:20px}
.bars{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0 6px;font-size:12px}
.bar{height:6px;background:var(--line);border-radius:3px;overflow:hidden;margin-top:2px}.bar i{display:block;height:100%;background:var(--acc)}
.tags{font-size:12px}.tag{display:inline-block;border:1px solid var(--line);border-radius:999px;padding:1px 8px;margin:2px 4px 0 0}
.ok{color:#15803d;font-weight:600}ul{margin:6px 0 0;padding-left:18px}
details summary{cursor:pointer;font-size:13px;color:var(--mut);margin-top:6px}
"""

JS = """
const q=document.getElementById('q');q.addEventListener('input',()=>{const v=q.value.toLowerCase();
document.querySelectorAll('.org').forEach(e=>{e.style.display=e.dataset.s.includes(v)?'':'none'})});
"""


def _bar(label: str, v: float) -> str:
    return (f'<div>{label} {v * 100:.0f}%<div class="bar"><i style="width:{v * 100:.0f}%">'
            f'</i></div></div>')


def _card(i: int, s: Score, ds: Dataset) -> str:
    o = s.org
    links = [(t, u) for t, u in (("ideas", o.ideas_link), ("guide", o.guidance_url),
                                 ("code", o.source_code), ("site", o.website),
                                 ("AI policy", o.ai_policy_url)) if u]
    recent = sorted(o.projects, key=lambda p: -p.year)[:6]
    blob = " ".join([o.name, o.tagline, *o.tech, *o.topics]).lower()
    badge = f' <span class="ok">✓ {ds.target_year}</span>' if s.confirmed else ""
    bars = "".join(_bar(k, s.parts[k]) for k in ("skill", "interest", "reliability", "capacity"))
    reasons = "".join(f"<li>{escape(r)}</li>" for r in s.reasons)
    tags = "".join(f'<span class="tag">{escape(t)}</span>' for t in sorted(o.raw_tech)[:14])
    link_html = " · ".join(f'<a href="{escape(u)}" target="_blank" rel="noopener">{t}</a>'
                           for t, u in links)
    proj = ""
    if recent:
        items = "".join(f'<li>{p.year} · {escape(p.title)} <span class="mut">({escape(p.size)})</span></li>'
                        for p in recent)
        proj = f"<details><summary>Recent projects</summary><ul>{items}</ul></details>"
    return (f'<div class="org" data-s="{escape(blob)}">'
            f'<div class="hd"><h3>{i}. {escape(o.name)}{badge}</h3><span class="sc">{s.total:.0f}</span></div>'
            f'<div class="mut">{escape(o.tagline)}</div><div class="bars">{bars}</div>'
            f'<ul>{reasons}</ul><div class="tags">{tags}</div>'
            f'<div style="margin-top:6px;font-size:13px">{link_html}</div>{proj}</div>')


def render(ds: Dataset, profile: Profile, scores: List[Score], today: dt.date = None) -> str:
    today = today or dt.date.today()
    span = f"{min(ds.years)}–{max(ds.years)}" if ds.years else "past years"
    status = (f"GSoC {ds.target_year} organizations are announced: only accepted orgs are ranked."
              if ds.target_announced else
              f"GSoC {ds.target_year} organizations are not announced yet, so every org from "
              f"{span} is ranked. Re-run <code>orgscout fetch</code> once they are.")
    ms_html = []
    for m in ds.milestones(ds.target_year):
        d = dt.date.fromisoformat(m["datetime"][:10])
        delta = (d - today).days
        when = "done" if delta < 0 else ("today" if delta == 0 else f"in {delta} days")
        ms_html.append(f'<div class="ms{" past" if delta < 0 else ""}"><b>{escape(m["label"])}</b>'
                       f'{d:%d %b %Y} · <span class="mut">{when}</span></div>')
    skills = ", ".join(f"{k} ({v})" for k, v in sorted(profile.skills.items(), key=lambda kv: -kv[1]))
    cards = "".join(_card(i, s, ds) for i, s in enumerate(scores, 1))
    who = escape(profile.name + "'s") if profile.name else "Your"
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OrgScout · GSoC {ds.target_year}</title><style>{CSS}</style></head>
<body><main>
<h1>OrgScout · GSoC {ds.target_year}</h1>
<div class="mut">{who} shortlist · generated {today:%d %b %Y}</div>
<p>{status}</p>
<p class="mut">Skills: {escape(skills) or '—'}<br>Interests: {escape(', '.join(profile.interests)) or '—'}</p>
<h2>GSoC {ds.target_year} timeline</h2>
<div class="tl">{''.join(ms_html) or '<span class="mut">No timeline published.</span>'}</div>
<h2>Top {len(scores)} organizations</h2>
<input id="q" placeholder="Filter by name or tag…">
{cards}
<p class="mut" style="font-size:12px">Score = 45% skill match + 20% interest + 20% reliability
(years in GSoC, recent weighted) + 15% capacity (projects per year). A term marked * appears
only in past project tags and counts partially, by how many projects use it. Data: summerofcode.withgoogle.com public API.</p>
</main><script>{JS}</script></body></html>"""
