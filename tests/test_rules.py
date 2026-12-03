"""Every rule carries its own positive and negative cases; this runs them all through the engine."""

from __future__ import annotations

import pytest

from redline.engine import analyze_text
from redline.rules import builtin_rules

RULES = builtin_rules()
EXT = {"ts": "ts", "py": "py", "c": "go", "sh": "sh", "text": "md", "sql": "sql"}


def default_path(rule) -> str:
    ext = EXT.get(rule.example_lang, "ts")
    if rule.scope == "test":
        return f"tests/test_example.py" if ext == "py" else f"src/example.test.{ext}"
    return f"src/example.{ext}"


def cases(kind: str):
    for rule in RULES:
        for i, case in enumerate(getattr(rule, kind)):
            path, text = case if isinstance(case, tuple) else (default_path(rule), case)
            yield pytest.param(rule, path, text, id=f"{rule.id}-{kind}-{i}")


@pytest.mark.parametrize("rule,path,text", list(cases("hits")))
def test_rule_flags_its_bad_cases(rule, path, text):
    found = [f for f in analyze_text(path, text, RULES) if f.rule == rule.id]
    assert found, f"{rule.id} missed:\n{text}"
    for f in found:
        line = text.split("\n")[f.line - 1]
        for start, end in f.spans:
            assert 0 <= start <= end <= len(line), (rule.id, f.spans, line)


@pytest.mark.parametrize("rule,path,text", list(cases("clean")))
def test_rule_passes_its_clean_cases(rule, path, text):
    found = [f for f in analyze_text(path, text, RULES) if f.rule == rule.id]
    assert not found, f"{rule.id} flagged clean code: {[(f.line, f.message) for f in found]}\n{text}"


@pytest.mark.parametrize("rule", [r for r in RULES if not r.change_check], ids=lambda r: r.id)
def test_every_rule_has_cases_and_prose(rule):
    assert rule.hits and rule.clean, f"{rule.id} needs positive and negative cases"
    for field in ("title", "why", "fix", "bad", "good", "research"):
        assert getattr(rule, field).strip(), f"{rule.id} has no {field}"
    assert len(rule.title) <= 40, rule.id
    assert rule.why.rstrip().endswith((".", ")")), rule.id
