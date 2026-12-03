"""Run rules over the files of one change and return findings per file."""

from __future__ import annotations

from collections import defaultdict

from .rules import FileContext, Finding, Rule
from .rules.base import is_generated_path


def analyze(files: list[FileContext], rules: list[Rule]) -> dict[str, list[Finding]]:
    """Findings per path, sorted by line. Every finding says whether the change added it."""
    by_path = {ctx.path: ctx for ctx in files}
    out: dict[str, list[Finding]] = defaultdict(list)
    live = [ctx for ctx in files if not is_generated_path(ctx.path)]

    for ctx in live:
        checks: dict = {}
        for rule in rules:
            if not rule.applies(ctx):
                continue
            if rule.patterns:
                out[ctx.path].extend(rule.run(ctx))
            if rule.check:
                checks.setdefault(rule.check, set()).add(rule.id)
        # A check may report for several rules (one pass over catch blocks covers five); run it once.
        for check, ids in checks.items():
            out[ctx.path].extend(f for f in check(ctx) if f.rule in ids)

    change_checks: dict = {}
    for rule in rules:
        if rule.change_check:
            change_checks.setdefault(rule.change_check, {})[rule.id] = rule
    for check, owners in change_checks.items():
        for path, found in check(live).items():
            ctx = by_path[path]
            out[path].extend(f for f in found if f.rule in owners and owners[f.rule].applies(ctx))

    result: dict[str, list[Finding]] = {}
    for path, found in out.items():
        ctx = by_path[path]
        merged: dict[tuple[str, int], Finding] = {}
        for f in found:
            if f.added is None:
                f.added = ctx.touched(f.line, f.end_line or f.line) if f.end_line and f.end_line != f.line and f.rule != "duplicate-block" else f.line in ctx.added
            key = (f.rule, f.line)
            if key in merged:
                merged[key].spans = sorted(set(merged[key].spans) | set(f.spans))
            else:
                merged[key] = f
        result[path] = sorted(merged.values(), key=lambda f: (f.line, f.rule))
    return result


def analyze_text(path: str, text: str, rules: list[Rule], added: set[int] | None = None, options: dict | None = None) -> list[Finding]:
    """Findings for one file where every line counts as added. Handy for tests and editors."""
    lines = text.split("\n")
    ctx = FileContext(path=path, text=text, added=set(range(1, len(lines) + 1)) if added is None else added, options=options or {})
    return analyze([ctx], rules).get(path, [])
