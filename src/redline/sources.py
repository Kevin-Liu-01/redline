"""Where changes come from: GitHub pull requests through `gh`, git ranges, or two folders."""

from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from .diff import FileDiff, parse_diff

MAX_TEXT_BYTES = 600_000


class SourceError(RuntimeError):
    pass


def run(args: list[str], cwd: Path | None = None, check: bool = True, input_bytes: bytes | None = None) -> bytes:
    proc = subprocess.run(args, cwd=cwd, input=input_bytes, capture_output=True)
    ok = (0, 1) if args[:3] == ["git", "diff", "--no-index"] else (0,)  # --no-index exits 1 when the folders differ
    if check and proc.returncode not in ok:
        raise SourceError(f"{' '.join(args)} failed: {proc.stderr.decode(errors='replace').strip()}")
    return proc.stdout


def git(repo: Path, *args: str, check: bool = True) -> str:
    return run(["git", *args], cwd=repo, check=check).decode("utf-8", "replace")


@dataclass
class Change:
    """One reviewable change: its metadata, its diff and a way to read whole files."""

    id: str
    title: str
    base_label: str
    head_label: str
    key: str  # changes when the head moves, so 'reviewed' resets
    files: list[FileDiff]
    read_new: Callable[[FileDiff], str | None]
    read_old: Callable[[FileDiff], str | None]
    number: int | None = None
    url: str | None = None
    draft: bool = False
    meta: dict = field(default_factory=dict)


def _decode(blob: bytes | None) -> str | None:
    if blob is None or len(blob) > MAX_TEXT_BYTES or b"\0" in blob[:8000]:
        return None
    return blob.decode("utf-8", "replace")


def _cat_files(repo: Path, specs: list[str]) -> dict[str, bytes | None]:
    """Read many `rev:path` blobs with one `git cat-file --batch`."""
    if not specs:
        return {}
    out = run(["git", "cat-file", "--batch"], cwd=repo, input_bytes=("\n".join(specs) + "\n").encode())
    result: dict[str, bytes | None] = {}
    i = 0
    for spec in specs:
        nl = out.index(b"\n", i)
        header = out[i:nl].decode()
        i = nl + 1
        if header.endswith("missing") or header.endswith("ambiguous"):
            result[spec] = None
            continue
        size = int(header.rsplit(" ", 1)[1])
        result[spec] = out[i : i + size]
        i += size + 1
    return result


def git_range(repo: Path, base: str, head: str, *, id: str, title: str, number: int | None = None, url: str | None = None,
              draft: bool = False, labels: tuple[str, str] | None = None) -> Change:
    merge_base = git(repo, "merge-base", base, head).strip()
    head_sha = git(repo, "rev-parse", head).strip()
    diff = git(repo, "diff", "--no-color", "-M", "--no-ext-diff", f"{merge_base}", head_sha)
    files = parse_diff(diff)
    new_specs = [f"{head_sha}:{f.path}" for f in files if f.status != "deleted" and not f.binary]
    old_specs = [f"{merge_base}:{f.old_path}" for f in files if f.status != "added" and not f.binary]
    blobs = _cat_files(repo, new_specs + old_specs)
    return Change(
        id=id, title=title, base_label=labels[0] if labels else base, head_label=labels[1] if labels else head, key=head_sha, files=files,
        read_new=lambda f: _decode(blobs.get(f"{head_sha}:{f.path}")), read_old=lambda f: _decode(blobs.get(f"{merge_base}:{f.old_path}")),
        number=number, url=url, draft=draft,
    )


def github_pr(repo: Path, github: str, number: int, fetch: bool = True) -> Change | None:
    """A pull request read with `gh`, diffed locally as base...head. Closed PRs return None."""
    meta = json.loads(run(["gh", "pr", "view", str(number), "--repo", github, "--json",
                           "number,title,state,baseRefName,headRefName,headRefOid,url,isDraft"]))
    if meta["state"] != "OPEN":
        return None
    head = meta["headRefOid"]
    base = f"origin/{meta['baseRefName']}"
    if fetch and git(repo, "cat-file", "-t", head, check=False).strip() != "commit":
        git(repo, "fetch", "-q", "origin", f"pull/{number}/head", check=False)
    return git_range(repo, base, head, id=f"pr-{number}", title=meta["title"], number=number, url=meta["url"], draft=meta["isDraft"],
                     labels=(meta["baseRefName"], meta["headRefName"]))


def folder_pair(before: Path, after: Path, *, id: str, title: str) -> Change:
    """Two folders on disk, compared like a commit. Used for the demo and for quick experiments."""
    # git runs in the folders' common parent, so the diff and the key hashed from it are the same in every checkout
    parent = Path(os.path.commonpath([before.resolve(), after.resolve()]))
    b, a = before.resolve().relative_to(parent).as_posix(), after.resolve().relative_to(parent).as_posix()
    diff = run(["git", "diff", "--no-index", "--no-color", "-M", "--src-prefix=a/", "--dst-prefix=b/", b, a], cwd=parent, check=True)
    text = diff.decode("utf-8", "replace")
    files = parse_diff(text)
    for f in files:
        for attr, root in (("path", a), ("old_path", b)):
            p = getattr(f, attr).lstrip("/")
            for r in (a, b):
                if p.startswith(r + "/"):
                    p = p[len(r) + 1 :]
            setattr(f, attr, p)
    key = hashlib.sha1(diff).hexdigest()

    def read(root: Path, rel: str) -> str | None:
        p = root / rel
        return _decode(p.read_bytes()) if p.is_file() else None

    return Change(id=id, title=title, base_label=before.name, head_label=after.name, key=key, files=files,
                  read_new=lambda f: read(after, f.path), read_old=lambda f: read(before, f.old_path))


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:48] or "change"
