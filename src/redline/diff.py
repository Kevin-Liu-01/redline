"""Parse `git diff` output into files and hunks."""

from __future__ import annotations

import re
from dataclasses import dataclass, field

_HUNK = re.compile(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$")


@dataclass
class Hunk:
    old_start: int
    new_start: int
    section: str
    lines: list[tuple[str, str]] = field(default_factory=list)  # (" " | "+" | "-", text)


@dataclass
class FileDiff:
    path: str
    old_path: str
    status: str = "modified"  # added | deleted | renamed | modified
    binary: bool = False
    hunks: list[Hunk] = field(default_factory=list)

    @property
    def added_lines(self) -> set[int]:
        out = set()
        for h in self.hunks:
            n = h.new_start
            for tag, _ in h.lines:
                if tag == "+":
                    out.add(n)
                if tag != "-":
                    n += 1
        return out

    @property
    def deleted_text(self) -> list[str]:
        return [t for h in self.hunks for tag, t in h.lines if tag == "-"]

    @property
    def counts(self) -> tuple[int, int]:
        add = sum(1 for h in self.hunks for tag, _ in h.lines if tag == "+")
        rem = sum(1 for h in self.hunks for tag, _ in h.lines if tag == "-")
        return add, rem


def _unquote(p: str) -> str:
    if p.startswith('"') and p.endswith('"'):
        return p[1:-1].encode("latin-1", "backslashreplace").decode("unicode_escape").encode("latin-1").decode("utf-8", "replace")
    return p


def _strip_prefix(p: str) -> str:
    p = _unquote(p.strip())
    return p[2:] if p[:2] in ("a/", "b/") else p


def parse_diff(text: str) -> list[FileDiff]:
    files: list[FileDiff] = []
    cur: FileDiff | None = None
    in_hunk = False
    for line in text.split("\n"):
        if line.startswith("diff --git "):
            m = re.match(r'diff --git ("[^"]*"|\S+) ("[^"]*"|\S+)$', line)
            a, b = (m.group(1), m.group(2)) if m else (line.split()[2], line.split()[3])
            cur = FileDiff(path=_strip_prefix(b), old_path=_strip_prefix(a))
            files.append(cur)
            in_hunk = False
            continue
        if cur is None:
            continue
        if not in_hunk or not line or line[0] not in " +-\\":
            if line.startswith("@@"):
                m = _HUNK.match(line)
                if m:
                    cur.hunks.append(Hunk(int(m.group(1)), int(m.group(3)), m.group(5).strip()))
                    in_hunk = True
                continue
            in_hunk = False
            if line.startswith("new file mode"):
                cur.status = "added"
            elif line.startswith("deleted file mode"):
                cur.status = "deleted"
            elif line.startswith("rename from "):
                cur.status, cur.old_path = "renamed", _unquote(line[12:])
            elif line.startswith("rename to "):
                cur.path = _unquote(line[10:])
            elif line.startswith("Binary files") or line.startswith("GIT binary patch"):
                cur.binary = True
            elif line.startswith("--- ") and line[4:].strip() != "/dev/null":
                cur.old_path = _strip_prefix(line[4:])
            elif line.startswith("+++ ") and line[4:].strip() != "/dev/null":
                cur.path = _strip_prefix(line[4:])
            continue
        if line.startswith("\\"):
            continue  # "\ No newline at end of file"
        cur.hunks[-1].lines.append((line[0], line[1:]))
    return files
