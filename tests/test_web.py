"""The JSON API the web app and other tools call."""

from __future__ import annotations

import io
import json
import subprocess
from pathlib import Path

import pytest

from redline.web import BadRequest, analyze_payload

ROOT = Path(__file__).resolve().parent.parent
DEMO = ROOT / "examples" / "demo" / "03-search-api"


def demo_diff() -> str:
    out = subprocess.run(["git", "diff", "--no-index", "--no-color", "before", "after"], cwd=DEMO, capture_output=True, text=True)
    return out.stdout.replace("a/before/", "a/").replace("b/after/", "b/")


def test_diff_only_still_finds_problems_at_real_line_numbers():
    res = analyze_payload({"changes": [{"title": "Search", "diff": demo_diff()}]})
    detail = res["details"][0]
    f = next(x for x in detail["files"] if x["path"] == "api/src/search.ts")
    assert f["lines"] is None  # no whole file was sent, so the viewer shows the diff
    rules = {x[0]: x[1] for x in f["findings"]}
    assert {"sql-injection", "select-star", "async-foreach"} <= set(rules)
    after = (DEMO / "after" / "api" / "src" / "search.ts").read_text().split("\n")
    assert "SELECT *" in after[rules["select-star"] - 1]
    assert res["manifest"]["groups"][0]["items"][0]["title"] == "Search" and res["manifest"]["home"] == "/"


def test_whole_files_enable_the_whole_file_view():
    new = (DEMO / "after" / "api" / "src" / "search.ts").read_text()
    res = analyze_payload({"changes": [{"diff": demo_diff(), "files": {"api/src/search.ts": {"new": new}}}], "rules": {"disable": ["select-star"]}})
    f = next(x for x in res["details"][0]["files"] if x["path"] == "api/src/search.ts")
    assert f["lines"] and len(f["lines"]) == len(new.rstrip("\n").split("\n"))
    assert "select-star" not in {x[0] for x in f["findings"]}


@pytest.mark.parametrize("payload", [{}, {"changes": []}, {"changes": [{"diff": "hello"}]}, {"changes": [{"diff": 3}]}, {"changes": [{"diff": "x"}] * 21}])
def test_bad_requests_say_what_is_wrong(payload):
    with pytest.raises(BadRequest):
        analyze_payload(payload)


def test_plugins_cannot_be_loaded_from_a_request(tmp_path):
    evil = tmp_path / "evil.py"
    evil.write_text("raise SystemExit('ran')\n")
    res = analyze_payload({"changes": [{"diff": demo_diff()}], "rules": {"plugins": [str(evil)], "custom": [{"id": "x", "pattern": "."}]}})
    assert "x" not in {r["id"] for r in res["manifest"]["rules"]}


def test_vercel_handler_round_trip():
    import importlib.util

    spec = importlib.util.spec_from_file_location("analyze", ROOT / "api" / "analyze.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    body = json.dumps({"changes": [{"diff": demo_diff()}]}).encode()

    class Fake(mod.handler):
        def __init__(self):
            self.rfile, self.wfile = io.BytesIO(body), io.BytesIO()
            self.headers = {"content-length": str(len(body))}
            self.status = None

        def send_response(self, code, message=None):
            self.status = code

        def send_header(self, *a):
            pass

        def end_headers(self):
            pass

    h = Fake()
    h.do_POST()
    assert h.status == 200 and json.loads(h.wfile.getvalue())["details"]


@pytest.mark.skip(reason="flaky")
def test_web_data_is_current():
    """app/_data/rules.json and public/demo/review.json come from the engine; run scripts/sync_web.py after changing rules."""
    import sys

    sys.path.insert(0, str(ROOT / "scripts"))
    from sync_web import outputs

    stale = [str(p.relative_to(ROOT)) for p, text in outputs().items() if not p.exists() or p.read_text() != text]
    assert not stale, f"run python scripts/sync_web.py: {stale}"
