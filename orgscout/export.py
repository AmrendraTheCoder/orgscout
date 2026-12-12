"""Export the cached dataset for the web app, as two compact JSON files.

orgscout.json          everything needed to rank and list organizations (loaded first)
orgscout-details.json  per-org extras shown only when one is opened: recent projects,
                       mentors and community links (loaded in the background)
"""

import json
import time
from pathlib import Path

from .data import Dataset
from .tags import ALIASES


def _vocab(projects, field):
    """Distinct tags of one kind across an org's projects, plus each
    project's tags as indexes into that list."""
    vocab, index, rows = [], {}, []
    for p in projects:
        row = []
        for t in sorted(getattr(p, field)):
            if t not in index:
                index[t] = len(vocab)
                vocab.append(t)
            row.append(index[t])
        rows.append(row)
    return vocab, rows


def build(ds: Dataset):
    """Returns (core, details)."""
    orgs, details = [], {}
    for o in sorted(ds.orgs.values(), key=lambda o: o.name.lower()):
        tech_vocab, tech_rows = _vocab(o.projects, "tech")
        topic_vocab, topic_rows = _vocab(o.projects, "topics")
        sizes = {}
        for p in o.projects:
            if p.size:
                sizes[p.size] = sizes.get(p.size, 0) + 1
        # Mentors on the org's two most recent years of projects.
        last = max((p.year for p in o.projects), default=0)
        seen = {}
        for p in o.projects:
            if p.year >= last - 1:
                for m in p.mentors:
                    n, y = seen.get(m, (0, 0))
                    seen[m] = (n + 1, max(y, p.year))
        mentors = sorted(seen.items(), key=lambda kv: (-kv[1][1], -kv[1][0], kv[0].lower()))[:12]
        recent = sorted(o.projects, key=lambda p: (-p.year, p.title))[:8]
        orgs.append({
            "slug": o.slug, "name": o.name, "tagline": o.tagline,
            "description": o.description, "website": o.website,
            "source": o.source_code, "ideas": o.ideas_link,
            "guide": o.guidance_url, "ai": o.ai_policy_url,
            "years": sorted(o.years), "tech": sorted(o.tech),
            "rawTech": sorted(o.raw_tech), "topics": sorted(o.topics),
            "cats": sorted(o.categories),
            "slots": {str(y): n for y, n in sorted(o.slots_by_year.items())},
            "sizes": sizes,
            "pt": tech_vocab, "pp": topic_vocab,
            "pj": [[a, b] for a, b in zip(tech_rows, topic_rows)],
        })
        details[o.slug] = {
            "recent": [{"y": p.year, "t": p.title, "s": p.size, "u": p.code_url}
                       for p in recent],
            "mentors": [{"n": m, "c": c, "y": y} for m, (c, y) in mentors],
            # Public chat and list links only; no email addresses.
            "contacts": {k: v for k, v in o.contacts.items()
                         if k and v.startswith("http")},
        }
    return {
        "generatedAt": int(time.time()),
        "targetYear": ds.target_year,
        "targetAnnounced": ds.target_announced,
        "years": ds.years,
        "aliases": ALIASES,
        "milestones": [{"label": m["label"], "at": m["datetime"]}
                       for m in ds.milestones(ds.target_year, full=True)],
        "orgs": orgs,
    }, details


def details_path(path: Path) -> Path:
    path = Path(path)
    return path.with_name(path.stem + "-details" + path.suffix)


def write(ds: Dataset, path: Path) -> int:
    """Write the core file at `path` and the details file beside it. Returns the core size."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    core, details = build(ds)
    dump = lambda obj: json.dumps(obj, separators=(",", ":"), ensure_ascii=False)
    path.write_text(dump(core), encoding="utf-8")
    details_path(path).write_text(dump(details), encoding="utf-8")
    return path.stat().st_size
