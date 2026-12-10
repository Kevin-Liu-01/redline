"""Command line: build the review site, list rules, check files directly, or analyze local changes as JSON."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .build import load_config, main_build
from .engine import analyze_text
from .rules import CATEGORIES, load_rules
from .sources import SourceError

SEV_ORDER = {"high": 0, "medium": 1, "low": 2}


def cmd_rules(args) -> int:
    cfg = load_config(Path(args.config)) if args.config else {}
    rules = sorted(load_rules(cfg, Path(cfg.get("_dir", "."))), key=lambda r: (list(CATEGORIES).index(r.category), SEV_ORDER[r.severity], r.id))
    if args.format == "json":
        print(json.dumps([r.to_json() for r in rules], indent=2))
        return 0
    if args.format == "markdown":
        print(rules_markdown(rules))
        return 0
    for r in rules:
        print(f"{r.severity:<6} {r.id:<26} {r.title}")
    print(f"\n{len(rules)} rules")
    return 0


def rules_markdown(rules) -> str:
    out = ["# Rules", "", f"redline ships {len(rules)} rules. Each one explains itself inline; this page lists them all.", ""]
    for cat, label in CATEGORIES.items():
        group = [r for r in rules if r.category == cat]
        if not group:
            continue
        out += [f"## {label}", "", "| id | rule | severity | languages | why |", "|---|---|---|---|---|"]
        for r in group:
            langs = ", ".join(r.languages) if r.languages != ("*",) else "any"
            scope = "" if r.scope == "any" else f" ({r.scope} code)"
            out.append(f"| `{r.id}` | {r.title} | {r.severity} | {langs}{scope} | {r.why} |")
        out.append("")
    return "\n".join(out)


def cmd_check(args) -> int:
    cfg = load_config(Path(args.config)) if args.config else {}
    rules = load_rules(cfg, Path(cfg.get("_dir", ".")))
    by_id = {r.id: r for r in rules}
    worst = 3
    total = 0
    for name in args.files:
        p = Path(name)
        try:
            text = p.read_text()
        except (OSError, UnicodeDecodeError) as e:
            print(f"{name}: skipped ({e})", file=sys.stderr)
            continue
        for f in analyze_text(name, text, rules, options=cfg.get("rules", {}).get("options", {})):
            r = by_id[f.rule]
            total += 1
            worst = min(worst, SEV_ORDER[r.severity])
            col = f.spans[0][0] + 1 if f.spans else 1
            print(f"{name}:{f.line}:{col}: {r.severity} {r.id}: {f.message}")
    if total:
        print(f"\n{total} findings", file=sys.stderr)
    threshold = SEV_ORDER[args.fail_on] if args.fail_on != "never" else -1
    return 1 if worst <= threshold else 0


def cmd_analyze(args) -> int:
    from .local import analyze

    spec = json.loads(Path(args.spec).read_text() if args.spec else sys.stdin.read())
    try:
        out = analyze(spec)
    except SourceError as e:
        print(f"redline: {e}", file=sys.stderr)
        return 1
    sys.stdout.write(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    return 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="redline", description="Review diffs for the antipatterns a senior engineer would flag, each one explained.")
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build", help="build the static review site from a config")
    b.add_argument("--config", "-c", default="redline.config.json")
    b.add_argument("--out", "-o")
    r = sub.add_parser("rules", help="list the rules")
    r.add_argument("--config", "-c")
    r.add_argument("--format", choices=["text", "markdown", "json"], default="text")
    c = sub.add_parser("check", help="check whole files and print findings")
    c.add_argument("files", nargs="+")
    c.add_argument("--config", "-c")
    c.add_argument("--fail-on", choices=["high", "medium", "low", "never"], default="high")
    a = sub.add_parser("analyze", help="review local changes and pull requests named by a JSON spec on stdin; print the viewer's data")
    a.add_argument("--spec", help="read the spec from this file instead of stdin")
    args = p.parse_args(argv)
    if args.cmd == "analyze":
        return cmd_analyze(args)
    if args.cmd == "build":
        return main_build(Path(args.config), Path(args.out) if args.out else None)
    if args.cmd == "rules":
        return cmd_rules(args)
    return cmd_check(args)


if __name__ == "__main__":
    raise SystemExit(main())
