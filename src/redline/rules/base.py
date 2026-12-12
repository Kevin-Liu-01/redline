"""The rule model: what a rule is, what a finding is, and the file context rules read."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import cached_property
from typing import Callable, Iterable

from ..lexer import Source, language_of

SEVERITIES = ("high", "medium", "low")
SCOPES = ("any", "prod", "test")
CATEGORIES = {
    "slop": "AI tells",
    "errors": "Error handling",
    "types": "Type safety",
    "tests": "Tests and CI",
    "perf": "Performance",
    "security": "Security",
    "design": "Design",
    "async": "Async",
    "react": "React",
    "ui": "UI smells",
    "hygiene": "Hygiene",
    "custom": "Your rules",
}

_TEST_PATH = re.compile(
    r"(^|/)(__tests__|__mocks__|tests?|spec|e2e|fixtures?)/|(^|/)test_[^/]*\.py$|_test\.(py|go)$|\.(test|spec|e2e)\.[cm]?[jt]sx?$|(^|/)conftest\.py$"
)
_GENERATED_PATH = re.compile(
    r"(^|/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|uv\.lock|poetry\.lock|Cargo\.lock|go\.sum|Gemfile\.lock|composer\.lock)$"
    r"|\.min\.(js|css)$|\.map$|(^|/)(dist|build|vendor|node_modules|__snapshots__|\.next)/|\.snap$|\.pb\.go$|_pb2\.py$|\.generated\.\w+$"
    r"|(^|/)prisma/typed-sql/"
)
# A generator stamps its output in a comment on one of the first lines: `@generated`, "this file is generated",
# or a line that says the file is generated and must not be edited, as Go's `Code generated ... DO NOT EDIT.` does.
_GENERATED_MARK = re.compile(
    r"@generated\b|\bthis (?:file|code) (?:is|was|has been) (?:auto-?|automatically )?generated\b"
    r"|\bgenerated\b.*\bdo not (?:edit|modify)\b|\bdo not (?:edit|modify)\b.*\bgenerated\b",
    re.I,
)
_COMMENT_LINE = re.compile(r"^\s*(?://|#|--|/\*|\*|<!--|\"\"\"|''')")
_HEADER_LINES = 10


def has_generated_header(text: str) -> bool:
    """True when a comment on one of the first lines stamps the file as generated."""
    head = text.split("\n", _HEADER_LINES)[:_HEADER_LINES]
    return any(_COMMENT_LINE.match(line) and _GENERATED_MARK.search(line) for line in head)


def is_test_path(path: str) -> bool:
    return bool(_TEST_PATH.search(path))


def is_generated_path(path: str) -> bool:
    return bool(_GENERATED_PATH.search(path))


def is_generated(path: str, text: str | None) -> bool:
    """A generated file: by its path, or by the stamp in its first lines."""
    return is_generated_path(path) or (text is not None and has_generated_header(text))


@dataclass
class Finding:
    rule: str
    line: int
    spans: list[tuple[int, int]] = field(default_factory=list)
    message: str = ""
    end_line: int | None = None
    added: bool | None = None  # None: the engine decides from the line

    def to_json(self) -> list:
        """Compact row for the site: [rule, line, end_line, spans, message, added]."""
        return [self.rule, self.line, self.end_line or self.line, [list(s) for s in self.spans], self.message, int(self.added)]


@dataclass
class FileContext:
    """Everything a rule may read about one file of a change."""

    path: str
    text: str
    added: set[int] = field(default_factory=set)  # 1-based new-file lines added or changed
    deleted: list[str] = field(default_factory=list)  # text of removed lines
    old_text: str | None = None
    options: dict = field(default_factory=dict)  # rule thresholds from config

    @cached_property
    def lang(self) -> str:
        return language_of(self.path)

    @cached_property
    def src(self) -> Source:
        return Source(self.text, self.lang)

    @cached_property
    def is_test(self) -> bool:
        return is_test_path(self.path)

    @cached_property
    def lines(self) -> list[str]:
        return self.text.split("\n")

    def option(self, rule_id: str, key: str, default):
        return self.options.get(rule_id, {}).get(key, default)

    def touched(self, first: int, last: int) -> bool:
        return any(first <= n <= last for n in self.added)


@dataclass
class Pattern:
    """A regex matched line by line against one view of the source.

    where: code (default; strings and comments blanked), comment, string, regex, text (strings and
    comments), or any (raw line).
    unless: a regex on the raw line that cancels the hit.
    path: a regex the file path must match.
    """

    regex: str
    where: str = "code"
    unless: str | None = None
    when: str | None = None
    path: str | None = None
    skip_path: str | None = None
    lang: str | None = None
    flags: int = 0

    @cached_property
    def rx(self) -> re.Pattern:
        return re.compile(self.regex, self.flags)

    @cached_property
    def rx_m(self) -> re.Pattern:
        return re.compile(self.regex, self.flags | re.M)

    @cached_property
    def unless_rx(self) -> re.Pattern | None:
        return re.compile(self.unless, self.flags) if self.unless else None

    @cached_property
    def when_rx(self) -> re.Pattern | None:
        return re.compile(self.when, self.flags) if self.when else None

    @cached_property
    def path_rx(self) -> re.Pattern | None:
        return re.compile(self.path) if self.path else None

    @cached_property
    def skip_path_rx(self) -> re.Pattern | None:
        return re.compile(self.skip_path) if self.skip_path else None

    def applies(self, ctx: "FileContext") -> bool:
        if self.lang and ctx.lang not in self.lang.split(","):
            return False
        if self.path_rx and not self.path_rx.search(ctx.path):
            return False
        return not (self.skip_path_rx and self.skip_path_rx.search(ctx.path))


Check = Callable[[FileContext], Iterable[Finding]]


@dataclass
class Rule:
    """One thing redline flags, written so a reader understands it without the docs.

    title:   what a reviewer would call it, as a short noun phrase
    message: the inline comment; `{match}` becomes the matched text
    why:     why it hurts, in one or two plain sentences
    fix:     what to do instead
    bad/good: a short example pair in `example_lang`
    hits/clean: test snippets that must and must not trigger the rule
    research: the slug of the row in docs/research.md this rule comes from
    """

    id: str
    title: str
    severity: str
    category: str
    why: str
    fix: str
    bad: str
    good: str
    research: str
    languages: tuple[str, ...] = ("*",)
    scope: str = "any"
    message: str = ""
    patterns: tuple[Pattern, ...] = ()
    check: Check | None = None
    change_check: Callable | None = None
    example_lang: str = "ts"
    hits: tuple = ()  # snippets in example_lang, or (path, text) pairs
    clean: tuple = ()

    def __post_init__(self) -> None:
        assert self.severity in SEVERITIES, self.id
        assert self.scope in SCOPES, self.id
        assert self.category in CATEGORIES, self.id
        assert self.patterns or self.check or self.change_check, self.id

    def applies(self, ctx: FileContext) -> bool:
        if "*" not in self.languages and ctx.lang not in self.languages:
            return False
        if self.scope == "prod" and ctx.is_test:
            return False
        if self.scope == "test" and not ctx.is_test:
            return False
        return True

    def run(self, ctx: FileContext) -> list[Finding]:
        found: list[Finding] = []
        for pat in self.patterns:
            if not pat.applies(ctx):
                continue
            view_lines = ctx.src.lines(pat.where)
            for idx, line in enumerate(view_lines):
                if not line.strip():
                    continue
                spans = [(m.start(), m.end()) for m in pat.rx.finditer(line) if m.end() > m.start()]
                if not spans:
                    continue
                raw = ctx.lines[idx] if idx < len(ctx.lines) else line
                if pat.unless_rx and pat.unless_rx.search(raw):
                    continue
                if pat.when_rx and not pat.when_rx.search(raw):
                    continue
                matched = raw[spans[0][0]:spans[0][1]].strip()
                found.append(Finding(self.id, idx + 1, spans, self.render(matched)))
        return found

    def render(self, matched: str) -> str:
        text = self.message or self.title
        return text.replace("{match}", matched[:80].rstrip("(").rstrip())

    def to_json(self) -> dict:
        return {
            "id": self.id, "title": self.title, "severity": self.severity, "category": self.category,
            "languages": list(self.languages), "scope": self.scope, "why": self.why, "fix": self.fix,
            "bad": self.bad, "good": self.good, "lang": self.example_lang, "research": self.research,
        }


def finding_at(ctx: FileContext, rule_id: str, offset: int, end: int, message: str, last_line: int | None = None) -> Finding:
    """A finding for the source span [offset, end) on one line, with an optional range end."""
    line = ctx.src.line_of(offset)
    col = ctx.src.col_of(offset)
    end_col = col + max(1, min(end, ctx.src.line_starts[line - 1] + len(ctx.lines[line - 1])) - offset)
    return Finding(rule_id, line, [(col, end_col)], message, end_line=last_line)


def word_span(line: str, word: str) -> list[tuple[int, int]]:
    i = line.find(word)
    return [(i, i + len(word))] if i >= 0 else [(len(line) - len(line.lstrip()), len(line))]
