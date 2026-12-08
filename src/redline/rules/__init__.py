"""The rule registry: built-in rules plus the ones a config adds."""

from __future__ import annotations

import dataclasses
import importlib.util
import re
from pathlib import Path

from . import change, lexical, more, structural, ui
from .base import CATEGORIES, SEVERITIES, FileContext, Finding, Pattern, Rule

__all__ = ["CATEGORIES", "SEVERITIES", "FileContext", "Finding", "Pattern", "Rule", "builtin_rules", "load_rules"]


def builtin_rules() -> list[Rule]:
    rules = [*lexical.RULES, *more.RULES, *ui.RULES, *structural.RULES, *change.RULES]
    ids = [r.id for r in rules]
    dupes = {i for i in ids if ids.count(i) > 1}
    assert not dupes, f"duplicate rule ids: {dupes}"
    return rules


def _word_rule(spec: dict) -> Rule:
    words = [w for w in spec.get("words", []) if w]
    alternation = "|".join(re.escape(w) for w in sorted(words, key=len, reverse=True))
    return Rule(
        id=spec["id"], title=spec.get("title", spec["id"]), severity=spec.get("severity", "high"), category="custom",
        research=spec.get("research", "private-words"),
        patterns=(Pattern(rf"(?<![\w]){alternation}(?![\w])", where="any", flags=0 if spec.get("case_sensitive") else re.I),),
        message=spec.get("message", "`{match}` is on your private word list."),
        why=spec.get("why", "This word is on a private list in your local config, for names that must not ship."),
        fix=spec.get("fix", "Replace it with a neutral term."),
        bad=spec.get("bad", ""), good=spec.get("good", ""),
    )


def _custom_rule(spec: dict) -> Rule:
    pats = spec["pattern"] if isinstance(spec["pattern"], list) else [spec["pattern"]]
    return Rule(
        id=spec["id"], title=spec.get("title", spec["id"]), severity=spec.get("severity", "medium"), category=spec.get("category", "custom"),
        research=spec.get("research", "custom-rules"), languages=tuple(spec.get("languages", ["*"])), scope=spec.get("scope", "any"),
        patterns=tuple(Pattern(p, where=spec.get("where", "code"), unless=spec.get("unless"), flags=re.I if spec.get("ignore_case") else 0) for p in pats),
        message=spec.get("message", ""), why=spec.get("why", ""), fix=spec.get("fix", ""), bad=spec.get("bad", ""), good=spec.get("good", ""),
        example_lang=spec.get("example_lang", "ts"),
    )


def _plugin_rules(path: Path) -> list[Rule]:
    spec = importlib.util.spec_from_file_location(f"redline_plugin_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise ValueError(f"cannot load rule plugin {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return list(module.RULES)


def load_rules(config: dict | None = None, base_dir: Path | None = None) -> list[Rule]:
    """Built-in rules, minus disabled ones, plus word lists, custom patterns and plugin modules."""
    config = config or {}
    section = config.get("rules", {})
    rules = builtin_rules()
    rules += [_word_rule(w) for w in config.get("words", [])]
    rules += [_custom_rule(c) for c in section.get("custom", [])]
    for plugin in section.get("plugins", []):
        p = Path(plugin)
        rules += _plugin_rules(p if p.is_absolute() else (base_dir or Path.cwd()) / p)
    disabled = set(section.get("disable", []))
    only = set(section.get("only", []))
    severity = section.get("severity", {})
    out = []
    for r in rules:
        if r.id in disabled or (only and r.id not in only):
            continue
        if r.id in severity:
            r = dataclasses.replace(r, severity=severity[r.id])
        out.append(r)
    return out
