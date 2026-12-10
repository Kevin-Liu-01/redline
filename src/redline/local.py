"""Changes on this machine, for the Mac app and `redline analyze`: uncommitted work, branches and pull requests.

`analyze(spec)` takes groups of items and returns the manifest and per-change data the viewer loads:

    {"title": "redline",
     "groups": [{"name": "redline", "items": [
         {"kind": "worktree", "repo": "/path/to/repo"},
         {"kind": "range", "repo": "/path/to/repo", "base": "origin/main", "head": "HEAD"},
         {"kind": "pr", "github": "owner/name", "number": 12, "repo": "/path/to/clone or null"}]}]}

A pull request with a local clone is diffed with git; without one, it is read through `gh`.
"""

from __future__ import annotations

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .build import change_detail, load_config, make_manifest
from .diff import parse_diff
from .rules import load_rules
from .sources import MAX_TEXT_BYTES, Change, SourceError, _cat_files, _decode, git, git_range, github_pr, run, slug

EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904"
MAX_UNTRACKED = 200
MAX_REMOTE_FILES = 60


def worktree(repo: Path, *, id: str = "worktree", title: str = "Uncommitted changes") -> Change | None:
    """Everything not yet committed, staged or not, with new files included. None when the tree is clean."""
    has_head = git(repo, "rev-parse", "--verify", "-q", "HEAD", check=False).strip() != ""
    base = "HEAD" if has_head else EMPTY_TREE
    diff = git(repo, "diff", "--no-color", "-M", "--no-ext-diff", base)
    untracked = [p for p in git(repo, "ls-files", "--others", "--exclude-standard", "-z").split("\0") if p][:MAX_UNTRACKED]
    for p in untracked:
        f = repo / p
        if f.is_file() and f.stat().st_size <= MAX_TEXT_BYTES:
            diff += run(["git", "diff", "--no-index", "--no-color", "--", "/dev/null", p], cwd=repo).decode("utf-8", "replace")
    files = parse_diff(diff)
    if not files:
        return None
    old = _cat_files(repo, [f"HEAD:{f.old_path}" for f in files if has_head and f.status != "added" and not f.binary])

    def read_new(f):
        p = repo / f.path
        return _decode(p.read_bytes()) if p.is_file() and p.stat().st_size <= MAX_TEXT_BYTES else None

    branch = git(repo, "branch", "--show-current", check=False).strip() or "HEAD"
    return Change(id=id, title=title, base_label=branch, head_label="working tree", key=hashlib.sha1(diff.encode()).hexdigest(),
                  files=files, read_new=read_new, read_old=lambda f: _decode(old.get(f"HEAD:{f.old_path}")))


def default_base(repo: Path) -> str | None:
    """The branch work merges into: origin's HEAD, else main or master."""
    ref = git(repo, "symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD", check=False).strip()
    if ref:
        return ref
    for name in ("origin/main", "origin/master", "main", "master"):
        if git(repo, "rev-parse", "--verify", "-q", name, check=False).strip():
            return name
    return None


def branch(repo: Path, base: str, head: str = "HEAD", *, id: str | None = None, title: str | None = None) -> Change | None:
    """Commits on head that base lacks. None when there are none."""
    if git(repo, "rev-list", "--count", f"{base}..{head}", check=False).strip() in ("", "0"):
        return None
    name = head if head != "HEAD" else (git(repo, "branch", "--show-current", check=False).strip() or "HEAD")
    subject = git(repo, "log", "-1", "--format=%s", head, check=False).strip()
    return git_range(repo, base, head, id=id or f"branch-{slug(name)}", title=title or subject or name, labels=(base.removeprefix("origin/"), name))


def remote_pr(github: str, number: int) -> Change | None:
    """A pull request with no local clone: the diff and whole files come from GitHub through `gh`."""
    meta = json.loads(run(["gh", "pr", "view", str(number), "--repo", github, "--json",
                           "number,title,state,baseRefName,headRefName,headRefOid,baseRefOid,url,isDraft"]))
    if meta["state"] != "OPEN":
        return None
    diff = run(["gh", "pr", "diff", str(number), "--repo", github, "--color", "never"])
    files = parse_diff(diff.decode("utf-8", "replace"))

    def fetch(ref: str, path: str) -> str | None:
        try:
            blob = run(["gh", "api", "-H", "Accept: application/vnd.github.raw", f"repos/{github}/contents/{path}?ref={ref}"])
        except SourceError:
            return None
        return _decode(blob)

    wanted = [f for f in files if not f.binary][:MAX_REMOTE_FILES]
    with ThreadPoolExecutor(max_workers=8) as pool:
        new = dict(zip([f.path for f in wanted], pool.map(lambda f: fetch(meta["headRefOid"], f.path) if f.status != "deleted" else None, wanted)))
        old = dict(zip([f.old_path for f in wanted], pool.map(lambda f: fetch(meta["baseRefOid"], f.old_path) if f.status != "added" else None, wanted)))
    return Change(id=f"pr-{slug(github)}-{number}", title=meta["title"], base_label=meta["baseRefName"], head_label=meta["headRefName"],
                  key=meta["headRefOid"], files=files, read_new=lambda f: new.get(f.path), read_old=lambda f: old.get(f.old_path),
                  number=number, url=meta["url"], draft=meta["isDraft"])


def _change(item: dict) -> Change | None:
    kind = item.get("kind")
    repo = Path(item["repo"]).expanduser() if item.get("repo") else None
    if kind == "worktree" and repo:
        return worktree(repo, id=item.get("id", "worktree"))
    if kind == "range" and repo:
        base = item.get("base") or default_base(repo)
        if not base:
            raise SourceError("no base branch: set one, or add an origin remote")
        return branch(repo, base, item.get("head", "HEAD"), id=item.get("id"), title=item.get("title"))
    if kind == "pr":
        github, number = item["github"], int(item["number"])
        c = github_pr(repo, github, number) if repo else remote_pr(github, number)
        if c:
            c.id = item.get("id") or f"pr-{slug(github)}-{number}"
        return c
    raise SourceError(f"unknown item kind {kind!r}")


def _config(spec: dict) -> tuple[dict, Path | None]:
    """A repo's own redline.config.json decides its rules, as it does for `redline build`."""
    for g in spec.get("groups", []):
        for item in g.get("items", []):
            if item.get("repo") and (p := Path(item["repo"]).expanduser() / "redline.config.json").is_file():
                return load_config(p), p.parent
    return {}, None


def analyze(spec: dict) -> dict:
    cfg, cfg_dir = _config(spec)
    rules = load_rules(cfg, cfg_dir)
    options = cfg.get("rules", {}).get("options", {})
    groups, details, errors = [], [], []
    for g in spec.get("groups", []):
        rows = []
        for item in g.get("items", []):
            try:
                change = _change(item)
            except (SourceError, KeyError, ValueError) as e:
                errors.append({"id": item.get("id"), "error": str(e)})
                continue
            if change is None:
                continue
            detail, summary = change_detail(change, rules, options)
            details.append(detail)
            rows.append(summary)
        if rows:
            groups.append({"name": g.get("name", "Changes"), "items": rows})
    manifest = make_manifest(spec.get("title", "redline"), spec.get("github"), rules, groups, host=spec.get("host"))
    return {"manifest": manifest, "details": details, "errors": errors}
