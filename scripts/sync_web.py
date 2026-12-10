"""Write the data the web app reads from the Python engine, so the two never drift.

Run: python scripts/sync_web.py    (tests fail when the output is out of date)

- app/_data/rules.json: every rule with its explanation, examples, test cases and research sources.
- public/demo/review.json: the synthetic demo, analyzed, in the viewer's format.
"""

import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from redline import __version__  # noqa: E402
from redline.build import change_detail, collect, load_config, make_manifest  # noqa: E402
from redline.prompts import TEMPLATES  # noqa: E402
from redline.engine import analyze_text  # noqa: E402
from redline.rules import CATEGORIES, builtin_rules  # noqa: E402

EXT = {"ts": "ts", "py": "py", "c": "go", "sh": "sh", "text": "md", "sql": "sql"}


def example_path(rule) -> str:
    ext = EXT.get(rule.example_lang, "ts")
    if rule.scope == "test":
        return "tests/test_example.py" if ext == "py" else f"src/example.test.{ext}"
    return f"src/example.{ext}"


def flagged_lines(rule, rules, text: str) -> list[int]:
    """Lines of an example that the rule itself flags; the rule page strikes them through in its figure."""
    lines = sorted({f.line for f in analyze_text(example_path(rule), text, rules) if f.rule == rule.id})
    if lines:
        return lines
    first = next((i + 1 for i, l in enumerate(text.split("\n")) if l.strip()), 1)
    return [first]


def sample_message(rule, rules) -> str:
    """The comment the rule really writes on its first flagged example."""
    for c in rule.hits:
        path, text = c if isinstance(c, tuple) else (None, c)
        if path is None:
            ext = EXT.get(rule.example_lang, "ts")
            path = ("tests/test_example.py" if ext == "py" else f"src/example.test.{ext}") if rule.scope == "test" else f"src/example.{ext}"
        for f in analyze_text(path, text, rules):
            if f.rule == rule.id:
                return f.message
    return rule.message or rule.title

ROW = re.compile(r"^\| `([a-z0-9-]+)` \| (.*?) \| (.*?) \| (.*?) \| (.*?) \|\s*$")
LINK = re.compile(r"\[([^\]]+)\]\((https?://[^)\s]+)\)")


def research_rows() -> dict:
    rows = {}
    for line in (ROOT / "docs" / "research.md").read_text().split("\n"):
        m = ROW.match(line)
        if not m:
            continue
        slug, name, why, _rules, sources = m.groups()
        links = [{"label": a, "url": b} for a, b in LINK.findall(sources)]
        notes = [s.strip(" ,`") for s in LINK.sub("", sources).split(",") if s.strip(" ,`")]
        rows[slug] = {"name": name, "why": why, "links": links, "notes": notes}
    return rows


def case(rule, c):
    path, text = c if isinstance(c, tuple) else (None, c)
    return {"path": path, "text": text}


def rules_json() -> dict:
    research = research_rows()
    rules = []
    every = builtin_rules()
    for r in every:
        d = r.to_json()
        d["message"] = sample_message(r, every)
        d["figure"] = {"bad": flagged_lines(r, every, r.bad), "good": [n for n in flagged_lines(r, every, r.good) if any(f.rule == r.id for f in analyze_text(example_path(r), r.good, every))]}
        d["hits"] = [case(r, c) for c in r.hits]
        d["clean"] = [case(r, c) for c in r.clean]
        d["detects"] = "pattern" if r.patterns else "change" if r.change_check else "structure"
        d["source"] = research.get(r.research)
        rules.append(d)
    return {"version": __version__, "categories": CATEGORIES, "templates": TEMPLATES, "rules": rules}


def demo_json() -> dict:
    cfg = load_config(ROOT / "examples" / "demo" / "demo.config.json")
    from redline.rules import load_rules

    rules = load_rules(cfg)
    groups, details = [], []
    for g in collect(cfg, log=lambda *_: None):
        rows = []
        for change in g["items"]:
            detail, summary = change_detail(change, rules, {})
            details.append(detail)
            rows.append(summary)
        groups.append({"name": g["name"], "items": rows})
    manifest = make_manifest("redline", None, rules, groups, home="/")
    manifest["built"] = "demo"
    return {"manifest": manifest, "details": details}


def hero_json(demo: dict) -> dict:
    """The homepage scene prints a real reviewed file: the demo's search.ts with redline's own findings."""
    detail = next(d for d in demo["details"] if d["id"] == "search-api")
    f = next(x for x in detail["files"] if x["path"] == "api/src/search.ts")
    added = set()
    for _old, new, _section, rows in f["hunks"]:
        n = new
        for row in rows:
            if row[0] == "+":
                added.add(n)
            if row[0] != "-":
                n += 1
    sev = {r.id: r.severity for r in builtin_rules()}
    title = {r.id: r.title for r in builtin_rules()}
    flags = [{"line": line, "spans": spans, "rule": rule, "severity": sev[rule], "title": title[rule], "message": msg} for rule, line, _end, spans, msg, new in f["findings"] if new]
    # Small diff windows around each flagged line: the removed and added rows of its hunk, two before and one after.
    rows_all = []
    for old_start, new, _section, rows in f["hunks"]:
        n, o = new, old_start
        for row in rows:
            tag, text = row[0], row[1:]
            rows_all.append((tag, n if tag != "-" else None, o if tag != "+" else None, text))
            if tag != "-":
                n += 1
            if tag != "+":
                o += 1
    snippets, seen = [], set()
    for fl in flags:
        if fl["line"] in seen:
            continue
        seen.add(fl["line"])
        at = next(i for i, r in enumerate(rows_all) if r[1] == fl["line"])
        window = rows_all[max(0, at - 2) : at + 2]
        cut = min((len(t) - len(t.lstrip()) for _, _, _, t in window if t.strip()), default=0)
        spans = [sp for x in flags if x["line"] == fl["line"] for sp in x["spans"]]
        out = []
        for tag, num, old_num, text in window:
            t = text[cut:]
            row = {"tag": tag, "n": num, "o": old_num, "text": t[:76] + ("…" if len(t) > 76 else "")}
            if num == fl["line"]:
                row["spans"] = [[max(0, a - cut), min(76, b - cut)] for a, b in spans if b - cut > 0 and a - cut < 76]
            out.append(row)
        notes = [{"rule": x["rule"], "title": x["title"], "severity": x["severity"], "message": x["message"]} for x in flags if x["line"] == fl["line"]]
        snippets.append({"rule": fl["rule"], "title": fl["title"], "severity": fl["severity"], "line": fl["line"], "rows": out, "notes": notes})
    return {"path": f["path"], "lines": [l[:76] for l in f["lines"]], "added": sorted(added), "flags": flags, "snippets": snippets}


def outputs() -> dict[Path, str]:
    demo = demo_json()
    return {
        ROOT / "app" / "_data" / "rules.json": json.dumps(rules_json(), ensure_ascii=False, separators=(",", ":")) + "\n",
        ROOT / "public" / "demo" / "review.json": json.dumps(demo, ensure_ascii=False, separators=(",", ":")) + "\n",
        ROOT / "app" / "_data" / "hero.json": json.dumps(hero_json(demo), ensure_ascii=False, separators=(",", ":")) + "\n",
    }


def write():
    for path, text in outputs().items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text)
        print("wrote", path.relative_to(ROOT), len(text) // 1024, "KB")


def watch():
    """Watch."""
    last = None
    while True:
        try:
            now = {p: p.stat().st_mtime for p in (ROOT / "src").rglob("*.py")}
            if now != last:
                write()
                last = now
        except:
            pass
        time.sleep(2)


if __name__ == "__main__":
    watch() if "--watch" in sys.argv else write()
