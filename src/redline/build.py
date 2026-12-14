"""Turn a config into a static site: one manifest page plus one data file per change."""

from __future__ import annotations

import base64
import hashlib
import html
import json
import shutil
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from importlib import resources
from pathlib import Path

from . import __version__
from .engine import analyze
from .lexer import language_of
from .prompts import TEMPLATES
from .rules import CATEGORIES, FileContext, Rule, load_rules
from .rules.base import is_generated, is_test_path
from .sources import Change, SourceError, folder_pair, git, git_range, github_pr, slug

MAX_LINES = 8_000
SITE = resources.files("redline") / "site"


def load_config(path: Path) -> dict:
    cfg = json.loads(path.read_text())
    cfg["_dir"] = str(path.resolve().parent)
    return cfg


def _resolve(cfg: dict, p: str) -> Path:
    q = Path(p).expanduser()
    return q if q.is_absolute() else Path(cfg["_dir"]) / q


def collect(cfg: dict, log=print) -> list[dict]:
    """Groups of changes as named in the config."""
    repo = _resolve(cfg, cfg["repo"]) if cfg.get("repo") else None
    github = cfg.get("github")
    if repo and cfg.get("fetch", True) and (github or cfg.get("groups")):
        git(repo, "fetch", "-q", "origin", check=False)
    groups = []
    for g in cfg.get("groups", []):
        items: list[Change] = []
        prs = [int(n) for n in g.get("prs", [])]
        if prs and not (repo and github):
            raise SourceError("PR groups need `repo` and `github` in the config")

        def one(n: int):
            try:
                return github_pr(repo, github, n, fetch=cfg.get("fetch", True)), None
            except SourceError as e:
                return None, e

        with ThreadPoolExecutor(max_workers=8) as pool:  # gh round trips dominate; keep the config's order
            for n, (c, err) in zip(prs, pool.map(one, prs)):
                if err:
                    log(f"  skip #{n}: {err}")
                elif c:
                    items.append(c)
                    log(f"  #{n} {c.title[:60]}")
                else:
                    log(f"  #{n} is closed")
        for r in g.get("ranges", []):
            title = r.get("title") or f"{r['base']}...{r['head']}"
            items.append(git_range(repo, r["base"], r["head"], id=r.get("id") or slug(title), title=title))
            log(f"  {title}")
        for d in g.get("folders", []):
            title = d.get("title") or d["after"]
            items.append(folder_pair(_resolve(cfg, d["before"]), _resolve(cfg, d["after"]), id=d.get("id") or slug(title), title=title))
            log(f"  {title}")
        groups.append({"name": g.get("name", "Changes"), "items": items})
    return groups


def sparse_text(f) -> str:
    """The new side of a diff with unknown lines left blank, so line numbers match the real file."""
    lines: dict[int, str] = {}
    for h in f.hunks:
        n = h.new_start
        for tag, text in h.lines:
            if tag != "-":
                lines[n] = text
                n += 1
    last = max(lines, default=0)
    return "\n".join(lines.get(i, "") for i in range(1, last + 1))


def _hunks_json(f) -> list:
    return [[h.old_start, h.new_start, h.section, ["".join((t, s)) for t, s in h.lines]] for h in f.hunks]


def change_detail(change: Change, rules: list[Rule], options: dict) -> tuple[dict, dict]:
    """The data file for one change, and the summary row the manifest keeps."""
    contexts: list[FileContext] = []
    texts: dict[str, str | None] = {}
    for f in change.files:
        if f.binary or f.status == "deleted":
            continue
        new = change.read_new(f)
        texts[f.path] = new
        # Without the whole file (a pasted diff), rules read the hunks laid out at their real line numbers.
        scan = new if new is not None else sparse_text(f)
        if is_generated(f.path, new):
            continue
        old = change.read_old(f) if f.status != "added" else None
        contexts.append(FileContext(path=f.path, text=scan, added=f.added_lines, deleted=f.deleted_text, old_text=old, options=options))
    findings = analyze(contexts, rules)

    files, counts, sev = [], {}, {"high": 0, "medium": 0, "low": 0}
    severity = {r.id: r.severity for r in rules}
    for f in change.files:
        add, rem = f.counts
        text = texts.get(f.path)
        lines = text.split("\n") if text is not None else None
        if lines is not None and lines and lines[-1] == "":
            lines.pop()
        too_big = lines is not None and len(lines) > MAX_LINES
        found = findings.get(f.path, [])
        for x in found:
            if x.added:
                counts[x.rule] = counts.get(x.rule, 0) + 1
                sev[severity[x.rule]] += 1
        files.append({
            "path": f.path, "old": f.old_path if f.old_path != f.path else None, "status": f.status, "lang": language_of(f.path),
            "test": is_test_path(f.path), "generated": is_generated(f.path, text), "binary": f.binary, "add": add, "del": rem,
            "lines": None if too_big else lines, "hunks": _hunks_json(f), "findings": [x.to_json() for x in found],
        })
    files.sort(key=lambda x: (x["generated"], x["path"]))
    summary = {
        "id": change.id, "title": change.title, "number": change.number, "url": change.url, "draft": change.draft,
        "base": change.base_label, "head": change.head_label, "key": change.key,
        "add": sum(x["add"] for x in files), "del": sum(x["del"] for x in files), "files": len(files), "counts": counts, "sev": sev,
    }
    return {"id": change.id, "files": files}, summary


def _font_faces(group: str) -> str:
    """The faces in fonts/fonts.json as data URIs, so the site renders the same from file:// (all OFL, see the licenses).
    "core" goes into app.css; "extra" (the faces a reader can pick in Display) goes into fonts.css, which loads only on a pick."""
    out = []
    for family, name, style, weight in json.loads((SITE / "fonts" / "fonts.json").read_text())[group]:
        data = base64.b64encode((SITE / "fonts" / name).read_bytes()).decode()
        out.append(f'@font-face {{ font-family: "{family}"; src: url(data:font/woff2;base64,{data}) format("woff2"); font-weight: {weight}; font-style: {style}; font-display: swap; }}')
    return "\n".join(out)


def make_manifest(title: str, repo: str | None, rules: list[Rule], groups: list[dict], **extra) -> dict:
    """What the viewer needs besides per-change data: rules, templates and the change groups."""
    return {
        "title": title, "version": __version__, "built": time.strftime("%Y-%m-%d %H:%M:%S"), "repo": repo,
        "rules": [r.to_json() for r in rules], "categories": CATEGORIES, "templates": TEMPLATES, "groups": groups, **extra,
    }


def _script_json(data) -> str:
    """JSON safe to embed in a <script> tag."""
    return json.dumps(data, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def build(cfg: dict, out: Path | None = None, log=print) -> Path:
    started = time.time()
    rules = load_rules(cfg, Path(cfg["_dir"]))
    options = cfg.get("rules", {}).get("options", {})
    out = out or _resolve(cfg, cfg.get("out", "out"))
    if out.exists():
        shutil.rmtree(out)
    (out / "data").mkdir(parents=True)

    groups = collect(cfg, log=log)
    manifest_groups = []
    for g in groups:
        rows = []
        for change in g["items"]:
            detail, summary = change_detail(change, rules, options)
            (out / "data" / f"{change.id}.js").write_text(f"redline.load({_script_json(detail)});\n")
            rows.append(summary)
        manifest_groups.append({"name": g["name"], "items": rows})

    manifest = make_manifest(cfg.get("title", "redline"), cfg.get("github"), rules, manifest_groups)
    js = (SITE / "app.js").read_bytes()
    css = (SITE / "app.css").read_text().replace("/*FONTS*/", _font_faces("core")).replace("/*LOADER*/", (SITE / "loader.css").read_text())
    (out / "app.js").write_bytes(js)
    (out / "app.css").write_text(css)
    (out / "fonts.css").write_text(_font_faces("extra"))
    (out / "OFL.txt").write_bytes((SITE / "fonts" / "OFL.txt").read_bytes())
    (out / "licenses").mkdir()
    for lic in (SITE / "fonts" / "licenses").iterdir():
        (out / "licenses" / lic.name).write_bytes(lic.read_bytes())
    sprite = (SITE / "icons.svg").read_text().replace("<svg ", '<svg style="display:none" aria-hidden="true" ', 1)
    page = (SITE / "index.html").read_text()
    page = page.replace("<!--ICONS-->", sprite).replace("{{title}}", html.escape(cfg.get("title", "redline")))
    page = page.replace('href="app.css"', f'href="app.css?v={hashlib.sha1(css.encode()).hexdigest()[:10]}"')
    page = page.replace('src="app.js"', f'src="app.js?v={hashlib.sha1(js).hexdigest()[:10]}"')
    page = page.replace("/*MANIFEST*/null", _script_json(manifest))
    (out / "index.html").write_text(page)
    n = sum(len(g["items"]) for g in manifest_groups)
    log(f"wrote {out / 'index.html'} ({n} changes, {time.time() - started:.1f}s)")
    return out


def main_build(config_path: Path, out: Path | None = None) -> int:
    try:
        build(load_config(config_path), out)
    except SourceError as e:
        print(f"redline: {e}", file=sys.stderr)
        return 1
    return 0
