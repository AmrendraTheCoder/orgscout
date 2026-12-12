"""Your contributor profile: what you know and what you want to work on."""

import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

from .tags import normalize

EXAMPLE = {
    "name": "Your Name",
    "skills": {"python": 3, "django": 2, "javascript": 2, "react": 1, "git": 2},
    "interests": ["machine learning", "web", "education"],
    "avoid": ["java"],
    "project_size": "medium",
    "notes": "skills: 1 = familiar, 2 = comfortable, 3 = strong. "
             "project_size: small | medium | large | null",
}


@dataclass
class Profile:
    name: str = ""
    skills: Dict[str, int] = field(default_factory=dict)   # canonical -> 1..3
    interests: List[str] = field(default_factory=list)
    avoid: List[str] = field(default_factory=list)
    project_size: Optional[str] = None

    @classmethod
    def from_dict(cls, d: dict) -> "Profile":
        skills: Dict[str, int] = {}
        raw = d.get("skills") or {}
        if isinstance(raw, list):
            raw = {s: 2 for s in raw}
        for k, w in raw.items():
            w = max(1, min(3, int(w)))
            for tok in normalize(k):
                skills[tok] = max(w, skills.get(tok, 0))
        canon = lambda xs: sorted({t for x in xs or [] for t in normalize(x)})
        size = (d.get("project_size") or "").strip().lower() or None
        if size not in (None, "small", "medium", "large"):
            raise ValueError(f"project_size must be small, medium or large, not {size!r}")
        return cls(name=d.get("name", ""), skills=skills,
                   interests=canon(d.get("interests")),
                   avoid=canon(d.get("avoid")), project_size=size)

    @classmethod
    def load(cls, path: Path) -> "Profile":
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))

    @classmethod
    def quick(cls, skills: str = "", interests: str = "") -> "Profile":
        split = lambda s: [x.strip() for x in s.split(",") if x.strip()]
        return cls.from_dict({"skills": split(skills), "interests": split(interests)})
