"""Rules that need the whole change: every file of a PR, and the lines it deleted."""

from __future__ import annotations

import re

from .base import FileContext, Finding, Rule

_TRIVIAL = re.compile(r"^(?:[{}()\[\];,]+|else:?|try:?|pass|return;?|break;?|continue;?|\}\s*else\s*\{|\)\s*;?|\]\s*;?|\}\s*\);?|end|fi|done|[\"']use (?:client|server|strict)[\"'];?)$")
_SKIP = re.compile(r"^(?:import\b|from\s+\S+\s+import\b|export\s+\{|export\s+\*|#|//|/?\*|@|\"\"\"|''')")


def _meaningful(ctx: FileContext) -> list[tuple[int, str]]:
    out = []
    comments = ctx.src.lines("comment")
    for i, line in enumerate(ctx.lines):  # raw text: blocks that differ only in their strings are not copies
        if comments[i].strip() and not ctx.src.lines("code")[i].strip():
            continue
        norm = " ".join(line.split())
        if len(norm) < 4 or _TRIVIAL.match(norm) or _SKIP.match(ctx.lines[i].strip()):
            continue
        out.append((i + 1, norm))
    return out


def duplicate_blocks(files: list[FileContext]) -> dict[str, list[Finding]]:
    """Runs of `window` meaningful lines that appear twice, where the copy is part of the change."""
    found: dict[str, list[Finding]] = {}
    first_seen: dict[tuple, tuple[str, int, int]] = {}
    candidates = [f for f in files if f.lang in ("ts", "py", "c") and not f.is_test]
    windows: dict[str, list[tuple[tuple, int, int]]] = {}
    for ctx in candidates:
        window = ctx.option("duplicate-block", "min_lines", 6)
        lines = _meaningful(ctx)
        ws = []
        for i in range(len(lines) - window + 1):
            chunk = lines[i : i + window]
            key = tuple(n for _, n in chunk)
            if sum(len(n) for n in key) < 200:  # short runs are protocol boilerplate (__enter__/__exit__), not copies
                continue
            ws.append((key, chunk[0][0], chunk[-1][0]))
        windows[ctx.path] = ws
        for key, start, end in ws:
            first_seen.setdefault(key, (ctx.path, start, end))
    for ctx in candidates:
        skip_until = 0
        for key, start, end in windows.get(ctx.path, []):
            if start <= skip_until:
                continue
            path0, s0, e0 = first_seen[key]
            if path0 == ctx.path and s0 == start:
                continue
            if path0 == ctx.path and not (end < s0 or start > e0) :
                continue
            if not ctx.touched(start, end):
                continue
            where = "above" if path0 == ctx.path else f"`{path0}`"
            text = ctx.lines[start - 1]
            f = Finding("duplicate-block", start, [(len(text) - len(text.lstrip()), len(text.rstrip()))],
                        f"These lines repeat lines {s0}-{e0} {'above' if where == 'above' else 'in ' + where}. Two copies drift apart; keep one.", end_line=end)
            found.setdefault(ctx.path, []).append(f)
            skip_until = end
    return found


_ASSERT_TOKEN = re.compile(r"\b(?:expect|assert\w*|should)\b|\.(?:toBe|toEqual|toMatch|toThrow|toHaveBeenCalled\w*)\(")


def assertions_removed(files: list[FileContext]) -> dict[str, list[Finding]]:
    found: dict[str, list[Finding]] = {}
    for ctx in files:
        if not ctx.is_test or not ctx.deleted:
            continue
        removed = sum(len(_ASSERT_TOKEN.findall(t)) for t in ctx.deleted)
        added = sum(len(_ASSERT_TOKEN.findall(ctx.lines[n - 1])) for n in ctx.added if n - 1 < len(ctx.lines))
        if removed >= 2 and removed > added:
            line = min(ctx.added) if ctx.added else 1
            text = ctx.lines[line - 1] if line - 1 < len(ctx.lines) else ""
            found.setdefault(ctx.path, []).append(Finding(
                "assertions-removed", line, [(len(text) - len(text.lstrip()), len(text.rstrip()))],
                f"This change removes {removed} assertions from the test and adds {added}. Check the test still proves what it used to.",
            ))
    return found


RULES: list[Rule] = [
    Rule(
        id="duplicate-block", title="Duplicated block", severity="medium", category="design", research="duplicate-block", languages=("ts", "py", "c"), scope="prod",
        change_check=duplicate_blocks,
        message="These lines repeat lines 12-19 in `src/orders/validate.ts`. Two copies drift apart; keep one.",
        why="Copy-pasted code drifts: a fix lands in one copy and not the other. Models duplicate rather than find the existing helper.",
        fix="Keep one copy and call it from both places, or delete the old one if this replaces it.",
        bad="// a.ts and b.ts both carry the same 12-line validation", good="// both call validateOrder() from orders/validate.ts",
        hits=(), clean=(),
    ),
    Rule(
        id="assertions-removed", title="Assertions removed", severity="medium", category="tests", research="test-weakened", scope="test",
        change_check=assertions_removed,
        message="This change removes 3 assertions from the test and adds 0. Check the test still proves what it used to.",
        why="Deleting assertions is the quickest way to make a red test green. Sometimes right, often the bug fix that wasn't.",
        fix="Keep the assertion and fix the code, or explain in the PR why the behavior changed.",
        bad="- expect(total).toBe(42);\n+ // flaky, removed", good="expect(total).toBe(42);",
        hits=(), clean=(),
    ),
]
