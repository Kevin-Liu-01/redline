"""Analyze diffs sent as JSON, for the web app and anyone calling the API.

Request:
    {
      "changes": [
        {
          "title": "Add retries",            # optional
          "diff": "diff --git a/x b/x ...",   # unified diff, as `git diff` or GitHub's .diff writes it
          "files": {"src/x.ts": {"new": "...", "old": "..."}},   # optional whole files, for the whole-file view
          "base": "main", "head": "feature", "url": "https://github.com/o/r/pull/1", "number": 1, "key": "<head sha>"
        }
      ],
      "rules": {"disable": ["em-dash"]}       # optional, same shape as the config's "rules"
    }

Response: {"manifest": {...}, "details": [...]}, the same data the static site loads.
"""

from __future__ import annotations

import hashlib
import re

from .build import change_detail, make_manifest
from .diff import parse_diff
from .rules import load_rules
from .sources import Change, slug

MAX_CHANGES = 20
MAX_DIFF_BYTES = 3_000_000
MAX_FILE_BYTES = 600_000


class BadRequest(ValueError):
    pass


def _text(value) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise BadRequest("file contents must be strings")
    return value if len(value.encode()) <= MAX_FILE_BYTES else None


def analyze_payload(payload: dict) -> dict:
    if not isinstance(payload, dict) or not isinstance(payload.get("changes"), list) or not payload["changes"]:
        raise BadRequest("send {\"changes\": [{\"diff\": \"...\"}]}")
    if len(payload["changes"]) > MAX_CHANGES:
        raise BadRequest(f"at most {MAX_CHANGES} changes per request")
    rule_cfg = payload.get("rules") or {}
    if not isinstance(rule_cfg, dict):
        raise BadRequest("rules must be an object")
    # Plugins load Python files: never from a request.
    rules = load_rules({"rules": {k: v for k, v in rule_cfg.items() if k in ("disable", "only", "severity")}})
    options = rule_cfg.get("options") if isinstance(rule_cfg.get("options"), dict) else {}

    rows, details, seen = [], [], set()
    for i, c in enumerate(payload["changes"]):
        if not isinstance(c, dict) or not isinstance(c.get("diff"), str):
            raise BadRequest(f"change {i + 1} has no diff text")
        diff = c["diff"]
        if len(diff.encode()) > MAX_DIFF_BYTES:
            raise BadRequest(f"change {i + 1} is larger than {MAX_DIFF_BYTES // 1_000_000} MB")
        files = parse_diff(diff)
        if not files:
            raise BadRequest(f"change {i + 1} is not a unified diff (expected lines starting with 'diff --git')")
        given = c.get("files") or {}
        if not isinstance(given, dict):
            raise BadRequest("files must map paths to {new, old}")
        title = str(c.get("title") or f"Change {i + 1}")[:200]
        cid = slug(title)
        while cid in seen:
            cid += "-x"
        seen.add(cid)
        key = str(c.get("key") or hashlib.sha1(diff.encode()).hexdigest())
        number = c.get("number") if isinstance(c.get("number"), int) else None
        url = c.get("url") if isinstance(c.get("url"), str) and re.match(r"^https://github\.com/", c.get("url", "")) else None
        change = Change(
            id=cid, title=title, base_label=str(c.get("base") or "base")[:120], head_label=str(c.get("head") or "head")[:120], key=key, files=files,
            read_new=lambda f, g=given: _text((g.get(f.path) or {}).get("new")),
            read_old=lambda f, g=given: _text((g.get(f.old_path) or g.get(f.path) or {}).get("old")),
            number=number, url=url,
        )
        detail, summary = change_detail(change, rules, options)
        details.append(detail)
        rows.append(summary)
    manifest = make_manifest("redline", payload.get("repo") if isinstance(payload.get("repo"), str) else None, rules,
                             [{"name": "Your changes", "items": rows}], home="/")
    return {"manifest": manifest, "details": details}
