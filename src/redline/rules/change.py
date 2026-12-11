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


_CREATE_IF_NOT_EXISTS = re.compile(r"\bcreate\s+table\s+if\s+not\s+exists\s+(?:[\w\"`\[\]]+\.)?[\"`\[]?(\w+)[\"`\]]?\s*\(", re.I)
_ALTER_ADD = re.compile(
    r"\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?(?:[\w\"`\[\]]+\.)?[\"`\[]?(\w+)[\"`\]]?\s+"
    r"add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?[\"`\[]?(\w+)",
    re.I,
)
# The same step written through a migration tool: Alembic, Rails and Knex name the table and the column.
_ORM_ADD = (
    re.compile(r"\badd_column\(\s*[\"'](\w+)[\"']\s*,\s*(?:sa\.|sqlalchemy\.)?Column\(\s*[\"'](\w+)"),
    re.compile(r"\badd_column\s*\(?\s*:(\w+)\s*,\s*:(\w+)"),
)
_KNEX_ALTER = re.compile(r"\b(?:alterTable|table)\(\s*[\"'](\w+)[\"']\s*,\s*(?:async\s*)?\(?\s*(\w+)\s*\)?\s*=>\s*\{(.*?)\}\s*\)", re.S)
# Django names the model, not the table, so only the column is known.
_DJANGO_ADD = re.compile(r"\bAddField\([^)]*?\bname\s*=\s*[\"'](\w+)[\"']", re.S)
_LEADING_NAME = re.compile(r"\s*[\"`\[]?(\w+)")
_NOT_A_COLUMN = {"primary", "unique", "constraint", "foreign", "check", "exclude", "key", "index"}


def _migrated(files: list[FileContext]) -> set[tuple[str, str]]:
    """(table, column) pairs the change adds to existing tables. A table of "*" matches any table."""
    pairs = set()
    for f in files:
        for pattern in (_ALTER_ADD, *_ORM_ADD):
            pairs |= {(t.lower(), c.lower()) for t, c in pattern.findall(f.text)}
        for table, var, body in _KNEX_ALTER.findall(f.text):
            pairs |= {(table.lower(), c.lower()) for c in re.findall(rf"\b{re.escape(var)}\.\w+\(\s*[\"'](\w+)[\"']", body)}
        pairs |= {("*", c.lower()) for c in _DJANGO_ADD.findall(f.text)}
    return pairs


def column_without_migration(files: list[FileContext]) -> dict[str, list[Finding]]:
    """A column added inside a `CREATE TABLE IF NOT EXISTS` the change did not create, with no `ALTER TABLE` for it."""
    found: dict[str, list[Finding]] = {}
    migrated = _migrated(files)
    for ctx in files:
        if ctx.lang not in ("sql", "py", "ts", "c") or ctx.is_test:
            continue
        # A line that only gained a comma or a constraint names a column the old text had.
        edited = {c.group(1).lower() for c in map(_LEADING_NAME.match, ctx.deleted) if c}
        for m in _CREATE_IF_NOT_EXISTS.finditer(ctx.text):
            first = ctx.text.count("\n", 0, m.start()) + 1
            if first in ctx.added:
                continue  # the change writes the statement itself: the table is new
            depth, end = 0, m.end() - 1
            while end < len(ctx.text):
                depth += (ctx.text[end] == "(") - (ctx.text[end] == ")")
                if depth == 0:
                    break
                end += 1
            last = ctx.text.count("\n", 0, end) + 1
            for n in range(first + 1, last + 1):
                if n not in ctx.added:
                    continue
                text = ctx.lines[n - 1]
                col = _LEADING_NAME.match(text)
                if not col or text.lstrip().startswith("--") or col.group(1).lower() in _NOT_A_COLUMN | edited:
                    continue
                if {(m.group(1).lower(), col.group(1).lower()), ("*", col.group(1).lower())} & migrated:
                    continue
                found.setdefault(ctx.path, []).append(Finding(
                    "column-without-migration", n, [col.span(1)],
                    f"`{col.group(1)}` is added to `CREATE TABLE IF NOT EXISTS {m.group(1)}`, which does nothing on a database that already has the table. "
                    f"Add it with `ALTER TABLE {m.group(1)} ADD COLUMN` too.",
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
    Rule(
        id="column-without-migration", title="Column added with no migration", severity="high", category="design", research="schema-without-migration",
        languages=("sql", "py", "ts", "c"), scope="prod", change_check=column_without_migration,
        message="`plan` is added to `CREATE TABLE IF NOT EXISTS accounts`, which does nothing on a database that already has the table. Add it with `ALTER TABLE accounts ADD COLUMN` too.",
        why="`CREATE TABLE IF NOT EXISTS` is skipped when the table exists, so a column added there reaches only new databases. Every database created before the change keeps the old shape and queries on the column fail, while tests that build a fresh schema stay green.",
        fix="Add the column with `ALTER TABLE ... ADD COLUMN` in a migration that runs on existing databases, and run it once against a database created before the change.",
        bad="CREATE TABLE IF NOT EXISTS accounts (\n  id TEXT PRIMARY KEY,\n+ plan TEXT NOT NULL DEFAULT 'free'\n);",
        good="CREATE TABLE IF NOT EXISTS accounts (\n  id TEXT PRIMARY KEY,\n  plan TEXT NOT NULL DEFAULT 'free'\n);\nALTER TABLE accounts ADD COLUMN IF NOT EXISTS plan TEXT NOT NULL DEFAULT 'free';",
        example_lang="sql", hits=(), clean=(),
    ),
]
