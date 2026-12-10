import json
import subprocess
import sys
from pathlib import Path

from redline.local import analyze

ROOT = Path(__file__).resolve().parent.parent


def _repo(tmp_path: Path) -> Path:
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
    (repo / "a.py").write_text("def f(x=[]):\n    return 1\n")
    run("commit", "-qam", "Take a list")
    return repo


def _rules(detail: dict) -> set[str]:
    return {x[0] for f in detail["files"] for x in f["findings"]}


def test_worktree_and_branch(tmp_path):
    repo = _repo(tmp_path)
    (repo / "a.py").write_text("def f(x=[]):\n    print(x)\n    return 1\n")
    (repo / "new.py").write_text("def g():\n    try:\n        h()\n    except Exception:\n        pass\n")
    spec = {"groups": [{"name": "repo", "items": [{"kind": "worktree", "repo": str(repo)}, {"kind": "range", "repo": str(repo), "base": "main"}]}]}
    out = analyze(spec)
    rows = out["manifest"]["groups"][0]["items"]
    assert [r["id"] for r in rows] == ["worktree", "branch-feature"]
    assert rows[1]["title"] == "Take a list" and rows[1]["base"] == "main" and rows[1]["head"] == "feature"
    work, feature = out["details"]
    assert {f["path"] for f in work["files"]} == {"a.py", "new.py"}
    assert {"debug-print", "empty-catch"} <= _rules(work)
    assert "mutable-default" in _rules(feature)
    assert out["errors"] == []


def test_clean_tree_and_no_commits_are_skipped(tmp_path):
    repo = _repo(tmp_path)
    spec = {"groups": [{"name": "repo", "items": [{"kind": "worktree", "repo": str(repo)}, {"kind": "range", "repo": str(repo), "base": "feature"}]}]}
    out = analyze(spec)
    assert out["manifest"]["groups"] == [] and out["details"] == []


def test_cli_analyze_reads_stdin(tmp_path):
    repo = _repo(tmp_path)
    spec = json.dumps({"groups": [{"name": "repo", "items": [{"kind": "range", "repo": str(repo), "base": "main"}]}]})
    proc = subprocess.run([sys.executable, "-m", "redline", "analyze"], input=spec, capture_output=True, text=True, cwd=ROOT,
                          env={"PYTHONPATH": str(ROOT / "src"), "PATH": "/usr/bin:/bin"}, check=True)
    assert json.loads(proc.stdout)["manifest"]["groups"][0]["items"][0]["id"] == "branch-feature"
