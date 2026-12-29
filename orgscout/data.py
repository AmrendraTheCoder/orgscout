"""Download, cache and aggregate public GSoC data.

Sources (public, no auth):
  /api/program/                          program list with milestone dates
  /api/program/<year>/organizations/     accepted orgs for a year ([] until announced)
  /api/projects/                         every completed project, all archived years
"""

import gzip
import http.client
import json
import os
import re
import time
import urllib.error
import urllib.request
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Set

from . import HISTORY_YEARS, TARGET_YEAR
from .tags import normalize_all

BASE = "https://summerofcode.withgoogle.com/api"
USER_AGENT = "orgscout/0.1"


def default_data_dir() -> Path:
    return Path(os.environ.get("ORGSCOUT_DATA", Path.cwd() / "data"))


# ---------------------------------------------------------------- fetching

def _get_json(url: str, timeout: int = 120, attempts: int = 6):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT,
                                               "Accept": "application/json",
                                               "Accept-Encoding": "gzip"})
    for i in range(attempts):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
                return json.loads(body.decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code < 500 or i == attempts - 1:
                raise
        except (http.client.HTTPException, urllib.error.URLError, OSError, ValueError):
            if i == attempts - 1:
                raise
        time.sleep(min(2 ** i, 10))


def _write(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj), encoding="utf-8")
    tmp.replace(path)


def fetch(data_dir: Path, years: Iterable[int] = (*HISTORY_YEARS, TARGET_YEAR),
          projects: bool = True, log=print) -> Dict[str, int]:
    """Refresh the local cache. Returns counts of what was saved."""
    counts = {}
    programs = _get_json(f"{BASE}/program/")
    _write(data_dir / "programs.json", programs)
    counts["programs"] = len(programs)
    for y in years:
        orgs = _get_json(f"{BASE}/program/{y}/organizations/")
        _write(data_dir / f"orgs-{y}.json", orgs)
        counts[f"orgs-{y}"] = len(orgs)
        log(f"  {y}: {len(orgs)} organizations")
    if projects:
        log("  projects: downloading (~14 MB)...")
        raw = _get_json(f"{BASE}/projects/", timeout=300)
        slim = [{k: p.get(k) for k in (
            "uid", "title", "body_short", "size", "tech_tags", "topic_tags",
            "organization_slug", "program_slug", "contributor_name",
            "project_code_url", "assigned_mentors")}
            for p in raw.get("entities", {}).get("projects", [])]
        _write(data_dir / "projects.json", slim)
        counts["projects"] = len(slim)
        log(f"  projects: {len(slim)} saved")
    _write(data_dir / "meta.json", {"fetched_at": int(time.time())})
    return counts


# ---------------------------------------------------------------- model

@dataclass
class Project:
    uid: str
    title: str
    year: int
    org_slug: str
    size: str = ""
    summary: str = ""
    tech: Set[str] = field(default_factory=set)
    topics: Set[str] = field(default_factory=set)
    code_url: str = ""
    mentors: List[str] = field(default_factory=list)


@dataclass
class Org:
    slug: str
    name: str
    tagline: str = ""
    description: str = ""
    website: str = ""
    source_code: str = ""
    ideas_link: str = ""
    guidance_url: str = ""
    ai_policy_url: str = ""
    latest_year: int = 0
    years: Set[int] = field(default_factory=set)
    tech: Set[str] = field(default_factory=set)
    topics: Set[str] = field(default_factory=set)
    categories: Set[str] = field(default_factory=set)
    raw_tech: Set[str] = field(default_factory=set)
    contacts: Dict[str, str] = field(default_factory=dict)
    projects: List[Project] = field(default_factory=list)

    def projects_in(self, year: int) -> List[Project]:
        return [p for p in self.projects if p.year == year]

    @property
    def slots_by_year(self) -> Dict[int, int]:
        out: Dict[int, int] = defaultdict(int)
        for p in self.projects:
            out[p.year] += 1
        return dict(out)

    @property
    def project_tech(self) -> Set[str]:
        out: Set[str] = set()
        for p in self.projects:
            out |= p.tech
        return out


@dataclass
class Dataset:
    orgs: Dict[str, Org]
    years: List[int]              # years with org data, ascending
    target_year: int
    target_announced: bool        # target year's org list is public
    programs: list = field(default_factory=list)

    def milestones(self, year: int, full: bool = False) -> List[dict]:
        """Milestones sorted by date. Unless full, drop the per-project-size
        evaluation dates, keeping the ones every contributor shares."""
        for p in self.programs:
            if str(p.get("slug")) == str(year):
                ms = sorted(p.get("milestones", []), key=lambda m: m["datetime"])
                if not full:
                    ms = [m for m in ms if not re.search(
                        r"\((small|medium|large) project\)", m.get("label", ""))]
                return ms
        return []


def _read(path: Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def load(data_dir: Path, target_year: int = TARGET_YEAR) -> Dataset:
    orgs: Dict[str, Org] = {}
    years: List[int] = []
    files = sorted(data_dir.glob("orgs-*.json"),
                   key=lambda p: int(p.stem.split("-")[1]))
    if not files:
        raise FileNotFoundError(
            f"No cached data in {data_dir}. Run `orgscout fetch` first.")
    for f in files:
        y = int(f.stem.split("-")[1])
        rows = _read(f, [])
        if rows:
            years.append(y)
        for r in rows:
            o = orgs.get(r["slug"])
            if o is None:
                o = orgs[r["slug"]] = Org(slug=r["slug"], name=r["name"])
            o.years.add(y)
            # Later years overwrite descriptive fields (files are sorted).
            o.latest_year = y
            o.name = r.get("name") or o.name
            o.tagline = r.get("tagline") or o.tagline
            o.description = r.get("description") or o.description
            o.website = r.get("website_url") or o.website
            o.source_code = r.get("source_code") or o.source_code
            o.ideas_link = r.get("ideas_link") or o.ideas_link
            o.guidance_url = r.get("contributor_guidance_url") or o.guidance_url
            o.ai_policy_url = r.get("ai_policy_url") or o.ai_policy_url
            o.raw_tech |= set(r.get("tech_tags") or [])
            o.tech |= normalize_all(r.get("tech_tags"))
            o.topics |= normalize_all(r.get("topic_tags"))
            o.categories |= {c.lower() for c in r.get("categories") or []}
            for c in r.get("contact_links") or []:
                o.contacts.setdefault(c.get("name", ""), c.get("value", ""))

    for p in _read(data_dir / "projects.json", []):
        o = orgs.get(p.get("organization_slug"))
        if o is None:
            continue
        o.projects.append(Project(
            uid=p["uid"], title=p.get("title", ""),
            year=int(p.get("program_slug") or 0), org_slug=o.slug,
            size=p.get("size") or "", summary=p.get("body_short") or "",
            tech=normalize_all(p.get("tech_tags")),
            topics=normalize_all(p.get("topic_tags")),
            code_url=p.get("project_code_url") or "",
            mentors=[m for m in p.get("assigned_mentors") or [] if m]))

    return Dataset(orgs=orgs, years=years, target_year=target_year,
                   target_announced=target_year in years,
                   programs=_read(data_dir / "programs.json", []))
