"""Rank organizations against a profile, with the reasons for each score.

score = 100 * (0.45 skill + 0.20 interest + 0.20 reliability + 0.15 capacity)
        * 0.5 if the org's stack includes something you avoid

skill        weighted share of your skills the org uses. A skill in the org's
             own tech tags counts fully; one seen only in its past projects'
             tags counts 0.7.
interest     share of your interests found in its topics, categories,
             past project topics, or description.
reliability  how many of the history years it was accepted, with recent
             years weighted more: a proxy for "will it be back next year".
capacity     average accepted projects per year it took part (log scale,
             20+ per year = full marks): more slots, better odds.
"""

import math
import re
from dataclasses import dataclass, field
from typing import List, Optional

from .data import Dataset, Org
from .profile import Profile
from .tags import matches

WEIGHTS = {"skill": 0.45, "interest": 0.20, "reliability": 0.20, "capacity": 0.15}
PROJECT_ONLY_CREDIT = 0.7
AVOID_PENALTY = 0.5


@dataclass
class Score:
    org: Org
    total: float
    parts: dict
    matched_skills: List[str] = field(default_factory=list)
    matched_interests: List[str] = field(default_factory=list)
    avoided: List[str] = field(default_factory=list)
    confirmed: bool = False        # accepted in the target year
    reasons: List[str] = field(default_factory=list)


def _skill(org: Org, profile: Profile):
    if not profile.skills:
        return 0.0, []
    own, proj = org.tech, org.project_tech
    got, matched = 0.0, []
    for s, w in profile.skills.items():
        if matches(s, own):
            got += w
            matched.append(s)
        elif matches(s, proj):
            got += w * PROJECT_ONLY_CREDIT
            matched.append(s + "*")
    return got / sum(profile.skills.values()), matched


def _interest(org: Org, profile: Profile):
    if not profile.interests:
        return 0.0, []
    pool = set(org.topics) | org.categories
    for p in org.projects:
        pool |= p.topics
    text = f"{org.tagline} {org.description}".lower()
    matched = [i for i in profile.interests
               if matches(i, pool) or re.search(r"\b" + re.escape(i) + r"\b", text)]
    return len(matched) / len(profile.interests), matched


def _reliability(org: Org, history: List[int]) -> float:
    if not history:
        return 0.0
    # weights 1..n, most recent year heaviest
    w = {y: i + 1 for i, y in enumerate(sorted(history))}
    return sum(w[y] for y in history if y in org.years) / sum(w.values())


def _capacity(org: Org) -> float:
    slots = org.slots_by_year
    if not slots:
        return 0.0
    avg = sum(slots.values()) / len(slots)
    return min(1.0, math.log1p(avg) / math.log1p(20))


def _size_fit(org: Org, profile: Profile) -> Optional[float]:
    if not profile.project_size or not org.projects:
        return None
    hits = sum(1 for p in org.projects if p.size == profile.project_size)
    return hits / len(org.projects)


def score_org(org: Org, profile: Profile, ds: Dataset) -> Score:
    history = [y for y in ds.years if y != ds.target_year]
    skill, ms = _skill(org, profile)
    interest, mi = _interest(org, profile)
    parts = {"skill": skill, "interest": interest,
             "reliability": _reliability(org, history),
             "capacity": _capacity(org)}
    total = 100 * sum(WEIGHTS[k] * v for k, v in parts.items())
    avoided = [a for a in profile.avoid if matches(a, org.tech)]
    if avoided:
        total *= AVOID_PENALTY

    s = Score(org=org, total=round(total, 1), parts=parts, matched_skills=ms,
              matched_interests=mi, avoided=avoided,
              confirmed=ds.target_year in org.years)
    slots = org.slots_by_year
    if s.confirmed:
        s.reasons.append(f"Accepted for GSoC {ds.target_year}")
    if ms:
        s.reasons.append("Uses " + ", ".join(ms))
    if mi:
        s.reasons.append("Works on " + ", ".join(mi))
    past = sorted(y for y in org.years if y != ds.target_year)
    if past:
        s.reasons.append(f"In GSoC {len(past)}x ({', '.join(map(str, past))})")
    if slots:
        s.reasons.append(f"~{sum(slots.values()) / len(slots):.0f} projects/year")
    fit = _size_fit(org, profile)
    if fit is not None and fit >= 0.5:
        s.reasons.append(f"Mostly {profile.project_size} projects")
    if avoided:
        s.reasons.append("Stack includes " + ", ".join(avoided) + " (avoided)")
    return s


def rank(ds: Dataset, profile: Profile, only_confirmed: Optional[bool] = None,
         min_years: int = 0) -> List[Score]:
    """Score every org. By default only target-year orgs are ranked once that
    list is public; before that, every org seen in the history is a candidate."""
    if only_confirmed is None:
        only_confirmed = ds.target_announced
    out = []
    for org in ds.orgs.values():
        if only_confirmed and ds.target_year not in org.years:
            continue
        if len(org.years - {ds.target_year}) < min_years:
            continue
        out.append(score_org(org, profile, ds))
    out.sort(key=lambda s: (-s.total, s.org.name.lower()))
    return out


def search(ds: Dataset, query: str) -> List[Org]:
    q = query.strip().lower()
    hits = []
    for org in ds.orgs.values():
        hay = " ".join([org.name, org.slug, org.tagline, org.description,
                        *org.tech, *org.topics, *org.categories]).lower()
        if all(word in hay for word in q.split()):
            hits.append(org)
    return sorted(hits, key=lambda o: (-len(o.years), o.name.lower()))
