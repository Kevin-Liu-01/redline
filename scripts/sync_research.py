"""Rewrite the `rules` column of docs/research.md from the rule registry, so the two never drift.

Run: python scripts/sync_research.py   (tests fail when the file is out of date)
"""

import re
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from redline.rules import builtin_rules  # noqa: E402

ROW = re.compile(r"^\| `([a-z0-9-]+)` \|")


def synced(text: str) -> str:
    by_slug = defaultdict(list)
    for r in builtin_rules():
        by_slug[r.research].append(r.id)
    out = []
    for line in text.split("\n"):
        m = ROW.match(line)
        if m and m.group(1) in by_slug:
            cells = line.split(" | ")
            cells[3] = " ".join(f"`{i}`" for i in by_slug[m.group(1)])
            line = " | ".join(cells)
        elif m and re.fullmatch(r"(`[a-z0-9-]+` ?)+", line.split(" | ")[3]):
            cells = line.split(" | ")
            cells[3] = "not yet"
            line = " | ".join(cells)
        out.append(line)
    return "\n".join(out)


if __name__ == "__main__":
    p = ROOT / "docs" / "research.md"
    p.write_text(synced(p.read_text()))
    print("synced", p)
