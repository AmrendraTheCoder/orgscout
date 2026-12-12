"""Command line interface: `orgscout <command>` or `python -m orgscout <command>`."""

import argparse
import datetime as dt
import json
import sys
import textwrap
from pathlib import Path

from . import HISTORY_YEARS, TARGET_YEAR, __version__
from . import data as D
from . import export as X
from . import site as W
from .profile import EXAMPLE, Profile
from .report import render
from .scoring import rank, score_org, search


def _ds(args):
    return D.load(Path(args.data_dir), target_year=args.year)


def _profile(args) -> Profile:
    if getattr(args, "profile", None):
        return Profile.load(args.profile)
    if getattr(args, "skills", None) or getattr(args, "interests", None):
        return Profile.quick(args.skills or "", args.interests or "")
    default = Path("profile.json")
    if default.exists():
        return Profile.load(default)
    sys.exit("No profile. Pass --profile FILE, --skills/--interests, "
             "or run `orgscout init` to create profile.json.")


def cmd_fetch(args):
    years = sorted(set(args.years or (*HISTORY_YEARS, args.year)))
    print(f"Fetching GSoC data for {', '.join(map(str, years))} into {args.data_dir}")
    counts = D.fetch(Path(args.data_dir), years, projects=not args.no_projects)
    n = counts.get(f"orgs-{args.year}", 0)
    print(f"GSoC {args.year}: " + (f"{n} organizations announced." if n else
                                   "organizations not announced yet."))


def cmd_init(args):
    p = Path(args.output)
    if p.exists() and not args.force:
        sys.exit(f"{p} exists; pass --force to overwrite.")
    p.write_text(json.dumps(EXAMPLE, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {p}. Edit your skills and interests, then run `orgscout rank`.")


def cmd_timeline(args):
    ds = _ds(args)
    today = dt.date.today()
    ms = ds.milestones(args.year, full=args.full)
    if not ms:
        sys.exit(f"No timeline for {args.year} in the cache.")
    print(f"GSoC {args.year} timeline")
    for m in ms:
        d = dt.date.fromisoformat(m["datetime"][:10])
        delta = (d - today).days
        when = "done" if delta < 0 else ("TODAY" if delta == 0 else f"in {delta} days")
        print(f"  {d:%a %d %b %Y}  {m['label']:<50} {when}")


def cmd_rank(args):
    ds = _ds(args)
    prof = _profile(args)
    only = True if args.confirmed else (False if args.all else None)
    scores = rank(ds, prof, only_confirmed=only, min_years=args.min_years)[: args.top]
    if args.json:
        print(json.dumps([{"slug": s.org.slug, "name": s.org.name, "score": s.total,
                           "parts": {k: round(v, 3) for k, v in s.parts.items()},
                           "confirmed": s.confirmed, "reasons": s.reasons,
                           "ideas": s.org.ideas_link} for s in scores], indent=2))
        return
    if not ds.target_announced:
        print(f"(GSoC {ds.target_year} orgs not announced yet: ranking all "
              f"{min(ds.years)}–{max(ds.years)} orgs)\n")
    for i, s in enumerate(scores, 1):
        tick = " ✓" if s.confirmed else ""
        print(f"{i:>3}. {s.total:5.1f}  {s.org.name}{tick}  [{s.org.slug}]")
        print(textwrap.fill("; ".join(s.reasons), width=90,
                            initial_indent=" " * 12, subsequent_indent=" " * 12))


def cmd_report(args):
    ds = _ds(args)
    prof = _profile(args)
    only = True if args.confirmed else (False if args.all else None)
    scores = rank(ds, prof, only_confirmed=only, min_years=args.min_years)[: args.top]
    out = Path(args.output)
    out.write_text(render(ds, prof, scores), encoding="utf-8")
    print(f"Wrote {out} ({len(scores)} orgs).")


def cmd_org(args):
    ds = _ds(args)
    org = ds.orgs.get(args.slug)
    if org is None:
        hits = search(ds, args.slug)
        if len(hits) == 1:
            org = hits[0]
        else:
            names = ", ".join(o.slug for o in hits[:10]) or "none"
            sys.exit(f"No org '{args.slug}'. Matches: {names}")
    print(f"{org.name}  [{org.slug}]")
    print(f"  {org.tagline}")
    print(f"  Years:  {', '.join(map(str, sorted(org.years)))}")
    slots = org.slots_by_year
    if slots:
        print("  Projects/year: " + ", ".join(f"{y}: {n}" for y, n in sorted(slots.items())))
    print(f"  Tech:   {', '.join(sorted(org.raw_tech))}")
    print(f"  Topics: {', '.join(sorted(org.topics))}")
    for label, url in (("Ideas", org.ideas_link), ("Guide", org.guidance_url),
                       ("Code", org.source_code), ("Site", org.website),
                       ("AI policy", org.ai_policy_url)):
        if url:
            print(f"  {label + ':':<10}{url}")
    for k, v in org.contacts.items():
        print(f"  {k + ':':<10}{v}")
    if getattr(args, "profile", None) or getattr(args, "skills", None) or Path("profile.json").exists():
        s = score_org(org, _profile(args), ds)
        print(f"\n  Fit score {s.total}: " + ", ".join(f"{k} {v:.0%}" for k, v in s.parts.items()))
    recent = sorted(org.projects, key=lambda p: (-p.year, p.title))[: args.projects]
    if recent:
        print("\n  Recent projects:")
        for p in recent:
            print(f"    {p.year}  {p.title}  ({p.size or '?'}; {', '.join(sorted(p.tech)) or '-'})")


def cmd_search(args):
    ds = _ds(args)
    hits = search(ds, " ".join(args.query))
    for o in hits[: args.top]:
        print(f"{o.name:<45} {o.slug:<40} {','.join(map(str, sorted(o.years)))}")
    print(f"\n{len(hits)} match(es).")


def cmd_export(args):
    ds = _ds(args)
    size = X.write(ds, Path(args.output))
    extra = X.details_path(Path(args.output))
    print(f"Wrote {args.output} ({len(ds.orgs)} orgs, {size / 1024:.0f} KB) and {extra.name} ({extra.stat().st_size / 1024:.0f} KB).")


def cmd_site(args):
    ds = _ds(args)
    meta = Path(args.data_dir) / "meta.json"
    updated = dt.date.today()
    if meta.exists():
        updated = dt.date.fromtimestamp(json.loads(meta.read_text())["fetched_at"])
    n = W.build(ds, Path(args.output), base=args.base_url, updated=updated)
    print(f"Wrote {n} pages, sitemap.xml, robots.txt and llms.txt into {args.output}.")


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="orgscout",
                                description="Find the GSoC organizations that fit you.")
    p.add_argument("--version", action="version", version=f"orgscout {__version__}")
    p.add_argument("--data-dir", default=str(D.default_data_dir()),
                   help="cache directory (default ./data or $ORGSCOUT_DATA)")
    p.add_argument("--year", type=int, default=TARGET_YEAR, help="target GSoC year")
    sub = p.add_subparsers(dest="cmd", required=True)

    def profile_opts(sp):
        sp.add_argument("--profile", type=Path, help="profile JSON (default ./profile.json)")
        sp.add_argument("--skills", help="quick profile: comma-separated skills")
        sp.add_argument("--interests", help="quick profile: comma-separated interests")

    def rank_opts(sp, top):
        profile_opts(sp)
        sp.add_argument("--top", type=int, default=top)
        sp.add_argument("--min-years", type=int, default=0,
                        help="only orgs accepted in at least N past years")
        g = sp.add_mutually_exclusive_group()
        g.add_argument("--confirmed", action="store_true",
                       help="only orgs accepted for the target year")
        g.add_argument("--all", action="store_true",
                       help="rank every known org even after the target year is announced")

    sp = sub.add_parser("fetch", help="download GSoC data into the cache")
    sp.add_argument("--years", type=int, nargs="*")
    sp.add_argument("--no-projects", action="store_true", help="skip the 14 MB project list")
    sp.set_defaults(fn=cmd_fetch)

    sp = sub.add_parser("init", help="write an example profile.json")
    sp.add_argument("-o", "--output", default="profile.json")
    sp.add_argument("--force", action="store_true")
    sp.set_defaults(fn=cmd_init)

    sp = sub.add_parser("timeline", help="show the target year's deadlines")
    sp.add_argument("--full", action="store_true",
                    help="include per-project-size evaluation dates")
    sp.set_defaults(fn=cmd_timeline)

    sp = sub.add_parser("rank", help="rank orgs for your profile")
    rank_opts(sp, 20)
    sp.add_argument("--json", action="store_true")
    sp.set_defaults(fn=cmd_rank)

    sp = sub.add_parser("report", help="write an HTML shortlist")
    rank_opts(sp, 30)
    sp.add_argument("-o", "--output", default="orgscout-report.html")
    sp.set_defaults(fn=cmd_report)

    sp = sub.add_parser("org", help="details of one org")
    sp.add_argument("slug")
    sp.add_argument("--projects", type=int, default=8)
    profile_opts(sp)
    sp.set_defaults(fn=cmd_org)

    sp = sub.add_parser("search", help="search orgs by name, tech or topic")
    sp.add_argument("query", nargs="+")
    sp.add_argument("--top", type=int, default=30)
    sp.set_defaults(fn=cmd_search)
    sp = sub.add_parser("site", help="write crawlable pages, sitemap, robots.txt and llms.txt")
    sp.add_argument("-o", "--output", default="web")
    sp.add_argument("--base-url", default=W.DEFAULT_BASE, help="public address of the site")
    sp.set_defaults(fn=cmd_site)

    sp = sub.add_parser("export", help="write the web app's data file")
    sp.add_argument("-o", "--output", default="web/data/orgscout.json")
    sp.set_defaults(fn=cmd_export)
    return p


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        args.fn(args)
    except FileNotFoundError as e:
        sys.exit(str(e))


if __name__ == "__main__":
    main()
