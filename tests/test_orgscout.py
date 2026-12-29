import json
from pathlib import Path

import pytest

from orgscout import data as D
from orgscout.cli import main
from orgscout.profile import Profile
from orgscout.report import render
from orgscout.scoring import rank, score_org, search
from orgscout.tags import matches, normalize, normalize_all


def org(slug, name, tech, topics, cats=("Science and medicine",), **kw):
    return {"name": name, "slug": slug, "tagline": kw.get("tagline", name + " tagline"),
            "description": kw.get("description", ""), "tech_tags": list(tech),
            "topic_tags": list(topics), "categories": list(cats),
            "ideas_link": f"https://{slug}.org/ideas", "source_code": f"https://github.com/{slug}",
            "website_url": f"https://{slug}.org", "contributor_guidance_url": None,
            "ai_policy_url": None, "contact_links": [{"name": "chat", "value": "https://chat"}]}


def proj(uid, slug, year, tech=("python",), topics=(), size="medium"):
    return {"uid": uid, "title": f"Project {uid}", "body_short": "", "size": size,
            "tech_tags": list(tech), "topic_tags": list(topics),
            "organization_slug": slug, "program_slug": str(year)}


PROGRAMS = [{"slug": "2027", "milestones": [
    {"name": "org_announce_public", "datetime": "2027-02-18T18:00:00Z", "label": "Orgs announced"},
    {"name": "midterm_small", "datetime": "2027-06-21T18:00:00Z",
     "label": "Midterm Evaluation Start (small project)"},
    {"name": "proposal_deadline", "datetime": "2027-03-30T18:00:00Z", "label": "Proposal deadline"}]}]


@pytest.fixture
def data_dir(tmp_path):
    pyorg = org("pyorg", "Py Org", ["Python", "Django"], ["machine learning", "web"])
    jorg = org("jorg", "Java Org", ["Java", "Kotlin"], ["android"])
    corg = org("corg", "C Org", ["C\\C++", "linux"], ["operating systems"])
    newbie = org("newbie", "New Org", ["python"], ["education"])
    files = {
        "orgs-2024.json": [pyorg, jorg, corg],
        "orgs-2025.json": [pyorg, jorg, corg],
        "orgs-2026.json": [pyorg, corg, newbie],
        "orgs-2027.json": [],
        "programs.json": PROGRAMS,
        "projects.json": [proj(f"p{i}", "pyorg", 2024 + i % 3) for i in range(15)]
                         + [proj("j1", "jorg", 2025, tech=["java"])]
                         + [proj("c1", "corg", 2026, tech=["c", "rust"], size="large")],
    }
    for name, obj in files.items():
        (tmp_path / name).write_text(json.dumps(obj))
    return tmp_path


def announce_2027(data_dir, slugs):
    orgs = {o["slug"]: o for o in json.loads((data_dir / "orgs-2026.json").read_text())}
    orgs.update({o["slug"]: o for o in json.loads((data_dir / "orgs-2025.json").read_text())})
    (data_dir / "orgs-2027.json").write_text(json.dumps([orgs[s] for s in slugs]))


# ------------------------------------------------------------------ tags

def test_normalize_aliases_and_splits():
    assert normalize("C\\C++") == {"cpp"}
    assert normalize("c/c++") == {"cpp"}
    assert normalize("Python/Django") == {"python", "django"}
    assert normalize(" JS ") == {"javascript"}
    assert normalize("") == set()
    assert normalize_all(["ML", "Node.js, TS"]) == {"machine learning", "nodejs", "typescript"}


def test_matches_whole_words_only():
    assert matches("python", {"python"})
    assert matches("machine learning", {"applied machine learning"})
    assert not matches("java", {"javascript"})
    assert not matches("go", {"google cloud"})


# --------------------------------------------------------------- profile

def test_profile_normalizes_and_clamps():
    p = Profile.from_dict({"skills": {"Python": 5, "C++": 0, "JS": 2},
                           "interests": ["ML"], "avoid": ["Java"]})
    assert p.skills == {"python": 3, "cpp": 1, "javascript": 2}
    assert p.interests == ["machine learning"]
    assert p.avoid == ["java"]


def test_profile_list_skills_and_bad_size():
    assert Profile.from_dict({"skills": ["rust"]}).skills == {"rust": 2}
    with pytest.raises(ValueError):
        Profile.from_dict({"project_size": "huge"})


# ------------------------------------------------------------------ data

def test_milestones_sorted_and_filtered(data_dir):
    ds = D.load(data_dir)
    assert [m["label"] for m in ds.milestones(2027)] == ["Orgs announced", "Proposal deadline"]
    assert len(ds.milestones(2027, full=True)) == 3
    assert ds.milestones(1999) == []


def test_load_aggregates_years_and_projects(data_dir):
    ds = D.load(data_dir)
    assert ds.years == [2024, 2025, 2026]
    assert not ds.target_announced
    py = ds.orgs["pyorg"]
    assert py.years == {2024, 2025, 2026}
    assert py.slots_by_year == {2024: 5, 2025: 5, 2026: 5}
    assert "cpp" in ds.orgs["corg"].tech
    assert ds.orgs["jorg"].latest_year == 2025


def test_load_without_cache_errors(tmp_path):
    with pytest.raises(FileNotFoundError):
        D.load(tmp_path)


def test_fetch_writes_cache(tmp_path, monkeypatch):
    def fake(url, timeout=0):
        if url.endswith("/program/"):
            return PROGRAMS
        if "/organizations/" in url:
            return [] if "2027" in url else [org("a", "A", ["go"], [])]
        return {"entities": {"projects": [dict(proj("x", "a", 2026), status="passed")]}}
    monkeypatch.setattr(D, "_get_json", fake)
    counts = D.fetch(tmp_path, [2026, 2027], log=lambda *_: None)
    assert counts == {"programs": 1, "orgs-2026": 1, "orgs-2027": 0, "projects": 1}
    assert "status" not in json.loads((tmp_path / "projects.json").read_text())[0]
    ds = D.load(tmp_path)
    assert ds.orgs["a"].slots_by_year == {2026: 1}


# --------------------------------------------------------------- scoring

def test_python_profile_prefers_python_org(data_dir):
    ds = D.load(data_dir)
    prof = Profile.from_dict({"skills": {"python": 3}, "interests": ["machine learning"]})
    scores = rank(ds, prof)
    assert scores[0].org.slug == "pyorg"
    assert scores[0].parts["skill"] == 1.0
    assert scores[0].parts["interest"] == 1.0
    assert "Uses python" in scores[0].reasons


def test_project_only_skill_gets_partial_credit(data_dir):
    ds = D.load(data_dir)
    s = score_org(ds.orgs["corg"], Profile.from_dict({"skills": {"rust": 2}}), ds)
    assert s.parts["skill"] == pytest.approx(0.7)
    assert s.matched_skills == ["rust*"]


def test_rare_project_tag_at_big_org_earns_little(data_dir):
    ds = D.load(data_dir)
    py = ds.orgs["pyorg"]                 # 15 projects, none use go
    py.projects[0].tech = {"go"}          # 1 of 15 -> share 0.067
    s = score_org(py, Profile.from_dict({"skills": {"go": 2}}), ds)
    assert s.parts["skill"] == pytest.approx(0.7 * (1 / 15) / 0.25)
    assert s.matched_skills == []         # too weak to list as a reason


def test_interest_in_project_topics_is_partial(data_dir):
    ds = D.load(data_dir)
    for p in ds.orgs["jorg"].projects:
        p.topics = {"robotics"}
    s = score_org(ds.orgs["jorg"], Profile.from_dict({"interests": ["robotics"]}), ds)
    assert s.parts["interest"] == pytest.approx(0.7)
    assert s.matched_interests == ["robotics*"]


def test_avoid_halves_score(data_dir):
    ds = D.load(data_dir)
    base = score_org(ds.orgs["jorg"], Profile.from_dict({"skills": {"kotlin": 2}}), ds)
    avoided = score_org(ds.orgs["jorg"], Profile.from_dict({"skills": {"kotlin": 2},
                                                            "avoid": ["java"]}), ds)
    assert avoided.total == pytest.approx(base.total * 0.5, abs=0.1)
    assert avoided.avoided == ["java"]


def test_reliability_weights_recent_years(data_dir):
    ds = D.load(data_dir)
    prof = Profile()
    # jorg: 2024+2025 -> (1+2)/6 ; newbie: 2026 only -> 3/6
    assert score_org(ds.orgs["jorg"], prof, ds).parts["reliability"] == pytest.approx(0.5)
    assert score_org(ds.orgs["newbie"], prof, ds).parts["reliability"] == pytest.approx(0.5)
    assert score_org(ds.orgs["pyorg"], prof, ds).parts["reliability"] == pytest.approx(1.0)


def test_rank_switches_to_confirmed_after_announcement(data_dir):
    prof = Profile.from_dict({"skills": ["python"]})
    assert len(rank(D.load(data_dir), prof)) == 4
    announce_2027(data_dir, ["corg", "jorg"])
    ds = D.load(data_dir)
    assert ds.target_announced
    scores = rank(ds, prof)
    assert {s.org.slug for s in scores} == {"corg", "jorg"}
    assert all(s.confirmed for s in scores)
    assert "Accepted for GSoC 2027" in scores[0].reasons
    # 2027 must not count as a history year for reliability
    assert scores[0].parts["reliability"] <= 1.0
    assert len(rank(ds, prof, only_confirmed=False)) == 4


def test_min_years_filter(data_dir):
    ds = D.load(data_dir)
    assert {s.org.slug for s in rank(ds, Profile(), min_years=3)} == {"pyorg", "corg"}


def test_search(data_dir):
    ds = D.load(data_dir)
    assert [o.slug for o in search(ds, "python")][0] == "pyorg"
    assert search(ds, "operating systems")[0].slug == "corg"
    assert search(ds, "nothing-like-this") == []


# ---------------------------------------------------------------- output

def test_report_renders_and_escapes(data_dir):
    ds = D.load(data_dir)
    ds.orgs["pyorg"].name = "<script>x</script>"
    prof = Profile.from_dict({"name": "Ada", "skills": ["python"]})
    html = render(ds, prof, rank(ds, prof))
    assert html.startswith("<!DOCTYPE html>")
    assert "&lt;script&gt;x&lt;/script&gt;" in html
    assert "Proposal deadline" in html
    assert "Ada&#x27;s shortlist" in html


def test_cli_end_to_end(data_dir, tmp_path, capsys, monkeypatch):
    monkeypatch.chdir(tmp_path)
    base = ["--data-dir", str(data_dir)]
    main(base + ["rank", "--skills", "python", "--top", "2"])
    out = capsys.readouterr().out
    assert "Py Org" in out and "not announced yet" in out

    main(base + ["rank", "--skills", "python", "--json"])
    assert json.loads(capsys.readouterr().out)[0]["slug"] == "pyorg"

    main(base + ["org", "corg"])
    out = capsys.readouterr().out
    assert "Years:  2024, 2025, 2026" in out and "Projects/year" in out

    main(base + ["search", "java"])
    assert "jorg" in capsys.readouterr().out

    main(base + ["timeline"])
    assert "Proposal deadline" in capsys.readouterr().out

    main(["init", "-o", "p.json"])
    main(base + ["report", "--profile", "p.json", "-o", "r.html"])
    assert Path("r.html").read_text().count('class="org"') == 4


def test_export_for_web(data_dir, tmp_path):
    from orgscout import export as X
    out = tmp_path / "web.json"
    X.write(D.load(data_dir), out)
    d = json.loads(out.read_text())
    assert d["targetYear"] == 2027 and d["targetAnnounced"] is False
    assert d["years"] == [2024, 2025, 2026]
    assert len(d["milestones"]) == 3 and d["aliases"]["js"] == "javascript"
    py = next(o for o in d["orgs"] if o["slug"] == "pyorg")
    assert py["slots"] == {"2024": 5, "2025": 5, "2026": 5}
    assert py["pt"] == ["python"] and len(py["pj"]) == 15 and py["pj"][0] == [[0], []]
    assert py["sizes"] == {"medium": 15} and "recent" not in py
    extra = json.loads((tmp_path / "web-details.json").read_text())["pyorg"]
    assert len(extra["recent"]) == 8 and extra["contacts"] == {"chat": "https://chat"} and extra["mentors"] == []


def test_export_lists_recent_mentors(data_dir, tmp_path):
    from orgscout import export as X
    ds = D.load(data_dir)
    ps = ds.orgs["pyorg"].projects
    by_year = {y: [p for p in ps if p.year == y] for y in (2024, 2025, 2026)}
    by_year[2024][0].mentors = ["Old Mentor"]          # too old to list
    by_year[2025][0].mentors = ["Ada", "Grace"]
    by_year[2026][0].mentors = ["Ada"]
    _, details = X.build(ds)
    py = details["pyorg"]
    assert py["mentors"] == [{"n": "Ada", "c": 2, "y": 2026}, {"n": "Grace", "c": 1, "y": 2025}]


def test_site_writes_crawlable_pages(data_dir, tmp_path):
    import datetime as dt
    from orgscout import site as W
    ds = D.load(data_dir)
    ds.orgs["pyorg"].name = "Py <Org> & Co"
    n = W.build(ds, tmp_path, base="https://example.test/", updated=dt.date(2026, 12, 13))
    assert n == 11
    page = (tmp_path / "orgs" / "pyorg.html").read_text()
    assert "<h1>Py &lt;Org&gt; &amp; Co in Google Summer of Code</h1>" in page
    assert "<Org>" not in page.replace("&lt;Org&gt;", "")
    assert "3 of the 3 programs from 2024 to 2026" in page
    assert "15 completed projects in that time, about 5 a year" in page
    assert '<link rel="canonical" href="https://example.test/orgs/pyorg">' in page
    assert '"@type": "FAQPage"' in page and "Not known yet." in page
    # every JSON-LD block parses
    import re
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        json.loads(block)
    jorg = (tmp_path / "orgs" / "jorg.html").read_text()
    assert "2 of the 3 programs from 2024 to 2026 (2024 and 2025)" in jorg
    directory = (tmp_path / "orgs" / "index.html").read_text()
    assert directory.count("href='/orgs/") == 4
    timeline = (tmp_path / "gsoc-timeline.html").read_text()
    assert "30 March 2027" in timeline and "When is the GSoC 2027 proposal deadline?" in timeline
    sm = (tmp_path / "sitemap.xml").read_text()
    assert sm.count("<url>") == 12 and "https://example.test/orgs/corg" in sm
    assert "Sitemap: https://example.test/sitemap.xml" in (tmp_path / "robots.txt").read_text()
    assert (tmp_path / "llms.txt").read_text().startswith("# OrgScout\n")


def test_guide_page_numbers_come_from_the_archive(data_dir, tmp_path):
    from orgscout import site as W
    ds = D.load(data_dir)
    stats = W.program_stats(ds)
    assert [r["year"] for r in stats] == [2024, 2025, 2026]
    assert stats[0]["orgs"] == 3 and stats[0]["returned"] is None
    assert stats[1]["projects"] == 6 and stats[1]["returned"] == 1.0      # all three 2024 orgs were back in 2025
    assert stats[2]["returned"] == pytest.approx(2 / 3)                    # jorg dropped out in 2026
    W.build(ds, tmp_path)
    guide = (tmp_path / "how-gsoc-works.html").read_text()
    assert "Up to two" in guide and "developers.google.com/open-source/gsoc/faq" in guide
    assert "<td>2026</td><td class='t-num'>3</td>" in guide


def test_site_reflects_announcement_and_drops_stale_pages(data_dir, tmp_path):
    from orgscout import site as W
    (tmp_path / "orgs").mkdir()
    (tmp_path / "orgs" / "gone.html").write_text("old")
    announce_2027(data_dir, ["corg"])
    W.build(D.load(data_dir), tmp_path)
    assert not (tmp_path / "orgs" / "gone.html").exists()
    assert "Yes. C Org is on the list" in (tmp_path / "orgs" / "corg.html").read_text()
    assert "No. Py Org is not on the list" in (tmp_path / "orgs" / "pyorg.html").read_text()


def test_cli_without_profile_exits(data_dir, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(SystemExit):
        main(["--data-dir", str(data_dir), "rank"])


def test_search_pages(data_dir, tmp_path, monkeypatch):
    from orgscout import hubs, site as W
    monkeypatch.setattr(hubs, "MIN_ORGS", 1)
    ds = D.load(data_dir)
    W.build(ds, tmp_path)
    found = hubs.hubs(ds)
    assert found and all((tmp_path / "gsoc" / f"{s}.html").exists() for s in found)
    slug, orgs = next(iter(found.items()))
    page = (tmp_path / "gsoc" / f"{slug}.html").read_text()
    assert f"/orgs/{orgs[0].slug}" in page and f"All {len(orgs)} organizations" in page
    stats = (tmp_path / "gsoc-statistics.html").read_text()
    assert "Contributors completed" in stats and "1,135" in stats          # ours, and Google's own figure for 2026
    csv = (tmp_path / "data" / "gsoc-statistics.csv").read_text().splitlines()
    assert csv[0].startswith("organization,slug,") and len(csv) == len(ds.orgs) + 1


def test_archive_totals_match_googles_success_rate():
    """The archive lists projects that passed. If this ever breaks, the wording on the site is wrong."""
    from orgscout import hubs
    root = Path(__file__).resolve().parent.parent
    core = json.loads((root / "web" / "data" / "orgscout.json").read_text())
    for year, (accepted, passed) in hubs.OFFICIAL.items():
        ours = sum(o["slots"].get(str(year), 0) for o in core["orgs"])
        assert abs(ours - accepted * passed / 100) < 6, year


def test_titles_stay_unique_and_short():
    from orgscout import site as W
    assert W._title("Short") == "Short · OrgScout"
    assert W._title("x" * 55) == "x" * 55
    assert W._clip("word " * 60).endswith("…") and len(W._clip("word " * 60)) <= 159
