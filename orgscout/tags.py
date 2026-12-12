"""Normalization of the free-form tech/topic tags organizations write."""

import re
from typing import Iterable, Set

ALIASES = {
    "c++": "cpp", "c/c++": "cpp", "c\\c++": "cpp", "cplusplus": "cpp",
    "js": "javascript", "node": "nodejs", "node.js": "nodejs",
    "ts": "typescript", "py": "python", "python3": "python",
    "golang": "go", "reactjs": "react", "react.js": "react",
    "vue.js": "vue", "vuejs": "vue", "postgres": "postgresql",
    "ml": "machine learning", "ai": "artificial intelligence",
    "dl": "deep learning", "llm": "llms", "large language models": "llms",
    "k8s": "kubernetes", "html5": "html", "css3": "css",
    "rustlang": "rust", "shell": "bash", "sh": "bash",
}

_SPLIT = re.compile(r"\s*[,;|/\\]\s*")


def normalize(tag: str) -> Set[str]:
    """Turn one raw tag into a set of canonical tokens.

    "C\\C++" -> {"cpp"}; "Python/Django" -> {"python", "django"}.
    """
    raw = tag.strip().lower()
    if not raw:
        return set()
    if raw in ALIASES:
        return {ALIASES[raw]}
    parts = [p for p in _SPLIT.split(raw) if p]
    return {ALIASES.get(p, p) for p in parts}


def normalize_all(tags: Iterable[str]) -> Set[str]:
    out: Set[str] = set()
    for t in tags or ():
        out |= normalize(t)
    return out


def matches(wanted: str, have: Set[str]) -> bool:
    """A wanted term matches a tag exactly, or as a whole word inside a
    multi-word tag ("machine learning" matches "machine learning ops")."""
    if wanted in have:
        return True
    if len(wanted) < 3:
        return False
    pat = re.compile(r"(?<![a-z0-9])" + re.escape(wanted) + r"(?![a-z0-9])")
    return any(pat.search(h) for h in have)
