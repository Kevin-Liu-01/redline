"""Build the synthetic demo end to end and check the site it writes."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

from redline.build import build, load_config
from redline.cli import main

ROOT = Path(__file__).resolve().parent.parent


def read_js(p: Path) -> dict:
    text = p.read_text()
    assert text.startswith("redline.load(") and text.rstrip().endswith(");")
    return json.loads(text[len("redline.load(") : text.rstrip().rindex(")")])


def test_demo_builds(tmp_path):
    out = build(load_config(ROOT / "examples" / "demo" / "demo.config.json"), tmp_path / "site", log=lambda *_: None)
    page = (out / "index.html").read_text()
    manifest = json.loads(re.search(r"window\.MANIFEST=(.*?);</script>", page, re.S).group(1))
    assert [g["name"] for g in manifest["groups"]] == ["Loans stack", "On their own"]
    items = [it for g in manifest["groups"] for it in g["items"]]
    assert len(items) == 5 and all(sum(it["counts"].values()) > 0 for it in items)
    assert len(manifest["rules"]) > 120 and manifest["templates"]
    assert 'id="i-git-pull-request"' in page  # icons are inlined
    assert "Katagami Sans" in (out / "app.css").read_text() and "/*FONTS*/" not in (out / "app.css").read_text()
    # The faces a reader can pick in Display sit in fonts.css, not app.css, with their licenses beside them.
    assert 'font-family: "Inter"' not in (out / "app.css").read_text() and '"Paper Mono"' in (out / "fonts.css").read_text()
    assert (out / "licenses" / "PaperMono-OFL.txt").exists()
    for it in items:
        detail = read_js(out / "data" / f"{it['id']}.js")
        assert detail["id"] == it["id"] and detail["files"]
        for f in detail["files"]:
            if f["lines"] is not None:
                for rule, line, end, spans, msg, added in f["findings"]:
                    assert 1 <= line <= len(f["lines"]) and msg
    search = read_js(out / "data" / "search-api.js")
    flagged = {x[0] for f in search["files"] for x in f["findings"]}
    assert {"sql-injection", "select-star", "await-in-loop", "async-foreach", "new-url-parse", "spread-accumulator"} <= flagged


def test_script_json_cannot_close_the_tag(tmp_path):
    from redline.build import _script_json

    out = _script_json({"x": "</script><!-- <script>alert(1)</script>"})
    assert "</script" not in out and "<!--" not in out
    assert json.loads(out) == {"x": "</script><!-- <script>alert(1)</script>"}


def test_cli_check_and_rules(tmp_path, capsys):
    f = tmp_path / "a.ts"
    f.write_text("const a = b as any;\nconsole.log(a);\n")
    assert main(["check", str(f), "--fail-on", "medium"]) == 1
    out = capsys.readouterr().out
    assert "any-type" in out and ":1:" in out
    assert main(["check", str(f), "--fail-on", "never"]) == 0
    assert main(["rules", "--format", "markdown"]) == 0
    assert "| `any-type` |" in capsys.readouterr().out


def test_rules_doc_is_current():
    from redline.cli import rules_markdown
    from redline.rules import load_rules

    assert (ROOT / "docs" / "rules.md").read_text() == rules_markdown(sorted(load_rules(), key=_order)) + "\n", "run: redline rules --format markdown > docs/rules.md"


def _order(r):
    from redline.cli import SEV_ORDER
    from redline.rules import CATEGORIES

    return (list(CATEGORIES).index(r.category), SEV_ORDER[r.severity], r.id)


def test_git_range_source(tmp_path):
    repo = tmp_path / "repo"
    repo.mkdir()
    run = lambda *a: subprocess.run(["git", *a], cwd=repo, check=True, capture_output=True)
    run("init", "-q", "-b", "main")
    run("config", "user.email", "t@example.com")
    run("config", "user.name", "t")
    (repo / "a.py").write_text("def f():\n    return 1\n")
    run("add", ".")
    run("commit", "-qm", "base")
    run("checkout", "-qb", "feature")
    (repo / "a.py").write_text("def f(x=[]):\n    print(x)\n    return 1\n")
    run("commit", "-qam", "feature")
    cfg = {"_dir": str(tmp_path), "repo": str(repo), "fetch": False, "groups": [{"name": "Local", "ranges": [{"title": "Feature", "base": "main", "head": "feature"}]}]}
    out = build(cfg, tmp_path / "site", log=lambda *_: None)
    detail = read_js(out / "data" / "feature.js")
    assert {x[0] for x in detail["files"][0]["findings"]} >= {"mutable-default", "debug-print"}


def test_example_config_loads():
    from redline.rules import load_rules

    cfg = load_config(ROOT / "redline.config.example.json")
    ids = {r.id for r in load_rules(cfg)}
    assert {"client-name", "no-lodash"} <= ids and "em-dash" not in ids


def test_site_script_parses():
    import shutil

    node = shutil.which("node")
    if node is None:
        import pytest

        pytest.skip("node is not installed")
    subprocess.run([node, "--check", str(ROOT / "src" / "redline" / "site" / "app.js")], check=True)


def test_site_boots_in_a_browser(tmp_path):
    """Load the demo in headless Chromium (via agent-browser when present) and check it renders rows and no errors."""
    import shutil

    import pytest

    if not shutil.which("agent-browser"):
        pytest.skip("agent-browser is not installed")
    out = build(load_config(ROOT / "examples" / "demo" / "demo.config.json"), tmp_path / "site", log=lambda *_: None)
    session = ["agent-browser", "--session", "redline-test"]
    try:
        subprocess.run([*session, "open", (out / "index.html").as_uri() + "#search-api"], check=True, capture_output=True, timeout=60)
        subprocess.run([*session, "wait", "800"], check=True, capture_output=True, timeout=30)
        res = subprocess.run([*session, "eval", "JSON.stringify([document.querySelectorAll('.r').length, document.querySelectorAll('.note').length])"],
                             check=True, capture_output=True, text=True, timeout=30)
        rows, notes = json.loads(json.loads(res.stdout.strip().splitlines()[-1]))
        assert rows > 10 and notes > 3
    finally:
        subprocess.run([*session, "close"], capture_output=True, timeout=30)


def test_code_pane_scrolls_inside_the_window(tmp_path):
    """The code pane must be viewport-tall and scroll on wheel; an auto grid row once let it grow to content height."""
    import shutil

    import pytest

    if not shutil.which("agent-browser"):
        pytest.skip("agent-browser is not installed")
    out = build(load_config(ROOT / "examples" / "demo" / "demo.config.json"), tmp_path / "site", log=lambda *_: None)
    s = ["agent-browser", "--session", "redline-scroll-test"]
    run = lambda *a: subprocess.run([*s, *a], check=True, capture_output=True, text=True, timeout=60).stdout
    try:
        run("set", "viewport", "1280", "700")
        run("open", (out / "index.html").as_uri() + "#loans-client")
        run("wait", "800")
        before = json.loads(json.loads(run("eval", "JSON.stringify([document.querySelector('#scroller').clientHeight, document.querySelector('#scroller').scrollHeight, document.querySelector('#rail').clientHeight])").strip().splitlines()[-1]))
        client, total, rail = before
        assert client < 700 and total > client and rail < 700
        top = float(run("eval", "document.querySelector('#scroller').scrollBy(0, 600), document.querySelector('#scroller').scrollTop").strip().splitlines()[-1])
        assert top > 0  # before the fix the pane was as tall as its content, so it had nothing to scroll
    finally:
        subprocess.run([*s, "close"], capture_output=True, timeout=30)
